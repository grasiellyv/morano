-- SEC-AUTH-08: freio por conta no login feito pelo app. A tabela guarda só o hash do e-mail e
-- só o servidor (service role) chama as funções.
create table public.login_attempts (
  email_hash text primary key check (char_length(email_hash) = 64),
  attempts integer not null,
  window_start timestamptz not null
);

alter table public.login_attempts enable row level security;
revoke all on public.login_attempts from anon, authenticated;

-- Conta a tentativa ANTES de conferir a senha (requisições simultâneas se serializam na linha)
-- e devolve false quando a conta passou de 8 tentativas em 15 minutos.
create function public.login_attempt_begin(p_email_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempts integer;
begin
  delete from public.login_attempts where window_start < now() - interval '1 day';

  insert into public.login_attempts as a (email_hash, attempts, window_start)
  values (p_email_hash, 1, now())
  on conflict (email_hash) do update set
    attempts = case when a.window_start < now() - interval '15 minutes' then 1
                    else least(a.attempts + 1, 1000) end,
    window_start = case when a.window_start < now() - interval '15 minutes' then now()
                        else a.window_start end
  returning a.attempts into v_attempts;

  return v_attempts <= 8;
end;
$$;

create function public.login_attempt_clear(p_email_hash text)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.login_attempts where email_hash = p_email_hash;
$$;

revoke all on function public.login_attempt_begin(text) from public, anon, authenticated;
revoke all on function public.login_attempt_clear(text) from public, anon, authenticated;
grant execute on function public.login_attempt_begin(text) to service_role;
grant execute on function public.login_attempt_clear(text) to service_role;
