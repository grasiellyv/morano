-- Colabore: sugestões e problemas enviados pelo app. Lidos pelo painel do Supabase.

create table public.feedback_submissions (
  id            uuid        primary key default gen_random_uuid(),
  home_id       uuid        references public.homes(id) on delete set null,
  user_id       uuid        not null default auth.uid() references public.profiles(id) on delete cascade,
  message       text        not null check (char_length(btrim(message)) between 1 and 2000),
  ticket_number bigint      generated always as identity,
  status        text        not null default 'novo' check (status in ('novo', 'em_analise', 'resolvido')),
  created_at    timestamptz not null default now()
);

create index feedback_submissions_user_id_idx on public.feedback_submissions (user_id);
create index feedback_submissions_home_id_idx on public.feedback_submissions (home_id);

alter table public.feedback_submissions enable row level security;

revoke all on public.feedback_submissions from anon, authenticated;
grant select on public.feedback_submissions to authenticated;
grant insert (home_id, message) on public.feedback_submissions to authenticated;

create policy feedback_submissions_select on public.feedback_submissions
  for select to authenticated using (user_id = (select auth.uid()));
create policy feedback_submissions_insert on public.feedback_submissions
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (home_id is null or public.is_home_member(home_id)));
