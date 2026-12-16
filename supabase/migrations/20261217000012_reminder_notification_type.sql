-- Sozinho numa migration: o valor novo de um enum não pode ser usado na transação que o cria.
alter type public.notification_type add value if not exists 'reminder_due';
