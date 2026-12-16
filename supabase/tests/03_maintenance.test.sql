-- pgTAP: equipamentos (appliances). A primeira versão de Manutenção foi removida em 20261217000000.
-- A = dono da casa A · M = morador da casa A · B = estranho (dono da casa B).
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

do $$
begin
  perform set_config('t.a', tests.create_user('a@morano.test')::text, true);
  perform set_config('t.b', tests.create_user('b@morano.test')::text, true);
  perform set_config('t.m', tests.create_user('m@morano.test')::text, true);
  perform set_config('t.home_a', gen_random_uuid()::text, true);
  perform set_config('t.home_b', gen_random_uuid()::text, true);
  perform set_config('t.room_a', gen_random_uuid()::text, true);
  perform set_config('t.room_b', gen_random_uuid()::text, true);

  insert into public.homes (id, name, created_by) values
    (current_setting('t.home_a')::uuid, 'Casa A', current_setting('t.a')::uuid),
    (current_setting('t.home_b')::uuid, 'Casa B', current_setting('t.b')::uuid);
  insert into public.home_members (home_id, user_id, role)
  values (current_setting('t.home_a')::uuid, current_setting('t.m')::uuid, 'member');
  insert into public.rooms (id, home_id, name) values
    (current_setting('t.room_a')::uuid, current_setting('t.home_a')::uuid, 'Cozinha A'),
    (current_setting('t.room_b')::uuid, current_setting('t.home_b')::uuid, 'Cozinha B');
end $$;

select hasnt_table('public', 'home_issues', 'home_issues foi removida');
select hasnt_table('public', 'issue_events', 'issue_events foi removida');
select hasnt_table('public', 'maintenance_records', 'maintenance_records foi removida');
select has_table('public', 'appliances', 'appliances continua');

select tests.clear_authentication();
select throws_ok($$ select * from public.appliances $$, '42501', null, 'visitante não lê equipamentos');
reset role;

select tests.authenticate_as(current_setting('t.a')::uuid);
select lives_ok(
  format($$ insert into public.appliances (home_id, room_id, name, category) values (%L, %L, 'Geladeira', 'geladeira') $$,
         current_setting('t.home_a'), current_setting('t.room_a')),
  'morador cadastra equipamento num cômodo da casa'
);
select throws_ok(
  format($$ insert into public.appliances (home_id, room_id, name) values (%L, %L, 'Cruzado') $$,
         current_setting('t.home_a'), current_setting('t.room_b')),
  'P0001', 'cross_home_reference', 'cômodo de outra casa é recusado'
);
select throws_ok(
  format($$ insert into public.appliances (home_id, name) values (%L, 'Intruso') $$, current_setting('t.home_b')),
  '42501', null, 'não cadastra na casa dos outros'
);
select throws_ok(
  format($$ insert into public.appliances (home_id, name) values (%L, '   ') $$, current_setting('t.home_a')),
  '23514', null, 'nome em branco é recusado'
);
select throws_ok(
  format($$ update public.appliances set home_id = %L where name = 'Geladeira' $$, current_setting('t.home_b')),
  '42501', null, 'equipamento não muda de casa'
);

reset role;
select tests.authenticate_as(current_setting('t.m')::uuid);
select is(
  tests.affected_rows($$ update public.appliances set brand = 'Consul' where name = 'Geladeira' $$),
  1, 'outro morador edita o equipamento'
);

reset role;
select tests.authenticate_as(current_setting('t.b')::uuid);
select is((select count(*)::int from public.appliances), 0, 'estranho não vê os equipamentos');
select is(
  tests.affected_rows($$ delete from public.appliances $$), 0, 'estranho não apaga os equipamentos'
);

select tests.clear_authentication(); reset role;
delete from public.rooms where id = current_setting('t.room_a')::uuid;
select is(
  (select room_id from public.appliances where name = 'Geladeira'),
  null, 'apagar o cômodo mantém o equipamento, sem cômodo'
);

select * from finish();
rollback;
