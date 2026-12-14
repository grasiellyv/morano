-- pgTAP: complete_task_occurrences_bulk — já concluída (por outra pessoa) e id inexistente
-- caem em `skipped`, sem reescrever completed_at/completed_by; sem permissão também pula.
-- A = dono · M2 = membro sem permissão de concluir.
begin;
create extension if not exists pgtap with schema extensions;

select plan(7);

do $$
declare
  v_a uuid := tests.create_user('a13@morano.test');
  v_m2 uuid := tests.create_user('m213@morano.test');
  v_home uuid := gen_random_uuid();
  v_task uuid := gen_random_uuid();
begin
  perform set_config('t.a', v_a::text, true);
  perform set_config('t.m2', v_m2::text, true);
  perform set_config('t.home', v_home::text, true);

  insert into public.homes (id, name, created_by, timezone) values (v_home, 'Casa Bulk', v_a, 'America/Sao_Paulo');
  insert into public.home_members (home_id, user_id, role) values (v_home, v_m2, 'member');
  insert into public.home_member_permissions (home_id, user_id, can_complete_tasks)
  values (v_home, v_m2, false)
  on conflict (home_id, user_id) do update set can_complete_tasks = false;

  insert into public.tasks (id, home_id, title, created_by) values (v_task, v_home, 'Lavar louça', v_a);

  perform set_config('t.o_pend', gen_random_uuid()::text, true);
  perform set_config('t.o_done', gen_random_uuid()::text, true);
  perform set_config('t.o_missing', gen_random_uuid()::text, true);
  perform set_config('t.o_pend_m2', gen_random_uuid()::text, true);

  insert into public.task_occurrences (id, task_id, home_id, original_date, scheduled_for, status, completed_at, completed_by) values
    (current_setting('t.o_pend')::uuid,    v_task, v_home, '2026-12-10', '2026-12-10', 'pending', null, null),
    (current_setting('t.o_done')::uuid,    v_task, v_home, '2026-12-11', '2026-12-11', 'completed', now() - interval '1 hour', v_m2),
    (current_setting('t.o_pend_m2')::uuid, v_task, v_home, '2026-12-12', '2026-12-12', 'pending', null, null);
end $$;

-- ===== A conclui em lote: pendente (completa) + já concluída por M2 (pula) + id inexistente (pula) ==
select tests.authenticate_as(current_setting('t.a')::uuid);

do $$
declare
  v_result jsonb;
begin
  v_result := public.complete_task_occurrences_bulk(array[
    current_setting('t.o_pend')::uuid,
    current_setting('t.o_done')::uuid,
    current_setting('t.o_missing')::uuid
  ]);
  perform set_config('t.bulk_result', v_result::text, true);
end $$;

select is(
  jsonb_array_length((current_setting('t.bulk_result')::jsonb)->'completed'),
  1,
  'só a pendente entra em completed'
);
select ok(
  (current_setting('t.bulk_result')::jsonb)->'completed' @> to_jsonb(array[current_setting('t.o_pend')::uuid]),
  'completed inclui a que era pendente'
);
select is(
  jsonb_array_length((current_setting('t.bulk_result')::jsonb)->'skipped'),
  2,
  'já concluída (por outra pessoa) e id inexistente pulam'
);
select ok(
  (current_setting('t.bulk_result')::jsonb)->'skipped' @> to_jsonb(array[current_setting('t.o_done')::uuid]),
  'já concluída pula em vez de reescrever'
);

select tests.clear_authentication(); reset role;

select is(
  (select completed_by from public.task_occurrences where id = current_setting('t.o_done')::uuid),
  current_setting('t.m2')::uuid,
  'quem concluiu de verdade não é trocado por quem rodou o lote'
);
select is(
  (select status::text from public.task_occurrences where id = current_setting('t.o_pend')::uuid),
  'completed',
  'a que era pendente foi mesmo concluída'
);

-- ===== M2 (sem permissão de concluir) também pula no lote, mesma regra de sempre =============
select tests.authenticate_as(current_setting('t.m2')::uuid);
select is(
  (select public.complete_task_occurrences_bulk(array[current_setting('t.o_pend_m2')::uuid])->'skipped'->>0),
  current_setting('t.o_pend_m2'),
  'sem permissão de concluir também pula no lote'
);

select tests.clear_authentication(); reset role;
select * from finish();
rollback;
