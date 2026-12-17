-- pgTAP: pendências da auditoria de 2026-12-16.
--   * permissões de morador valem no banco, não só nas server actions (SEC-AUTH-03)
--   * notificação não aceita texto livre vindo do cliente (SEC-OPS-05b)
-- A = dona · B = morador com as 5 permissões desligadas · C = morador com o padrão (tudo ligado)
-- P = morador que só pode concluir tarefas e marcar compras
begin;
create extension if not exists pgtap with schema extensions;

select plan(40);

do $$
declare
  h uuid := gen_random_uuid();
  t uuid := gen_random_uuid();
begin
  perform set_config('t.a', tests.create_user('a24@morano.test')::text, true);
  perform set_config('t.b', tests.create_user('b24@morano.test')::text, true);
  perform set_config('t.c', tests.create_user('c24@morano.test')::text, true);
  perform set_config('t.p', tests.create_user('p24@morano.test')::text, true);
  perform set_config('t.home', h::text, true);
  perform set_config('t.task', t::text, true);
  perform set_config('t.occ', gen_random_uuid()::text, true);
  perform set_config('t.old', gen_random_uuid()::text, true);
  perform set_config('t.item', gen_random_uuid()::text, true);
  perform set_config('t.bought', gen_random_uuid()::text, true);
  perform set_config('t.event', gen_random_uuid()::text, true);
  perform set_config('t.rot', gen_random_uuid()::text, true);

  insert into public.homes (id, name, created_by) values (h, 'Casa 24', current_setting('t.a')::uuid);
  insert into public.home_members (home_id, user_id, role) values
    (h, current_setting('t.b')::uuid, 'member'),
    (h, current_setting('t.c')::uuid, 'member'),
    (h, current_setting('t.p')::uuid, 'member');
  update public.profiles set current_home_id = h
    where id in (current_setting('t.a')::uuid, current_setting('t.b')::uuid,
                 current_setting('t.c')::uuid, current_setting('t.p')::uuid);
  insert into public.home_member_permissions
    (home_id, user_id, can_manage_tasks, can_complete_tasks, can_manage_shopping, can_purchase_shopping, can_manage_events)
  values
    (h, current_setting('t.b')::uuid, false, false, false, false, false),
    (h, current_setting('t.p')::uuid, false, true, false, true, false)
  on conflict (home_id, user_id) do update set
    can_manage_tasks = excluded.can_manage_tasks, can_complete_tasks = excluded.can_complete_tasks,
    can_manage_shopping = excluded.can_manage_shopping, can_purchase_shopping = excluded.can_purchase_shopping,
    can_manage_events = excluded.can_manage_events;

  insert into public.tasks (id, home_id, title, created_by) values (t, h, 'Lavar louça', current_setting('t.a')::uuid);
  insert into public.routines (task_id, home_id, frequency_type, start_date) values (t, h, 'daily', current_date);
  insert into public.task_occurrences (id, task_id, home_id, original_date, scheduled_for) values
    (current_setting('t.occ')::uuid, t, h, current_date, current_date),
    (current_setting('t.old')::uuid, t, h, current_date - 5, current_date - 5);
  insert into public.shopping_items (id, home_id, name, quantity, unit) values
    (current_setting('t.item')::uuid, h, 'Leite', 1, 'un');
  insert into public.shopping_items (id, home_id, name, quantity, unit, is_purchased) values
    (current_setting('t.bought')::uuid, h, 'Pão', 1, 'un', true);
  insert into public.events (id, home_id, title, start_date, created_by) values
    (current_setting('t.event')::uuid, h, 'Festa', current_date, current_setting('t.a')::uuid);
  insert into public.task_rotations (id, home_id, name, rotation_day) values
    (current_setting('t.rot')::uuid, h, 'Rodízio', 1);
end $$;

-- ---------------------------------------------------------------- B: nenhuma permissão
select tests.authenticate_as(current_setting('t.b')::uuid);

