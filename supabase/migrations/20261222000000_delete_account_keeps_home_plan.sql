-- Excluir a conta de quem criou uma casa compartilhada: o plano da casa (que é o de homes.created_by)
-- passa a ser o de quem herda a casa. Antes created_by virava null e a casa caía para o grátis, mesmo
-- com o novo dono PRO (sem anexos, com os limites de 5 equipamentos e 40 tarefas).
--
-- O novo "criador" é o outro dono que já existia ou, se não havia, o morador promovido a dono.
-- Mesmo corpo de delete_my_account (20261216000003) mais o bloco marcado abaixo.

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_email text;
  v_home  uuid;
begin
  if v_uid is null then
    raise exception using errcode = '42501', message = 'not_authenticated';
  end if;

  select email into v_email from auth.users where id = v_uid for update;
  if not found then
    raise exception using errcode = '42501', message = 'not_authenticated';
  end if;

  -- Trava as casas da pessoa: duas exclusões simultâneas na mesma casa não a deixam sem dono.
  perform 1 from public.homes h
  where exists (select 1 from public.home_members m where m.home_id = h.id and m.user_id = v_uid)
  order by h.id
  for update;

  for v_home in
    select home_id from public.home_members where user_id = v_uid
  loop
    if not exists (
      select 1 from public.home_members where home_id = v_home and user_id <> v_uid
    ) then
      delete from public.homes where id = v_home;
    else
      if not exists (
        select 1 from public.home_members
        where home_id = v_home and user_id <> v_uid and role = 'owner'
      ) then
        update public.home_members
        set role = 'owner'
        where id = (
          select id from public.home_members
          where home_id = v_home and user_id <> v_uid
          order by created_at, id
          limit 1
        );
      end if;

      -- Novo: quem criou a casa e sai deixa a criação (e com ela o plano) para o dono que fica.
      update public.homes
      set created_by = (
        select user_id from public.home_members
        where home_id = v_home and user_id <> v_uid and role = 'owner'
        order by created_at, id
        limit 1
      )
      where id = v_home and created_by = v_uid;
    end if;
  end loop;

  if v_email is not null then
    delete from public.home_invites where lower(invited_email) = lower(v_email);
  end if;

  insert into public.account_deletion_log (anonymized_ref) values (gen_random_uuid());

  -- profiles e tudo que é só da pessoa caem em cascata.
  delete from auth.users where id = v_uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
