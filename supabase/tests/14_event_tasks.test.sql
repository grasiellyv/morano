-- pgTAP: event_tasks — cascade ao excluir o evento, isolamento entre casas e evento de outra casa.
-- A = dono da casa A · B = dono da casa B.
begin;
create extension if not exists pgtap with schema extensions;

select plan(8);

do $$
begin
  perform set_config('t.a', tests.create_user('a14@morano.test')::text, true);
  perform set_config('t.b', tests.create_user('b14@morano.test')::text, true);
  perform set_config('t.home_a', gen_random_uuid()::text, true);
  perform set_config('t.home_b', gen_random_uuid()::text, true);
  perform set_config('t.ev_a', gen_random_uuid()::text, true);
  perform set_config('t.ev_b', gen_random_uuid()::text, true);

  insert into public.homes (id, name, created_by) values
    (current_setting('t.home_a')::uuid, 'Casa A14', current_setting('t.a')::uuid),
    (current_setting('t.home_b')::uuid, 'Casa B14', current_setting('t.b')::uuid);
  insert into public.events (id, home_id, title, start_date, created_by) values
    (current_setting('t.ev_a')::uuid, current_setting('t.home_a')::uuid, 'Festa A', '2026-12-20', current_setting('t.a')::uuid),
    (current_setting('t.ev_b')::uuid, current_setting('t.home_b')::uuid, 'Festa B', '2026-12-21', current_setting('t.b')::uuid);
end $$;

-- A cria duas tarefas no evento da própria casa -------------------------------------------
select tests.authenticate_as(current_setting('t.a')::uuid);

select lives_ok(
  format(
    $q$insert into public.event_tasks (home_id, event_id, title) values (%L, %L, 'Comprar bolo'), (%L, %L, 'Montar mesa')$q$,
    current_setting('t.home_a'), current_setting('t.ev_a'), current_setting('t.home_a'), current_setting('t.ev_a')
  ),
  'membro cria tarefas no evento da própria casa'
);
select is(
  (select status from public.event_tasks where title = 'Comprar bolo'),
  'pendente',
  'tarefa nasce pendente'
);
select lives_ok(
  $q$update public.event_tasks set status = 'andamento' where title = 'Comprar bolo'$q$,
  'status pode avançar'
);
select throws_ok(
  $q$update public.event_tasks set status = 'cancelado' where title = 'Comprar bolo'$q$,
  '23514',
  null,
  'status fora de pendente/andamento/feito é rejeitado'
);

-- evento de outra casa não aceita tarefa ----------------------------------------------------
select throws_ok(
  format(
    $q$insert into public.event_tasks (home_id, event_id, title) values (%L, %L, 'Intrusa')$q$,
    current_setting('t.home_a'), current_setting('t.ev_b')
  ),
  '42501',
  null,
  'não dá para pendurar tarefa da casa A no evento da casa B'
);

-- B não enxerga as tarefas de A ----------------------------------------------------------------
select tests.clear_authentication(); reset role;
select tests.authenticate_as(current_setting('t.b')::uuid);
select is(
  (select count(*)::int from public.event_tasks),
  0,
  'dono de outra casa não vê tarefas de evento de A'
);

-- excluir o evento leva as tarefas junto (cascade na FK) -------------------------------------
select tests.clear_authentication(); reset role;
select tests.authenticate_as(current_setting('t.a')::uuid);
delete from public.events where id = current_setting('t.ev_a')::uuid;
select tests.clear_authentication(); reset role;
select is(
  (select count(*)::int from public.event_tasks where event_id = current_setting('t.ev_a')::uuid),
  0,
  'excluir o evento exclui as tarefas provisórias'
);
select is(
  (select count(*)::int from public.events where id = current_setting('t.ev_a')::uuid),
  0,
  'o evento foi mesmo excluído'
);

select * from finish();
rollback;
