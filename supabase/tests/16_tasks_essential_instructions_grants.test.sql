-- pgTAP: o app grava is_essential e instructions ao criar e editar tarefa; authenticated precisa
-- do grant por coluna, senão o INSERT/UPDATE inteiro é recusado.
begin;
create extension if not exists pgtap with schema extensions;

select plan(4);

do $$
begin
  perform set_config('t.a', tests.create_user('a16@morano.test')::text, true);
  perform set_config('t.b', tests.create_user('b16@morano.test')::text, true);
  perform set_config('t.home_a', gen_random_uuid()::text, true);
  insert into public.homes (id, name, created_by)
  values (current_setting('t.home_a')::uuid, 'Casa A16', current_setting('t.a')::uuid);
end $$;

select tests.authenticate_as(current_setting('t.a')::uuid);

select lives_ok(
  format(
    $q$insert into public.tasks (home_id, title, description, instructions, priority, is_essential, source, status)
       values (%L, 'Regar plantas 16', null, 'Pouca água', 'media', true, 'manual', 'active')$q$,
    current_setting('t.home_a')
  ),
  'membro cria tarefa com is_essential e instructions'
);
select lives_ok(
  $q$update public.tasks set title = 'Regar plantas 16b', instructions = 'Muita água', is_essential = false
     where title = 'Regar plantas 16'$q$,
  'membro edita is_essential e instructions'
);

select tests.clear_authentication(); reset role;
select is(
  (select instructions from public.tasks where title = 'Regar plantas 16b'),
  'Muita água',
  'a edição foi gravada'
);

select tests.authenticate_as(current_setting('t.b')::uuid);
update public.tasks set instructions = 'invadida' where title = 'Regar plantas 16b';
select tests.clear_authentication(); reset role;
select is(
  (select instructions from public.tasks where title = 'Regar plantas 16b'),
  'Muita água',
  'quem é de fora da casa continua sem conseguir editar (RLS)'
);

select * from finish();
rollback;
