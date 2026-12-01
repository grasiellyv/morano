-- Limite de uso do assistente de comando rápido (chamadas ao LLM custam dinheiro).
-- Janela deslizante por usuário, decidida no banco: a Vercel é serverless e memória
-- de processo não é compartilhada entre instâncias. Sem políticas RLS: a tabela só é
-- acessada pela função SECURITY DEFINER abaixo.

create table public.assistant_hits (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index assistant_hits_user_created_idx
  on public.assistant_hits (user_id, created_at desc);

alter table public.assistant_hits enable row level security;

-- Registra uma chamada e devolve true; devolve false (sem registrar) se o usuário já
-- atingiu p_limit chamadas na janela de p_window_seconds.
create function public.assistant_rate_limit_hit(
  p_limit integer default 6,
  p_window_seconds integer default 60
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_count integer;
begin
  if v_uid is null then
    return false;
  end if;

  -- Higiene: o histórico só importa dentro da janela.
  delete from public.assistant_hits
  where user_id = v_uid and created_at < now() - interval '1 hour';

  select count(*) into v_count
  from public.assistant_hits
  where user_id = v_uid
    and created_at > now() - make_interval(secs => p_window_seconds);

  if v_count >= p_limit then
    return false;
  end if;

  insert into public.assistant_hits (user_id) values (v_uid);
  return true;
end;
$$;

revoke all on function public.assistant_rate_limit_hit(integer, integer) from public, anon;
grant execute on function public.assistant_rate_limit_hit(integer, integer) to authenticated;