select throws_ok(
  format($q$insert into public.tasks (home_id, title) values (%L, 'invasora')$q$, current_setting('t.home')),
  '42501', null, 'sem permissão: não cria tarefa');
update public.tasks set title = 'alterada' where id = current_setting('t.task')::uuid;
select is((select title from public.tasks where id = current_setting('t.task')::uuid), 'Lavar louça',
  'sem permissão: não edita tarefa');
delete from public.tasks where id = current_setting('t.task')::uuid;
select is((select count(*)::int from public.tasks where id = current_setting('t.task')::uuid), 1,
  'sem permissão: não apaga tarefa');
select throws_ok(
  format($q$update public.routines set end_date = current_date + 1 where task_id = %L$q$, current_setting('t.task')),
  '42501', null, 'sem permissão: não muda a recorrência');
select lives_ok(
  format($q$update public.routines set generated_until = current_date + 56 where task_id = %L$q$, current_setting('t.task')),
  'sem permissão: a manutenção da janela (generated_until) continua');
select lives_ok(
  format($q$insert into public.task_occurrences (task_id, home_id, original_date, scheduled_for) values (%L, %L, current_date + 1, current_date + 1)$q$,
    current_setting('t.task'), current_setting('t.home')),
  'sem permissão: a geração de ocorrências pendentes continua');
select throws_ok(
  format($q$insert into public.task_occurrences (task_id, home_id, original_date, scheduled_for, status, completed_at) values (%L, %L, current_date + 2, current_date + 2, 'completed', now())$q$,
    current_setting('t.task'), current_setting('t.home')),
  '42501', null, 'sem permissão: não insere ocorrência já concluída');
select throws_ok(
  format($q$update public.task_occurrences set status = 'completed', completed_at = now() where id = %L$q$, current_setting('t.occ')),
  '42501', null, 'sem permissão: não conclui por UPDATE direto');
select throws_ok(
  format($q$update public.task_occurrences set scheduled_for = current_date + 3 where id = %L$q$, current_setting('t.occ')),
  '42501', null, 'sem permissão: não adia por UPDATE direto');
select lives_ok(
  format($q$update public.task_occurrences set status = 'missed' where id = %L$q$, current_setting('t.old')),
  'sem permissão: marcar atrasada como perdida (manutenção) continua');
delete from public.task_occurrences where id = current_setting('t.occ')::uuid;
select is((select count(*)::int from public.task_occurrences where id = current_setting('t.occ')::uuid), 1,
  'sem permissão: não apaga ocorrência');
select throws_ok(
  format($q$insert into public.task_checklist_items (task_id, home_id, title) values (%L, %L, 'x')$q$,
    current_setting('t.task'), current_setting('t.home')),
  '42501', null, 'sem permissão: não cria subtarefa');
update public.task_rotations set name = 'meu' where id = current_setting('t.rot')::uuid;
select is((select name from public.task_rotations where id = current_setting('t.rot')::uuid), 'Rodízio',
  'sem permissão: não edita rodízio');
select lives_ok(
  format($q$update public.task_rotations set current_member_index = 0, last_rotated_at = now() where id = %L$q$, current_setting('t.rot')),
  'sem permissão: o avanço automático do rodízio continua');

select throws_ok(
  format($q$insert into public.shopping_items (home_id, name, quantity, unit) values (%L, 'Café', 1, 'un')$q$, current_setting('t.home')),
  '42501', null, 'sem permissão: não insere item de compras');
select throws_ok(
  format($q$update public.shopping_items set name = 'Cerveja' where id = %L$q$, current_setting('t.item')),
  '42501', null, 'sem permissão: não edita item de compras');
select throws_ok(
  format($q$update public.shopping_items set is_purchased = true where id = %L$q$, current_setting('t.item')),
  '42501', null, 'sem permissão: não marca como comprado');
