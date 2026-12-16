-- pgTAP: excluir a própria conta (LGPD).
-- U é dono de S (mora sozinho) e de H (com M, mais antigo, e N), e morador de X (de O).
begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

do $$
declare
  u uuid := tests.create_user('u18@morano.test');
  m uuid := tests.create_user('m18@morano.test');
  n uuid := tests.create_user('n18@morano.test');
  o uuid := tests.create_user('o18@morano.test');
  s uuid := gen_random_uuid();
  h uuid := gen_random_uuid();
  x uuid := gen_random_uuid();
begin
  perform set_config('t.u', u::text, true);
  perform set_config('t.m', m::text, true);
  perform set_config('t.n', n::text, true);
  perform set_config('t.o', o::text, true);
  perform set_config('t.s', s::text, true);
  perform set_config('t.h', h::text, true);
  perform set_config('t.x', x::text, true);

  insert into public.homes (id, name, created_by) values
    (s, 'Só minha 18', u), (h, 'Compartilhada 18', u), (x, 'Dos outros 18', o);
  insert into public.home_members (home_id, user_id, role, created_at) values
    (h, m, 'member', now() + interval '1 minute'),
    (h, n, 'admin', now() + interval '2 minutes'),
    (x, u, 'member', now() + interval '3 minutes');

  insert into public.tasks (home_id, title, created_by) values (s, 'Tarefa só minha', u), (h, 'Tarefa da casa', u);
  insert into public.events (home_id, title, start_date, created_by) values
    (x, 'Jantar que U criou', '2026-12-20', u), (s, 'Evento só meu', '2026-12-21', u);
  insert into public.shopping_sessions (home_id, finished_by, items_count, items) values
    (x, u, 1, '[]'::jsonb), (h, u, 1, '[]'::jsonb);
  insert into public.home_invites (home_id, invited_email, role, invited_by) values
    (h, 'alguem18@morano.test', 'member', u),
    (x, 'u18@morano.test', 'member', o);
end $$;

select ok(
  not has_function_privilege('anon', 'public.delete_my_account()', 'EXECUTE'),
  'visitante não pode chamar'
);

select throws_ok(
  $$ select public.delete_my_account() $$,
  '42501', 'not_authenticated',
  'sem sessão de usuário não apaga nada'
);

select tests.authenticate_as(current_setting('t.u')::uuid);
select lives_ok($$ select public.delete_my_account() $$, 'a pessoa apaga a própria conta');
select tests.clear_authentication(); reset role;

select is((select count(*)::int from auth.users where id = current_setting('t.u')::uuid), 0, 'o login some');
select is((select count(*)::int from public.profiles where id = current_setting('t.u')::uuid), 0, 'o perfil some');
select is((select count(*)::int from public.subscriptions where user_id = current_setting('t.u')::uuid), 0, 'a assinatura some');
select is((select count(*)::int from public.homes where id = current_setting('t.s')::uuid), 0, 'a casa em que morava sozinho é apagada');
select is((select count(*)::int from public.tasks where home_id = current_setting('t.s')::uuid), 0, 'com tudo que tinha dentro');

select is(
  (select user_id from public.home_members where home_id = current_setting('t.h')::uuid and role = 'owner'),
  current_setting('t.m')::uuid,
  'a casa compartilhada passa para o morador mais antigo'
);
select is(
  (select count(*)::int from public.tasks where home_id = current_setting('t.h')::uuid),
  1,
  'e as tarefas dela continuam'
);
select is(
  (select count(*)::int from public.events where home_id = current_setting('t.x')::uuid and created_by is null),
  1,
  'evento criado em casa dos outros fica, sem o nome de quem saiu'
);
select is(
  (select count(*)::int from public.shopping_sessions where home_id = current_setting('t.x')::uuid and finished_by is null),
  1,
  'histórico de compras fica, sem o nome de quem saiu'
);
select is(
  (select count(*)::int from public.home_invites where home_id = current_setting('t.h')::uuid and invited_by is null),
  1,
  'convite que a pessoa mandou fica, sem o nome dela'
);
select is(
  (select count(*)::int from public.home_invites where invited_email = 'u18@morano.test'),
  0,
  'convites endereçados ao e-mail dela somem'
);
select is(
  (select count(*)::int from public.profiles where id in (current_setting('t.m')::uuid, current_setting('t.n')::uuid, current_setting('t.o')::uuid)),
  3,
  'ninguém mais é apagado'
);
select is(
  (select count(*)::int from public.account_deletion_log where deleted_at = now()),
  1,
  'fica um registro anônimo de que houve uma exclusão'
);

select * from finish();
rollback;
