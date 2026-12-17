-- pgTAP: casa apagada entra na fila de limpeza do Storage, na mesma transação (LGPD).
-- U mora sozinho em S e divide H com M.
begin;
create extension if not exists pgtap with schema extensions;

select plan(8);

do $$
declare
  u uuid := tests.create_user('u32@morano.test');
  m uuid := tests.create_user('m32@morano.test');
  s uuid := gen_random_uuid();
  h uuid := gen_random_uuid();
begin
  perform set_config('t.u', u::text, true);
  perform set_config('t.s', s::text, true);
  perform set_config('t.h', h::text, true);
  insert into public.homes (id, name, created_by) values (s, 'Só minha 32', u), (h, 'Compartilhada 32', u);
  insert into public.home_members (home_id, user_id, role) values (h, m, 'member');
end $$;

select is(
  (select relrowsecurity from pg_class where oid = 'public.home_files_cleanup'::regclass),
  true,
  'RLS ligada'
);
select ok(not has_table_privilege('anon', 'public.home_files_cleanup', 'SELECT'), 'visitante não lê a fila');
select ok(not has_table_privilege('authenticated', 'public.home_files_cleanup', 'SELECT'), 'usuário não lê a fila');
select ok(not has_table_privilege('authenticated', 'public.home_files_cleanup', 'INSERT,UPDATE,DELETE'), 'usuário não mexe na fila');
select ok(has_table_privilege('service_role', 'public.home_files_cleanup', 'SELECT,UPDATE,DELETE'), 'o servidor processa a fila');

select tests.authenticate_as(current_setting('t.u')::uuid);
select lives_ok($$ select public.delete_my_account() $$, 'excluir a conta continua funcionando');
select tests.clear_authentication(); reset role;

select is(
  (select count(*)::int from public.home_files_cleanup where home_id = current_setting('t.s')::uuid),
  1,
  'a casa apagada fica registrada para limpeza'
);
select is(
  (select count(*)::int from public.home_files_cleanup where home_id = current_setting('t.h')::uuid),
  0,
  'a casa que continua não entra na fila'
);

select * from finish();
rollback;
