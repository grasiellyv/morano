-- pgTAP: pantry_items — membro lê/escreve, outra casa não vê, e estoque baixo não cria item de compras.
begin;
create extension if not exists pgtap with schema extensions;

select plan(6);

do $$
begin
  perform set_config('t.a', tests.create_user('a20@morano.test')::text, true);
  perform set_config('t.b', tests.create_user('b20@morano.test')::text, true);
  perform set_config('t.home_a', gen_random_uuid()::text, true);
  insert into public.homes (id, name, created_by) values
    (current_setting('t.home_a')::uuid, 'Casa A20', current_setting('t.a')::uuid);
end $$;

select tests.authenticate_as(current_setting('t.a')::uuid);

select lives_ok(
  format($q$insert into public.pantry_items (home_id, name, quantity, unit, low_threshold) values (%L, 'Arroz', 0, 'kg', 2)$q$, current_setting('t.home_a')),
  'membro cadastra item abaixo do mínimo'
);
select is(
  (select count(*)::int from public.shopping_items where home_id = current_setting('t.home_a')::uuid), 0,
  'estoque baixo não cria item de compras sozinho'
);
select lives_ok($q$update public.pantry_items set quantity = 5 where name = 'Arroz'$q$, 'membro ajusta a quantidade');
select throws_ok($q$update public.pantry_items set quantity = -1 where name = 'Arroz'$q$, '23514', null, 'quantidade negativa é rejeitada');

select tests.clear_authentication(); reset role;
select tests.authenticate_as(current_setting('t.b')::uuid);
select is((select count(*)::int from public.pantry_items), 0, 'outra casa não vê o estoque');
select throws_ok(
  format($q$insert into public.pantry_items (home_id, name, unit) values (%L, 'Invasor', 'un')$q$, current_setting('t.home_a')),
  '42501', null, 'outra casa não escreve no estoque'
);

select * from finish();
rollback;
