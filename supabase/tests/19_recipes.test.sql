-- pgTAP: recipes — "só meu" x "da casa", isolamento entre casas, save_recipe e exclusão de conta.
-- A = dona da casa A · C = moradora da casa A · B = dona da casa B.
begin;
create extension if not exists pgtap with schema extensions;

select plan(13);

do $$
begin
  perform set_config('t.a', tests.create_user('a19@morano.test')::text, true);
  perform set_config('t.b', tests.create_user('b19@morano.test')::text, true);
  perform set_config('t.c', tests.create_user('c19@morano.test')::text, true);
  perform set_config('t.home_a', gen_random_uuid()::text, true);
  perform set_config('t.home_b', gen_random_uuid()::text, true);
  insert into public.homes (id, name, created_by) values
    (current_setting('t.home_a')::uuid, 'Casa A19', current_setting('t.a')::uuid),
    (current_setting('t.home_b')::uuid, 'Casa B19', current_setting('t.b')::uuid);
  insert into public.home_members (home_id, user_id, role)
    values (current_setting('t.home_a')::uuid, current_setting('t.c')::uuid, 'member');
  update public.profiles set current_home_id = current_setting('t.home_a')::uuid
    where id in (current_setting('t.a')::uuid, current_setting('t.c')::uuid);
  update public.profiles set current_home_id = current_setting('t.home_b')::uuid
    where id = current_setting('t.b')::uuid;
end $$;

select tests.authenticate_as(current_setting('t.a')::uuid);

select lives_ok(
  $q$select public.save_recipe(null, false, 'Bolo da casa', '[{"name":"Farinha","quantity":2,"unit":"kg"}]', '["Misture","Asse"]')$q$,
  'cria receita da casa'
);
select lives_ok(
  $q$select public.save_recipe(null, true, 'Chá secreto', '[{"name":"Camomila"}]', '["Ferva"]')$q$,
  'cria receita só minha'
);
select results_eq(
  $q$select s.text from public.recipe_steps s join public.recipes r on r.id = s.recipe_id where r.title = 'Bolo da casa' order by s.position$q$,
  $q$values ('Misture'), ('Asse')$q$,
  'passos ficam na ordem enviada'
);
select lives_ok(
  $q$select public.save_recipe((select id from public.recipes where title = 'Bolo da casa'), false, 'Bolo da casa', '[{"name":"Ovo","quantity":3,"unit":"un"}]', '["Bata"]')$q$,
  'edita a receita'
);
select results_eq(
  $q$select i.name from public.recipe_ingredients i join public.recipes r on r.id = i.recipe_id where r.title = 'Bolo da casa'$q$,
  $q$values ('Ovo')$q$,
  'editar substitui os ingredientes'
);

select tests.clear_authentication(); reset role;
select tests.authenticate_as(current_setting('t.c')::uuid);

select is(
  (select count(*)::int from public.recipes where title = 'Chá secreto'), 0,
  'receita só minha não aparece para outra moradora da mesma casa'
);
select is(
  (select count(*)::int from public.recipe_ingredients where name = 'Camomila'), 0,
  'nem os ingredientes dela'
);
select is(
  (select count(*)::int from public.recipes where title = 'Bolo da casa'), 1,
  'receita da casa aparece para todos os membros'
);

select tests.clear_authentication(); reset role;
select tests.authenticate_as(current_setting('t.b')::uuid);

select is(
  (select count(*)::int from public.recipes where title = 'Bolo da casa'), 0,
  'receita da casa não vaza para outra casa'
);
select throws_ok(
  format($q$insert into public.recipes (home_id, title) values (%L, 'Invasora')$q$, current_setting('t.home_a')),
  '42501', null,
  'não dá para criar receita dentro da casa dos outros'
);

select tests.clear_authentication(); reset role;
select tests.authenticate_as(current_setting('t.a')::uuid);
select is(
  (select count(*)::int from public.recipes where title = 'Chá secreto'), 1,
  'quem criou a receita só minha sempre a vê'
);

select tests.clear_authentication(); reset role;
delete from public.home_members where user_id = current_setting('t.a')::uuid;
delete from public.homes where id = current_setting('t.home_b')::uuid;
update public.homes set created_by = current_setting('t.c')::uuid where id = current_setting('t.home_a')::uuid;
delete from auth.users where id = current_setting('t.a')::uuid;

select is(
  (select count(*)::int from public.recipes where title = 'Chá secreto'), 0,
  'excluir a conta apaga as receitas só minhas'
);
select is(
  (select count(*)::int from public.recipes where title = 'Bolo da casa' and author_id is null), 1,
  'excluir a conta mantém a receita da casa, sem vínculo com a pessoa'
);

select * from finish();
rollback;
