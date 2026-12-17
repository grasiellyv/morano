-- pgTAP: teto de gasto e limite por pessoa da importação de lista por IA.
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

select ok(not has_function_privilege('anon', 'public.shopping_import_begin(uuid,integer,integer,integer)', 'execute'),
  'anônimo não reserva');
select ok(not has_function_privilege('authenticated', 'public.shopping_import_begin(uuid,integer,integer,integer)', 'execute'),
  'usuário logado não reserva direto');
select ok(not has_function_privilege('authenticated', 'public.shopping_import_settle(bigint,integer)', 'execute'),
  'usuário logado não altera o custo');
select ok(not has_table_privilege('authenticated', 'public.shopping_import_usage', 'select'),
  'usuário logado não lê a tabela');

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000033a1', 'import-a@teste.local'),
  ('00000000-0000-4000-8000-0000000033b2', 'import-b@teste.local');
delete from public.shopping_import_usage;

select ok(
  (select bool_and((public.shopping_import_begin('00000000-0000-4000-8000-0000000033a1', 10, 1000000, 10)->>'ok')::boolean)
   from generate_series(1, 10)),
  'dez importações passam');
select is(public.shopping_import_begin('00000000-0000-4000-8000-0000000033a1', 10, 1000000, 10)->>'reason',
  'user_limit', 'a décima primeira é barrada');

update public.shopping_import_usage set created_at = now() - interval '40 days';
select ok((public.shopping_import_begin('00000000-0000-4000-8000-0000000033a1', 10, 1000000, 10)->>'ok')::boolean,
  'mês novo, contagem nova');

delete from public.shopping_import_usage;
select ok((public.shopping_import_begin('00000000-0000-4000-8000-0000000033a1', 600, 1000, 10)->>'ok')::boolean,
  'reserva dentro do teto passa');
select is(public.shopping_import_begin('00000000-0000-4000-8000-0000000033b2', 600, 1000, 10)->>'reason',
  'budget', 'o teto é do app todo, não de cada pessoa');

select public.shopping_import_settle((select max(id) from public.shopping_import_usage), 100);
select ok((public.shopping_import_begin('00000000-0000-4000-8000-0000000033b2', 600, 1000, 10)->>'ok')::boolean,
  'acertar pelo custo real libera a diferença');

delete from auth.users where id = '00000000-0000-4000-8000-0000000033a1';
select is((select sum(cost_micros)::int from public.shopping_import_usage), 700,
  'excluir a conta não zera o gasto do mês');
select is((select count(*)::int from public.shopping_import_usage where user_id is null), 1,
  'o registro fica sem dono');

select * from finish();
rollback;
