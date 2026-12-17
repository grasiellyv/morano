-- pgTAP: o limite do assistente é decidido pelo banco (o cliente não escolhe limite nem janela)
-- e serializado por usuário.
begin;
create extension if not exists pgtap with schema extensions;

select plan(5);

do $$
begin
  perform set_config('t.a', tests.create_user('a42@morano.test')::text, true);
end $$;

select tests.authenticate_as(current_setting('t.a')::uuid);
select is(
  (select count(*)::int from generate_series(1, 6) g where public.assistant_rate_limit_hit()),
  6, 'as 6 primeiras chamadas do minuto passam');
select ok(not public.assistant_rate_limit_hit(), 'a 7ª é negada');
select ok(not public.assistant_rate_limit_hit(1000, 60), 'pedir um limite maior não libera');
select ok(not public.assistant_rate_limit_hit(6, 0), 'pedir uma janela menor não libera');
select tests.clear_authentication(); reset role;

select ok(exists (
  select 1 from pg_locks l, (select hashtextextended('assistant_rate_limit:' || current_setting('t.a'), 0) as k) x
  where l.locktype = 'advisory' and l.pid = pg_backend_pid() and l.granted and l.objsubid = 1
    and l.classid::bigint = ((x.k >> 32) & 4294967295) and l.objid::bigint = (x.k & 4294967295)
), 'a contagem é serializada por usuário');

select * from finish();
rollback;
