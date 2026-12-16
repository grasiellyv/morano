-- pgTAP: reminders — pessoais, disparo idempotente, tarefa já feita não avisa, repetição avança.
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

do $$
begin
  perform set_config('t.a', tests.create_user('a21@morano.test')::text, true);
  perform set_config('t.c', tests.create_user('c21@morano.test')::text, true);
  perform set_config('t.home', gen_random_uuid()::text, true);
  insert into public.homes (id, name, created_by) values
    (current_setting('t.home')::uuid, 'Casa A21', current_setting('t.a')::uuid);
  insert into public.home_members (home_id, user_id, role)
    values (current_setting('t.home')::uuid, current_setting('t.c')::uuid, 'member');
  update public.profiles set current_home_id = current_setting('t.home')::uuid
    where id in (current_setting('t.a')::uuid, current_setting('t.c')::uuid);
end $$;

select tests.authenticate_as(current_setting('t.a')::uuid);
select lives_ok(
  format($q$insert into public.reminders (home_id, title, kind, due_at) values
    (%1$L, 'Vencido', 'livre', now() - interval '1 minute'),
    (%1$L, 'Com antecedência', 'compromisso', now() + interval '20 minutes'),
    (%1$L, 'Futuro', 'livre', now() + interval '2 days')$q$, current_setting('t.home')),
  'cria os próprios lembretes'
);
update public.reminders set lead_minutes = 30 where title = 'Com antecedência';

select tests.clear_authentication(); reset role;
select tests.authenticate_as(current_setting('t.c')::uuid);
select is((select count(*)::int from public.reminders), 0, 'outra moradora não vê meus lembretes');
select is(public.dispatch_my_due_reminders(), 0, 'e o disparo dela não mexe nos meus');
select throws_ok('select public.dispatch_due_reminders()', '42501', null, 'o disparo geral é só do cron');

select tests.clear_authentication(); reset role;
select tests.authenticate_as(current_setting('t.a')::uuid);
select is(public.dispatch_my_due_reminders(), 2, 'dispara o vencido e o que entrou na antecedência, não o futuro');
select is(public.dispatch_my_due_reminders(), 0, 'rodar de novo não duplica');
select results_eq(
  $q$select title from public.notifications where type = 'reminder_due' order by title$q$,
  $q$values ('Com antecedência'), ('Vencido')$q$,
  'as notificações chegam para quem criou'
);

select tests.clear_authentication(); reset role;
select tests.authenticate_as(current_setting('t.c')::uuid);
select is((select count(*)::int from public.notifications where type = 'reminder_due'), 0, 'e não aparecem para a outra moradora');

select throws_ok(
  format($q$insert into public.notifications (home_id, actor_id, type, entity_id, target_user_id, title)
    values (%L, null, 'reminder_due', gen_random_uuid(), %L, 'Sua conta será bloqueada')$q$,
    current_setting('t.home'), current_setting('t.a')),
  '42501', null, 'morador não consegue forjar um aviso de lembrete para outra pessoa'
);

-- Tarefa vinculada já concluída no dia do lembrete.
select tests.clear_authentication(); reset role;
do $$
declare v_task uuid := gen_random_uuid();
begin
  insert into public.tasks (id, home_id, title) values (v_task, current_setting('t.home')::uuid, 'Regar');
  insert into public.task_occurrences (home_id, task_id, original_date, scheduled_for, status, completed_at, completed_by)
  values (current_setting('t.home')::uuid, v_task,
          ((now() - interval '1 minute') at time zone (select timezone from public.homes where id = current_setting('t.home')::uuid))::date, ((now() - interval '1 minute') at time zone (select timezone from public.homes where id = current_setting('t.home')::uuid))::date,
          'completed', now(), current_setting('t.a')::uuid);
  insert into public.reminders (home_id, user_id, title, kind, task_id, due_at)
  values (current_setting('t.home')::uuid, current_setting('t.a')::uuid, 'Regar plantas', 'tarefa', v_task, now() - interval '1 minute');
  insert into public.reminders (home_id, user_id, title, kind, due_at, repeat_rule)
  values (current_setting('t.home')::uuid, current_setting('t.a')::uuid, 'Remédio', 'livre', now() - interval '3 days 1 minute', 'diario');
end $$;

select tests.authenticate_as(current_setting('t.a')::uuid);
select is(public.dispatch_my_due_reminders(), 1, 'só o diário avisa; o da tarefa já feita fica calado');
select ok(
  (select notified_at is null and due_at > now() and due_at <= now() + interval '25 hours'
   from public.reminders where title = 'Remédio'),
  'o diário avança para a próxima vez no futuro, com um aviso só pelos dias perdidos'
);
select ok(
  (select notified_at is not null from public.reminders where title = 'Regar plantas'),
  'o lembrete da tarefa feita é encerrado'
);

select * from finish();
rollback;
