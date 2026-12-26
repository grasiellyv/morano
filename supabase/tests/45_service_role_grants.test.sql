-- pgTAP: o servidor (service_role) lê e escreve nas tabelas do app, e continua assim nas tabelas futuras.
-- Em produção o service_role chegou sem nenhum privilégio de tabela (só na fila de limpeza), e a exclusão de conta,
-- que lista as casas com a chave secreta, falhava com "permission denied". Localmente o Supabase já concede tudo,
-- por isso este teste olha os privilégios de verdade, tabela por tabela.
begin;
create extension if not exists pgtap with schema extensions;

select plan(6);

select is(
  (select count(*)::int from pg_class c
   where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
     and not has_table_privilege('service_role', c.oid, 'SELECT,INSERT,UPDATE,DELETE')),
  0,
  'service_role lê e escreve em todas as tabelas do app'
);
select ok(has_table_privilege('service_role', 'public.home_members', 'SELECT'), 'lista as casas da conta (exclusão)');
select ok(has_table_privilege('service_role', 'public.homes', 'SELECT'), 'lista as casas da manutenção diária');
select ok(not has_table_privilege('service_role', 'public.homes', 'TRUNCATE'), 'service_role não ganha TRUNCATE');

create table public.tabela_futura_45 (id int);
select ok(
  has_table_privilege('service_role', 'public.tabela_futura_45', 'SELECT,INSERT,UPDATE,DELETE'),
  'tabela criada depois já nasce com acesso do servidor'
);
select ok(not has_table_privilege('anon', 'public.tabela_futura_45', 'SELECT'), 'e continua fechada para o visitante');

select * from finish();
rollback;
