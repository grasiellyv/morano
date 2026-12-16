-- pgTAP: manutenção ligada a um equipamento (maintenance_items.appliance_id).
-- A = dono da casa A · B = dono da casa B.
begin;
create extension if not exists pgtap with schema extensions;

select plan(6);

do $$
begin
  perform set_config('t.a', tests.create_user('a30@morano.test')::text, true);
  perform set_config('t.b', tests.create_user('b30@morano.test')::text, true);
  perform set_config('t.home_a', gen_random_uuid()::text, true);
  perform set_config('t.home_b', gen_random_uuid()::text, true);
  perform set_config('t.app_a', gen_random_uuid()::text, true);
  perform set_config('t.app_b', gen_random_uuid()::text, true);

  insert into public.homes (id, name, created_by) values
    (current_setting('t.home_a')::uuid, 'Casa A30', current_setting('t.a')::uuid),
    (current_setting('t.home_b')::uuid, 'Casa B30', current_setting('t.b')::uuid);
  insert into public.appliances (id, home_id, name, category) values
    (current_setting('t.app_a')::uuid, current_setting('t.home_a')::uuid, 'Geladeira A', 'geladeira'),
    (current_setting('t.app_b')::uuid, current_setting('t.home_b')::uuid, 'Geladeira B', 'geladeira');
end $$;

select tests.authenticate_as(current_setting('t.a')::uuid);

select lives_ok(
  format($$ insert into public.maintenance_items (home_id, created_by, title, appliance_id) values (%L, %L, 'Não gela', %L) $$,
         current_setting('t.home_a'), current_setting('t.a'), current_setting('t.app_a')),
  'registra manutenção ligada a um equipamento da casa'
);
select throws_ok(
  format($$ insert into public.maintenance_items (home_id, created_by, title, appliance_id) values (%L, %L, 'Cruzada', %L) $$,
         current_setting('t.home_a'), current_setting('t.a'), current_setting('t.app_b')),
  'P0001', 'cross_home_reference', 'equipamento de outra casa é recusado ao criar'
);
select throws_ok(
  format($$ update public.maintenance_items set appliance_id = %L where title = 'Não gela' $$, current_setting('t.app_b')),
  'P0001', 'cross_home_reference', 'equipamento de outra casa é recusado ao editar'
);
select lives_ok(
  $$ update public.maintenance_items set appliance_id = null where title = 'Não gela' $$,
  'dá para desligar o equipamento'
);
select lives_ok(
  format($$ update public.maintenance_items set appliance_id = %L where title = 'Não gela' $$, current_setting('t.app_a')),
  'e ligar de novo'
);

select tests.clear_authentication(); reset role;
delete from public.appliances where id = current_setting('t.app_a')::uuid;
select is(
  (select appliance_id from public.maintenance_items where title = 'Não gela'),
  null, 'apagar o equipamento mantém o histórico de manutenção, sem o vínculo'
);

select * from finish();
rollback;
