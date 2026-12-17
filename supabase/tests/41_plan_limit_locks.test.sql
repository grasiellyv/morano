-- pgTAP: os limites do plano contam linhas antes de inserir; sem um lock por usuário/casa,
-- requisições simultâneas contam o mesmo valor e todas passam. (Equipamentos: 20261218000002.)
begin;
create extension if not exists pgtap with schema extensions;

select plan(2);

create function pg_temp.holds(p_key text) returns boolean language sql as $$
  select exists (
    select 1 from pg_locks l, (select hashtextextended(p_key, 0) as k) x
    where l.locktype = 'advisory' and l.pid = pg_backend_pid() and l.granted and l.objsubid = 1
      and l.classid::bigint = ((x.k >> 32) & 4294967295) and l.objid::bigint = (x.k & 4294967295)
  )
$$;

do $$
begin
  perform set_config('t.a', tests.create_user('a41@morano.test')::text, true);
  perform set_config('t.home', gen_random_uuid()::text, true);
  insert into public.homes (id, name, created_by) values
    (current_setting('t.home')::uuid, 'Casa A41', current_setting('t.a')::uuid);
end $$;

select ok(pg_temp.holds('plan_limit_homes:' || current_setting('t.a')),
  'criar casa no grátis serializa por usuário');

insert into public.tasks (home_id, title) values (current_setting('t.home')::uuid, 'Varrer');
select ok(pg_temp.holds('plan_limit_tasks:' || current_setting('t.home')),
  'criar tarefa no grátis serializa por casa');

select * from finish();
rollback;
