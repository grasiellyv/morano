-- Importação de lista por IA: limite por pessoa por mês e teto de gasto do app por mês.
-- A linha é criada ANTES da chamada paga com o custo máximo (reserva) e acertada depois pelo
-- uso real. Só o servidor (service role) lê ou escreve.
create table public.shopping_import_usage (
  id bigint generated always as identity primary key,
  -- set null: excluir a conta não pode devolver orçamento do mês.
  user_id uuid references public.profiles (id) on delete set null,
  cost_micros integer not null check (cost_micros >= 0),
  created_at timestamptz not null default now()
);

create index shopping_import_usage_created_idx on public.shopping_import_usage (created_at);
create index shopping_import_usage_user_idx on public.shopping_import_usage (user_id);

alter table public.shopping_import_usage enable row level security;
revoke all on public.shopping_import_usage from anon, authenticated;

create function public.shopping_import_begin(
  p_user uuid,
  p_reserve integer,
  p_budget integer,
  p_user_limit integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_month timestamptz :=
    date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
  v_count integer;
  v_spent bigint;
  v_id bigint;
begin
  -- Serializa as reservas: sem isso, pedidos simultâneos leriam o mesmo total e furariam o teto.
  perform pg_advisory_xact_lock(hashtext('shopping_import_usage'));

  delete from public.shopping_import_usage where created_at < v_month - interval '3 months';

  select count(*) into v_count
  from public.shopping_import_usage
  where user_id = p_user and created_at >= v_month;
  if v_count >= p_user_limit then
    return jsonb_build_object('ok', false, 'reason', 'user_limit');
  end if;

  select coalesce(sum(cost_micros), 0) into v_spent
  from public.shopping_import_usage
  where created_at >= v_month;
  if v_spent + p_reserve > p_budget then
    return jsonb_build_object('ok', false, 'reason', 'budget');
  end if;

  insert into public.shopping_import_usage (user_id, cost_micros)
  values (p_user, p_reserve)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create function public.shopping_import_settle(p_id bigint, p_cost integer)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.shopping_import_usage set cost_micros = greatest(p_cost, 0) where id = p_id;
$$;

revoke all on function public.shopping_import_begin(uuid, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.shopping_import_settle(bigint, integer) from public, anon, authenticated;
grant execute on function public.shopping_import_begin(uuid, integer, integer, integer) to service_role;
grant execute on function public.shopping_import_settle(bigint, integer) to service_role;
