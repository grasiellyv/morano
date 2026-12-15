-- Tarefas provisórias de evento: a lista de afazeres de um evento ("comprar bolo", "montar mesa").
-- Não têm vida fora do evento: ao excluir o evento elas vão junto (cascade na FK, não em código).
-- Diferente do vínculo com compras, que só desvincula — aqui não há nada a preservar.

create table public.event_tasks (
  id          uuid        primary key default gen_random_uuid(),
  home_id     uuid        not null references public.homes(id) on delete cascade,
  event_id    uuid        not null references public.events(id) on delete cascade,
  title       text        not null check (char_length(btrim(title)) between 1 and 200),
  status      text        not null default 'pendente' check (status in ('pendente', 'andamento', 'feito')),
  created_by  uuid        references public.profiles(id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

create index event_tasks_event_id_idx on public.event_tasks (event_id, created_at);
create index event_tasks_home_id_idx on public.event_tasks (home_id);

alter table public.event_tasks enable row level security;

revoke all on public.event_tasks from anon, authenticated;
grant select, delete on public.event_tasks to authenticated;
grant insert (home_id, event_id, title) on public.event_tasks to authenticated;
grant update (title, status) on public.event_tasks to authenticated;

-- Mesma regra de `events`: quem está na casa atual. O INSERT ainda exige que o evento seja
-- da mesma casa, para não pendurar tarefa da casa A num evento da casa B.
create policy event_tasks_select on public.event_tasks
  for select to authenticated
  using (home_id = (select current_home_id from public.profiles where id = (select auth.uid())));

create policy event_tasks_insert on public.event_tasks
  for insert to authenticated
  with check (
    home_id = (select current_home_id from public.profiles where id = (select auth.uid()))
    and exists (
      select 1 from public.events e
      where e.id = event_tasks.event_id and e.home_id = event_tasks.home_id
    )
  );

create policy event_tasks_update on public.event_tasks
  for update to authenticated
  using (home_id = (select current_home_id from public.profiles where id = (select auth.uid())))
  with check (home_id = (select current_home_id from public.profiles where id = (select auth.uid())));

create policy event_tasks_delete on public.event_tasks
  for delete to authenticated
  using (home_id = (select current_home_id from public.profiles where id = (select auth.uid())));
