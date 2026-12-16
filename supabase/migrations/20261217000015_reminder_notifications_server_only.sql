-- Aviso de lembrete só nasce em dispatch_due_reminders (security definer). Sem isto, a policy de
-- insert de notifications deixaria um morador escrever um "lembrete" falso na tela de outro.
create policy notifications_reminder_due_server_only on public.notifications
  as restrictive
  for insert to authenticated
  with check (type <> 'reminder_due');
