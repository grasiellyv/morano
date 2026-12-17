-- A concorrência em si não cabe no pgTAP (uma conexão só). Aqui garantimos que
-- o trigger do limite continua pegando a trava por casa antes de contar.
begin;
select plan(2);

select ok(
  pg_get_functiondef('public.plan_limit_appliances()'::regprocedure)
    ~ 'pg_advisory_xact_lock\(hashtextextended\(''plan_limit_appliances:'' \|\| new\.home_id',
  'limite de equipamentos pega trava por casa'
);

select ok(
  position('pg_advisory_xact_lock' in pg_get_functiondef('public.plan_limit_appliances()'::regprocedure))
    < position('count(*)' in pg_get_functiondef('public.plan_limit_appliances()'::regprocedure)),
  'a trava vem antes da contagem'
);

select * from finish();
rollback;
