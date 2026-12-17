-- pgTAP: freio de tentativas de login por conta (SEC-AUTH-08).
begin;
create extension if not exists pgtap with schema extensions;

select plan(7);

select ok(not has_function_privilege('anon', 'public.login_attempt_begin(text)', 'execute'),
  'anônimo não mexe no contador');
select ok(not has_function_privilege('authenticated', 'public.login_attempt_clear(text)', 'execute'),
  'usuário logado não zera o contador');
select ok(
  (select bool_and(public.login_attempt_begin(repeat('a', 64))) from generate_series(1, 8)),
  'oito tentativas passam');
select ok(not public.login_attempt_begin(repeat('a', 64)), 'a nona é barrada');
select ok(public.login_attempt_begin(repeat('b', 64)), 'outra conta não é afetada');
update public.login_attempts set window_start = now() - interval '16 minutes'
  where email_hash = repeat('a', 64);
select ok(public.login_attempt_begin(repeat('a', 64)), 'passados 15 minutos, volta a entrar');
select public.login_attempt_clear(repeat('a', 64));
select is((select count(*)::int from public.login_attempts where email_hash = repeat('a', 64)), 0,
  'login certo zera o contador');

select * from finish();
rollback;