delete from public.shopping_items where home_id = current_setting('t.home')::uuid;
select is((select count(*)::int from public.shopping_items where home_id = current_setting('t.home')::uuid), 2,
  'sem permissão: não apaga item, nem o comprado');
select throws_ok(
  format($q$insert into public.shopping_categories (home_id, name) values (%L, 'x')$q$, current_setting('t.home')),
  '42501', null, 'sem permissão: não cria categoria');

select throws_ok(
  format($q$insert into public.events (home_id, title, start_date) values (%L, 'x', current_date)$q$, current_setting('t.home')),
  '42501', null, 'sem permissão: não cria evento');
update public.events set title = 'alterado' where id = current_setting('t.event')::uuid;
select is((select title from public.events where id = current_setting('t.event')::uuid), 'Festa',
  'sem permissão: não edita evento');
delete from public.events where id = current_setting('t.event')::uuid;
select is((select count(*)::int from public.events where id = current_setting('t.event')::uuid), 1,
  'sem permissão: não apaga evento');
select throws_ok(
  format($q$insert into public.event_tasks (home_id, event_id, title) values (%L, %L, 'x')$q$,
    current_setting('t.home'), current_setting('t.event')),
  '42501', null, 'sem permissão: não cria tarefa de evento');

-- Notificações: texto do cliente não vale.
select throws_ok(
  format($q$insert into public.notifications (home_id, actor_id, type, entity_id, title) values (%L, null, 'maintenance_registered', gen_random_uuid(), 'Sua conta sera bloqueada')$q$, current_setting('t.home')),
  '42501', null, 'aviso sem autor com tipo qualquer é recusado');
select throws_ok(
  format($q$insert into public.notifications (home_id, actor_id, type, entity_id, title) values (%L, null, 'task_due_today', gen_random_uuid(), 'Acesse site-falso.example')$q$, current_setting('t.home')),
  '42501', null, 'task_due_today sem ocorrência real é recusada');
select throws_ok(
  format($q$insert into public.notifications (home_id, actor_id, type, entity_id, title) values (%L, %L, 'shopping_item_purchased', gen_random_uuid(), 'Acesse site-falso.example')$q$, current_setting('t.home'), current_setting('t.b')),
  '42501', null, 'aviso com autor e texto livre é recusado');
select lives_ok(
  format($q$insert into public.notifications (home_id, actor_id, type, entity_id, title, occurs_on) values (%L, null, 'task_due_today', %L, 'Acesse site-falso.example', current_date)$q$, current_setting('t.home'), current_setting('t.occ')),
  'task_due_today de ocorrência real entra');
select is(
  (select title from public.notifications where type = 'task_due_today' and entity_id = current_setting('t.occ')::uuid),
  'Lavar louça está programada para hoje',
  'o título de task_due_today é escrito pelo banco');

select tests.clear_authentication(); reset role;

-- ---------------------------------------------------------------- P: concluir + comprar
select tests.authenticate_as(current_setting('t.p')::uuid);
select lives_ok(
  format($q$select public.postpone_task_occurrence(%L, current_date + 0)$q$, current_setting('t.occ')),
  'quem pode concluir chega à função de adiar');
select lives_ok(
  format($q$update public.task_occurrences set status = 'completed', completed_at = now(), completed_by = %L where id = %L$q$, current_setting('t.p'), current_setting('t.occ')),
  'quem pode concluir, conclui');
select lives_ok(
  format($q$update public.shopping_items set is_purchased = true where id = %L$q$, current_setting('t.item')),
  'quem pode comprar, marca como comprado');
select throws_ok(
  format($q$update public.shopping_items set quantity = 99 where id = %L$q$, current_setting('t.item')),
  '42501', null, 'quem só compra não muda a quantidade');
select lives_ok(
  format($q$insert into public.shopping_sessions (home_id, finished_by, items_count, items) values (%L, %L, 1, '[]')$q$, current_setting('t.home'), current_setting('t.p')),
  'quem pode comprar registra a compra finalizada');
