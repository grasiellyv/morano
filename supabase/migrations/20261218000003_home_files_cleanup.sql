-- Limpeza do Storage de casas apagadas (LGPD, art. 18).
--
-- O banco não apaga arquivo do Storage. Antes, se a limpeza feita pelo app depois da exclusão falhasse,
-- a nota fiscal ficava guardada para sempre e nada tentava de novo. A pendência é gravada na mesma
-- transação que apaga a casa; o app tenta na hora e o cron diário repete o que sobrar.

create table public.home_files_cleanup (
  -- Sem FK de propósito: a casa já não existe.
  home_id         uuid        primary key,
  created_at      timestamptz not null default now(),
  attempts        integer     not null default 0,
  last_attempt_at timestamptz
);

-- Só o servidor (service_role) lê e processa. Sem policies.
alter table public.home_files_cleanup enable row level security;
revoke all on public.home_files_cleanup from anon, authenticated;
grant select, insert, update, delete on public.home_files_cleanup to service_role;

create function public.enqueue_home_files_cleanup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.home_files_cleanup (home_id) values (old.id) on conflict (home_id) do nothing;
  return old;
end;
$$;

revoke all on function public.enqueue_home_files_cleanup() from public, anon, authenticated;

create trigger homes_enqueue_files_cleanup
  after delete on public.homes
  for each row execute function public.enqueue_home_files_cleanup();
