-- pgTAP: pet_care_items ↔ compras — as três origens (evento, manutenção, cuidado de animal) nunca
-- ficam juntas num item; excluir o cuidado apaga só o que ainda está pendente.
-- A = dono da casa A · B = dono da casa B.
begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

do $$
begin
  perform set_config('t.a', tests.create_user('a15@morano.test')::text, true);
  perform set_config('t.b', tests.create_user('b15@morano.test')::text, true);
  perform set_config('t.home_a', gen_random_uuid()::text, true);
  perform set_config('t.home_b', gen_random_uuid()::text, true);
  perform set_config('t.pet_a', gen_random_uuid()::text, true);
  perform set_config('t.pet_b', gen_random_uuid()::text, true);
  perform set_config('t.c1', gen_random_uuid()::text, true);
  perform set_config('t.c2', gen_random_uuid()::text, true);
  perform set_config('t.c_b', gen_random_uuid()::text, true);
  perform set_config('t.ev', gen_random_uuid()::text, true);
  perform set_config('t.mt', gen_random_uuid()::text, true);

  insert into public.homes (id, name, created_by) values
    (current_setting('t.home_a')::uuid, 'Casa A15', current_setting('t.a')::uuid),
    (current_setting('t.home_b')::uuid, 'Casa B15', current_setting('t.b')::uuid);
  insert into public.pets (id, home_id, name, species) values
    (current_setting('t.pet_a')::uuid, current_setting('t.home_a')::uuid, 'Rex', 'cachorro'),
    (current_setting('t.pet_b')::uuid, current_setting('t.home_b')::uuid, 'Mia', 'gato');
  insert into public.pet_care_items (id, home_id, pet_id, kind, name) values
    (current_setting('t.c1')::uuid, current_setting('t.home_a')::uuid, current_setting('t.pet_a')::uuid, 'remedio', 'Vermífugo'),
    (current_setting('t.c2')::uuid, current_setting('t.home_a')::uuid, current_setting('t.pet_a')::uuid, 'outro', 'Ração'),
    (current_setting('t.c_b')::uuid, current_setting('t.home_b')::uuid, current_setting('t.pet_b')::uuid, 'remedio', 'Remédio B');
  insert into public.events (id, home_id, title, start_date, created_by)
  values (current_setting('t.ev')::uuid, current_setting('t.home_a')::uuid, 'Festa', '2026-12-30', current_setting('t.a')::uuid);
  insert into public.maintenance_items (id, home_id, title, created_by)
  values (current_setting('t.mt')::uuid, current_setting('t.home_a')::uuid, 'Trocar filtro', current_setting('t.a')::uuid);
end $$;

select is(
  (select count(*)::int from pg_catalog.pg_proc
   where proname = 'add_shopping_item' and pronamespace = 'public'::regnamespace),
  1,
  'só existe uma função add_shopping_item (sem sobrecarga ambígua)'
);

select tests.authenticate_as(current_setting('t.a')::uuid);

-- 1) inserção vinculada e reenvio idempotente --------------------------------------------------
select is(
  (select public.add_shopping_item(current_setting('t.home_a')::uuid, 'Pet Item', null, 1, 'un', null, null, 'abastecimento', 'normal', null, null, current_setting('t.c1')::uuid)->>'result'),
  'inserted',
  'item do cuidado é inserido'
);
select is(
  (select pet_care_item_id from public.shopping_items where name = 'Pet Item'),
  current_setting('t.c1')::uuid,
  'o item inserido fica vinculado ao cuidado'
);
select is(
  (select public.add_shopping_item(current_setting('t.home_a')::uuid, 'Pet Item', null, 1, 'un', null, null, 'abastecimento', 'normal', null, null, current_setting('t.c1')::uuid)->>'result'),
  'unchanged',
  'reenviar o mesmo cuidado não soma outra vez'
);
select is(
  (select quantity::int from public.shopping_items where name = 'Pet Item'),
  1,
  'a quantidade continua 1 depois do reenvio'
);

-- 2) cuidado → evento: soma e desvincula os dois ------------------------------------------------
select is(
  (select public.add_shopping_item(current_setting('t.home_a')::uuid, 'Pet Item', null, 1, 'un', null, null, 'abastecimento', 'normal', current_setting('t.ev')::uuid)->>'result'),
  'merged',
  'somar de outra origem (evento) mescla'
);
select ok(
  (select pet_care_item_id is null and event_id is null and maintenance_item_id is null from public.shopping_items where name = 'Pet Item'),
  'cuidado → evento: nenhuma origem sobrevive'
);

