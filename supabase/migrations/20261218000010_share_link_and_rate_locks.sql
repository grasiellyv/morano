-- Auditoria de 16/12: SEC-AUTH-05 (resto), SEC-PAY-06 e SEC-INJ-04.
-- Equipamentos já ganhou o mesmo lock em 20261218000002_appliance_limit_lock.

-- 1) SEC-AUTH-05. O link público é um por casa e todo mundo que gerencia compras lê o token.
--    20261217000016 só apaga o link criado por quem saiu; aqui ele cai sempre que alguém que
--    podia ler o token perde esse acesso.

-- Saída da casa. BEFORE: depois do delete o cascade já levou a linha de permissões.
create or replace function public.drop_share_link_on_member_exit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role in ('owner', 'admin') or coalesce((
    select p.can_manage_shopping from public.home_member_permissions p
    where p.home_id = old.home_id and p.user_id = old.user_id
  ), true) then
    delete from public.shopping_share_links where home_id = old.home_id;
  end if;
  return old;
end;
$$;

revoke all on function public.drop_share_link_on_member_exit() from public, anon, authenticated;

drop trigger if exists on_home_member_exit_drop_share_link on public.home_members;
create trigger on_home_member_exit_drop_share_link
  before delete on public.home_members
  for each row execute function public.drop_share_link_on_member_exit();

-- Admin rebaixado a membro sem permissão de compras.
create or replace function public.drop_share_link_on_demotion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role in ('owner', 'admin') and new.role not in ('owner', 'admin') and not coalesce((
    select p.can_manage_shopping from public.home_member_permissions p
    where p.home_id = new.home_id and p.user_id = new.user_id
  ), true) then
    delete from public.shopping_share_links where home_id = new.home_id;
  end if;
  return new;
end;
$$;

revoke all on function public.drop_share_link_on_demotion() from public, anon, authenticated;

drop trigger if exists on_home_member_demoted_drop_share_link on public.home_members;
create trigger on_home_member_demoted_drop_share_link
  after update of role on public.home_members
  for each row execute function public.drop_share_link_on_demotion();

-- Membro que perde can_manage_shopping (sem linha de permissões = tinha).
create or replace function public.drop_share_link_on_permission_loss()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not new.can_manage_shopping
     and (tg_op = 'INSERT' or old.can_manage_shopping)
     and exists (
       select 1 from public.home_members m
       where m.home_id = new.home_id and m.user_id = new.user_id
         and m.role not in ('owner', 'admin')
     ) then
    delete from public.shopping_share_links where home_id = new.home_id;
  end if;
  return new;
end;
$$;

revoke all on function public.drop_share_link_on_permission_loss() from public, anon, authenticated;

drop trigger if exists on_permission_loss_drop_share_link on public.home_member_permissions;
create trigger on_permission_loss_drop_share_link
  after insert or update of can_manage_shopping on public.home_member_permissions
  for each row execute function public.drop_share_link_on_permission_loss();

-- 2) SEC-PAY-06. O lock vem antes do count(*): a segunda requisição espera a primeira terminar
--    e conta já com a linha dela.
create or replace function public.plan_limit_homes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := coalesce((select auth.uid()), new.created_by);
  v_max int;
begin
  if v_uid is null then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('plan_limit_homes:' || v_uid::text, 0));

  select l.max_homes into v_max from public.plan_limits(public.plan_of_user(v_uid)) l;

  if v_max is not null
     and (select count(*) from public.homes h where h.created_by = v_uid) >= v_max then
    raise exception using errcode = 'P0001', message = 'plan_limit_homes',
      detail = format('plan allows %s home(s)', v_max);
  end if;
  return new;
end;
$$;

create or replace function public.plan_limit_tasks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max int;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'active' then
      return new;
    end if;
  elsif not (new.status = 'active' and old.status <> 'active') then
    return new;
  end if;

  if (select auth.uid()) is not null and not public.is_home_member(new.home_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('plan_limit_tasks:' || new.home_id::text, 0));

  select l.max_active_tasks into v_max
  from public.plan_limits(public.home_owner_plan(new.home_id)) l;

  if v_max is not null
     and (select count(*) from public.tasks t
          where t.home_id = new.home_id and t.status = 'active') >= v_max then
    raise exception using errcode = 'P0001', message = 'plan_limit_tasks',
      detail = format('plan allows %s active task(s) per home', v_max);
  end if;
  return new;
end;
$$;

-- 3) SEC-INJ-04. Mesma assinatura (o app em produção envia os parâmetros), mas limite e janela
--    passam a ser fixos, e a contagem é serializada por usuário.
create or replace function public.assistant_rate_limit_hit(
  p_limit integer default 6,
  p_window_seconds integer default 60
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_count integer;
begin
  if v_uid is null then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('assistant_rate_limit:' || v_uid::text, 0));

  -- Higiene: o histórico só importa dentro da janela.
  delete from public.assistant_hits
  where user_id = v_uid and created_at < now() - interval '1 hour';

  select count(*) into v_count
  from public.assistant_hits
  where user_id = v_uid
    and created_at > now() - interval '60 seconds';

  if v_count >= 6 then
    return false;
  end if;

  insert into public.assistant_hits (user_id) values (v_uid);
  return true;
end;
$$;
