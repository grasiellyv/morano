-- Exclusão da própria conta (LGPD, art. 18). Apaga na hora, numa transação só.
--
--  * Casa em que a pessoa é a única moradora: apagada, com tudo dentro.
--  * Casa compartilhada: continua. Se a pessoa era a única dona, o morador mais antigo vira dono.
--  * O que ela criou em casas que continuam fica, sem vínculo com ela.

-- Três FKs impediam apagar o usuário: passam a desvincular.
alter table public.events alter column created_by drop not null;
alter table public.events drop constraint events_created_by_fkey;
alter table public.events
  add constraint events_created_by_fkey foreign key (created_by) references auth.users (id) on delete set null;

alter table public.home_invites alter column invited_by drop not null;
alter table public.home_invites drop constraint home_invites_invited_by_fkey;
alter table public.home_invites
  add constraint home_invites_invited_by_fkey foreign key (invited_by) references auth.users (id) on delete set null;

alter table public.shopping_sessions alter column finished_by drop not null;
alter table public.shopping_sessions drop constraint shopping_sessions_finished_by_fkey;
alter table public.shopping_sessions
  add constraint shopping_sessions_finished_by_fkey foreign key (finished_by) references public.profiles (id) on delete set null;

-- Sem parâmetro de propósito: só dá para apagar a conta de quem está chamando.
create function public.delete_my_account()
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
    elsif not exists (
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