delete from public.shopping_items where id = current_setting('t.bought')::uuid;
select is((select count(*)::int from public.shopping_items where id = current_setting('t.bought')::uuid), 0,
  'quem pode comprar limpa item já comprado ao finalizar');
select tests.clear_authentication(); reset role;

-- ---------------------------------------------------------------- achados da re-auditoria
do $$
declare
  h uuid := current_setting('t.home')::uuid;
  r1 uuid := gen_random_uuid();
  r2 uuid := gen_random_uuid();
begin
  perform set_config('t.s', tests.create_user('s24@morano.test')::text, true);
  perform set_config('t.task2', gen_random_uuid()::text, true);
  perform set_config('t.occ2', gen_random_uuid()::text, true);
  perform set_config('t.today', gen_random_uuid()::text, true);
  perform set_config('t.r1', r1::text, true);
  insert into public.home_members (home_id, user_id, role) values (h, current_setting('t.s')::uuid, 'member');
  update public.profiles set current_home_id = h where id = current_setting('t.s')::uuid;
  insert into public.rooms (id, home_id, name) values (r1, h, 'Cozinha'), (r2, h, 'Quarto');
  insert into public.home_member_task_scopes (home_id, user_id, room_id) values (h, current_setting('t.s')::uuid, r1);
  insert into public.tasks (id, home_id, room_id, title) values (current_setting('t.task2')::uuid, h, r2, 'Arrumar cama');
  insert into public.task_occurrences (id, task_id, home_id, original_date, scheduled_for) values
    (current_setting('t.occ2')::uuid, current_setting('t.task2')::uuid, h, current_date + 10, current_date + 10),
    (current_setting('t.today')::uuid, current_setting('t.task2')::uuid, h,
      (now() at time zone 'America/Sao_Paulo')::date, (now() at time zone 'America/Sao_Paulo')::date);
end $$;

select tests.authenticate_as(current_setting('t.b')::uuid);
select throws_ok(
  format($q$update public.task_occurrences set status = 'missed' where id = %L$q$, current_setting('t.today')),
  '42501', null, 'sem permissão: não marca a tarefa de hoje como perdida');
select tests.clear_authentication(); reset role;

select tests.authenticate_as(current_setting('t.s')::uuid);
select throws_ok(
  format($q$update public.task_occurrences set status = 'completed', completed_at = now() where id = %L$q$, current_setting('t.occ2')),
  '42501', null, 'escopo de cômodo: não conclui tarefa de outro cômodo por UPDATE direto');
select throws_ok(
  format($q$update public.tasks set title = 'alterada' where id = %L$q$, current_setting('t.task2')),
  '42501', null, 'escopo de cômodo: não edita tarefa de outro cômodo');
select lives_ok(
  format($q$insert into public.tasks (home_id, room_id, title) values (%L, %L, 'Lavar pia')$q$, current_setting('t.home'), current_setting('t.r1')),
  'escopo de cômodo: cria tarefa no próprio cômodo');
select tests.clear_authentication(); reset role;

-- ---------------------------------------------------------------- C: padrão, tudo ligado
select tests.authenticate_as(current_setting('t.c')::uuid);
select lives_ok(
  format($q$insert into public.tasks (home_id, title) values (%L, 'Regar plantas')$q$, current_setting('t.home')),
  'morador com o padrão continua criando tarefa');
select lives_ok(
  format($q$insert into public.notifications (home_id, actor_id, type, entity_id, title, meta) values (%L, %L, 'shopping_item_added', gen_random_uuid(), 'adicionou 3 itens à lista', 'a, b, c')$q$, current_setting('t.home'), current_setting('t.c')),
  'aviso consolidado de compras continua entrando');
select tests.clear_authentication(); reset role;

select * from finish();
rollback;