-- 3) evento → cuidado ----------------------------------------------------------------------------
select public.add_shopping_item(current_setting('t.home_a')::uuid, 'Item Ev', null, 1, 'un', null, null, 'abastecimento', 'normal', current_setting('t.ev')::uuid);
select public.add_shopping_item(current_setting('t.home_a')::uuid, 'Item Ev', null, 1, 'un', null, null, 'abastecimento', 'normal', null, null, current_setting('t.c1')::uuid);
select ok(
  (select pet_care_item_id is null and event_id is null and maintenance_item_id is null from public.shopping_items where name = 'Item Ev'),
  'evento → cuidado: nenhuma origem sobrevive'
);

-- 4) manutenção → cuidado -------------------------------------------------------------------------
select public.add_shopping_item(current_setting('t.home_a')::uuid, 'Item Mt', null, 1, 'un', null, null, 'abastecimento', 'normal', null, current_setting('t.mt')::uuid);
select public.add_shopping_item(current_setting('t.home_a')::uuid, 'Item Mt', null, 1, 'un', null, null, 'abastecimento', 'normal', null, null, current_setting('t.c1')::uuid);
select ok(
  (select pet_care_item_id is null and event_id is null and maintenance_item_id is null from public.shopping_items where name = 'Item Mt'),
  'manutenção → cuidado: nenhuma origem sobrevive'
);

-- 5) cuidado → manutenção ---------------------------------------------------------------------------
select public.add_shopping_item(current_setting('t.home_a')::uuid, 'Item Pm', null, 1, 'un', null, null, 'abastecimento', 'normal', null, null, current_setting('t.c1')::uuid);
select public.add_shopping_item(current_setting('t.home_a')::uuid, 'Item Pm', null, 1, 'un', null, null, 'abastecimento', 'normal', null, current_setting('t.mt')::uuid);
select ok(
  (select pet_care_item_id is null and event_id is null and maintenance_item_id is null from public.shopping_items where name = 'Item Pm'),
  'cuidado → manutenção: nenhuma origem sobrevive'
);

-- 6) soma "solta" (sem origem) também desvincula ----------------------------------------------------
select public.add_shopping_item(current_setting('t.home_a')::uuid, 'Item Solto', null, 1, 'un', null, null, 'abastecimento', 'normal', null, null, current_setting('t.c1')::uuid);
select public.add_shopping_item(current_setting('t.home_a')::uuid, 'Item Solto', null, 1, 'un', null, null, 'abastecimento', 'normal');
select is(
  (select pet_care_item_id from public.shopping_items where name = 'Item Solto'),
  null,
  'soma sem origem desvincula o cuidado'
);

-- 7) cuidado de outra casa vira "sem vínculo" --------------------------------------------------------
select public.add_shopping_item(current_setting('t.home_a')::uuid, 'Item Cross', null, 1, 'un', null, null, 'abastecimento', 'normal', null, null, current_setting('t.c_b')::uuid);
select is(
  (select pet_care_item_id from public.shopping_items where name = 'Item Cross'),
  null,
  'cuidado de outra casa não vincula'
);

-- 8) nunca duas origens no mesmo item, em nenhum cenário acima ---------------------------------------
select is(
  (select count(*)::int from public.shopping_items
   where (event_id is not null)::int + (maintenance_item_id is not null)::int + (pet_care_item_id is not null)::int > 1),
  0,
  'nenhum item tem duas origens ao mesmo tempo'
);

-- 9) excluir o cuidado: pendente some, comprado só desvincula ----------------------------------------
select public.add_shopping_item(current_setting('t.home_a')::uuid, 'Pendente C2', null, 1, 'un', null, null, 'abastecimento', 'normal', null, null, current_setting('t.c2')::uuid);
select tests.clear_authentication(); reset role;
insert into public.shopping_items (home_id, name, quantity, unit, is_purchased, mission, pet_care_item_id)
values (current_setting('t.home_a')::uuid, 'Comprado C2', 1, 'un', true, 'abastecimento', current_setting('t.c2')::uuid);

select tests.authenticate_as(current_setting('t.a')::uuid);
delete from public.pet_care_items where id = current_setting('t.c2')::uuid;
select tests.clear_authentication(); reset role;

select is(
  (select count(*)::int from public.shopping_items where name = 'Pendente C2'),
  0,
  'excluir o cuidado apaga o item pendente vinculado'
);
select is(
  (select count(*)::int from public.shopping_items where name = 'Comprado C2' and pet_care_item_id is null),
  1,
  'item já comprado fica no histórico, só desvinculado'
);

-- 10) isolamento: B não vê cuidados de A ---------------------------------------------------------------
select tests.authenticate_as(current_setting('t.b')::uuid);
select is(
  (select count(*)::int from public.pet_care_items where home_id = current_setting('t.home_a')::uuid),
  0,
  'dono de outra casa não vê cuidados de A'
);
select tests.clear_authentication(); reset role;

select * from finish();
rollback;
