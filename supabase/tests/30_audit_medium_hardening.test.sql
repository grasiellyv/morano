-- pgTAP: SEC-PAY-02 (quantidade negativa/NaN em Compras) e SEC-OPS-05c (grants excessivos).
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

do $$
begin
  perform set_config('t.a', tests.create_user('a30@morano.test')::text, true);
  perform set_config('t.home', gen_random_uuid()::text, true);
  insert into public.homes (id, name, created_by) values
    (current_setting('t.home')::uuid, 'Casa A30', current_setting('t.a')::uuid);
  update public.profiles set current_home_id = current_setting('t.home')::uuid
    where id = current_setting('t.a')::uuid;
end $$;

select is(
  (select count(*)::int from information_schema.role_table_grants
   where table_schema = 'public' and grantee in ('anon', 'authenticated')
     and privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER')), 0,
  'nenhuma tabela dá TRUNCATE, REFERENCES ou TRIGGER a anon/authenticated'
);
select is(
  (select count(*)::int from information_schema.role_table_grants
   where table_schema = 'public' and grantee = 'anon'), 0,
  'anon não tem privilégio em nenhuma tabela de public'
);
create table public.t30_nova (id int);
select ok(
  not has_table_privilege('authenticated', 'public.t30_nova', 'TRUNCATE'),
  'tabela criada depois não nasce com TRUNCATE para authenticated'
);
select ok(
  not has_table_privilege('anon', 'public.t30_nova', 'SELECT'),
  'tabela criada depois não nasce legível por anon'
);

select tests.authenticate_as(current_setting('t.a')::uuid);

select is(
  public.add_shopping_item(current_setting('t.home')::uuid, 'Leite', null, 1, 'un', null, null, null, 'normal')->>'result',
  'inserted', 'quantidade positiva continua entrando'
);
select throws_ok(
  format($$select public.add_shopping_item(%L, 'Leite', null, -0.5, 'un', null, null, null, 'normal')$$, current_setting('t.home')),
  '22023', 'invalid_quantity', 'quantidade negativa não subtrai do item existente'
);
select is(
  (select quantity from public.shopping_items where home_id = current_setting('t.home')::uuid and name = 'Leite'),
  1.00::numeric, 'o item segue com a quantidade original'
);
select throws_ok(
  format($$select public.add_shopping_item(%L, 'Leite', null, 'NaN', 'un', null, null, null, 'normal')$$, current_setting('t.home')),
  '22023', 'invalid_quantity', 'NaN é recusado na RPC'
);
select throws_ok(
  format($$select public.add_shopping_item(%L, 'Pão', null, null, 'un', null, null, null, 'normal')$$, current_setting('t.home')),
  '22023', 'invalid_quantity', 'quantidade nula é recusada na RPC'
);
select throws_ok(
  format($$insert into public.shopping_items (home_id, name, quantity, unit) values (%L, 'Arroz', 'NaN', 'un')$$, current_setting('t.home')),
  '23514', null, 'NaN é recusado no INSERT direto'
);
select throws_ok(
  $$update public.shopping_items set quantity = 'NaN' where name = 'Leite'$$,
  '23514', null, 'NaN é recusado no UPDATE direto'
);
select throws_ok(
  format($$select public.create_shopping_list(%L, 'Lista', null, null, '[{"name":"Feijão","quantity":"NaN"}]')$$, current_setting('t.home')),
  '23514', null, 'NaN é recusado em item de lista'
);

select tests.clear_authentication(); reset role;
select * from finish();
rollback;
