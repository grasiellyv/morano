-- Com várias casas por pessoa, sair (ou ser removido) da casa ativa não pode deixar a pessoa
-- sem casa: a ativa passa a ser a mais antiga das que sobraram. Só fica nula se não sobrar nenhuma.
-- O `is null` cobre a exclusão da casa inteira, em que o FK zera a coluna antes do cascade
-- chegar em home_members. O join com homes ignora a casa que está sendo excluída.
create or replace function public.handle_member_removed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles p
  set current_home_id = (
    select m.home_id
    from public.home_members m
    join public.homes h on h.id = m.home_id
    where m.user_id = old.user_id
      and m.home_id <> old.home_id
    order by m.created_at, m.home_id
    limit 1
  )
  where p.id = old.user_id
    and (p.current_home_id = old.home_id or p.current_home_id is null);
  return old;
end;
$$;

revoke execute on function public.handle_member_removed() from public, anon, authenticated;

-- Quem já ficou sem casa ativa tendo casa (antes desta correção) ganha uma.
update public.profiles p
set current_home_id = (
  select m.home_id from public.home_members m
  where m.user_id = p.id
  order by m.created_at, m.home_id
  limit 1
)
where p.current_home_id is null
  and p.onboarding_completed
  and exists (select 1 from public.home_members m where m.user_id = p.id);
