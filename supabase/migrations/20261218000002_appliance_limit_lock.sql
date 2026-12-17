-- O limite de equipamentos contava e inseria sem trava: requisições simultâneas
-- liam a mesma contagem e todas passavam. A trava por casa serializa só as
-- operações que ocupam vaga (cadastro ativo e desarquivamento) e dura até o fim
-- da transação; a contagem seguinte já enxerga o que a anterior gravou.
create or replace function public.plan_limit_appliances()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max int;
begin
  if tg_op = 'INSERT' then
    if new.archived_at is not null then
      return new;
    end if;
  elsif not (old.archived_at is not null and new.archived_at is null) then
    return new;
  end if;

  if (select auth.uid()) is not null and not public.is_home_member(new.home_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('plan_limit_appliances:' || new.home_id::text, 0));

  select l.max_appliances into v_max
  from public.plan_limits(public.home_owner_plan(new.home_id)) l;

  if v_max is not null
     and (select count(*) from public.appliances a
          where a.home_id = new.home_id and a.archived_at is null) >= v_max then
    raise exception using errcode = 'P0001', message = 'plan_limit_appliances',
      detail = format('plan allows %s active appliance(s) per home', v_max);
  end if;
  return new;
end;
$$;
