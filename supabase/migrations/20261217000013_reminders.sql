-- Lembretes pessoais. O aviso é uma notificação em-app endereçada a quem criou.

create table public.reminders (
  id            uuid        primary key default gen_random_uuid(),
  home_id       uuid        not null references public.homes(id) on delete cascade,
  user_id       uuid        not null default auth.uid() references public.profiles(id) on delete cascade,
  title         text        not null check (char_length(btrim(title)) between 1 and 200),
  kind          text        not null check (kind in ('tarefa', 'compromisso', 'livre')),
  task_id       uuid        references public.tasks(id) on delete set null,
  due_at        timestamptz not null,
  lead_minutes  int         not null default 0 check (lead_minutes between 0 and 43200),
  repeat_rule   text        not null default 'nenhuma'
                check (repeat_rule in ('nenhuma', 'diario', 'semanal', 'mensal')),
  notified_at   timestamptz,
  created_at    timestamptz not null default now()
);

create index reminders_due_idx on public.reminders (due_at) where notified_at is null;
create index reminders_user_home_idx on public.reminders (user_id, home_id);
create index reminders_home_id_idx on public.reminders (home_id);
create index reminders_task_id_idx on public.reminders (task_id);

alter table public.reminders enable row level security;

revoke all on public.reminders from anon, authenticated;
grant select, delete on public.reminders to authenticated;
grant insert (home_id, title, kind, task_id, due_at, lead_minutes, repeat_rule) on public.reminders to authenticated;
grant update (title, kind, task_id, due_at, lead_minutes, repeat_rule, notified_at) on public.reminders to authenticated;

create policy reminders_select on public.reminders
  for select to authenticated using (user_id = (select auth.uid()));
create policy reminders_insert on public.reminders
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_home_member(home_id)
    and (task_id is null or exists (
      select 1 from public.tasks t where t.id = reminders.task_id and t.home_id = reminders.home_id))
  );
create policy reminders_update on public.reminders
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (task_id is null or exists (
      select 1 from public.tasks t where t.id = reminders.task_id and t.home_id = reminders.home_id))
  );
create policy reminders_delete on public.reminders
  for delete to authenticated using (user_id = (select auth.uid()));

-- Trava, avisa e marca na mesma transação: duas execuções simultâneas não duplicam (skip locked).
create function public.dispatch_due_reminders(p_user uuid default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r        record;
  v_skip   boolean;
  v_step   interval;
  v_next   timestamptz;
  v_lead   interval;
  k        int;
  v_count  int := 0;
begin
  for r in
    select rm.*, h.timezone as tz
    from public.reminders rm
    join public.homes h on h.id = rm.home_id
    where rm.notified_at is null
      and rm.due_at - make_interval(mins => rm.lead_minutes) <= now()
      and (p_user is null or rm.user_id = p_user)
      and exists (
        select 1 from public.home_members m where m.home_id = rm.home_id and m.user_id = rm.user_id)
    for update of rm skip locked
  loop
    v_skip := r.kind = 'tarefa' and (
      r.task_id is null
      or not exists (select 1 from public.tasks t where t.id = r.task_id and t.status = 'active')
      or exists (
        select 1 from public.task_occurrences o
        where o.task_id = r.task_id
          and o.status = 'completed'
          and o.scheduled_for = (r.due_at at time zone r.tz)::date)
    );

    if not v_skip then
      insert into public.notifications (home_id, actor_id, type, entity_id, target_user_id, title, meta)
      values (r.home_id, null, 'reminder_due', r.id, r.user_id, r.title,
              to_char(r.due_at at time zone r.tz, 'DD/MM "às" HH24:MI'));
      v_count := v_count + 1;
    end if;

    if r.repeat_rule = 'nenhuma' then
      update public.reminders set notified_at = now() where id = r.id;
    else
      v_step := case r.repeat_rule
        when 'diario' then interval '1 day'
        when 'semanal' then interval '7 days'
        else interval '1 month' end;
      -- Antecedência maior que o período faria o aviso repetir a cada execução.
      v_lead := least(make_interval(mins => r.lead_minutes), v_step - interval '1 minute');
      k := 0;
      loop
        k := k + 1;
        -- Soma no relógio da casa: "todo dia às 8h" continua às 8h.
        v_next := ((r.due_at at time zone r.tz) + v_step * k) at time zone r.tz;
        exit when v_next - v_lead > now();
      end loop;
      update public.reminders
      set due_at = v_next, lead_minutes = (extract(epoch from v_lead) / 60)::int
      where id = r.id;
    end if;
  end loop;

  return v_count;
end;
$$;

revoke all on function public.dispatch_due_reminders(uuid) from public, anon, authenticated;
grant execute on function public.dispatch_due_reminders(uuid) to service_role;

-- O que o app chama ao abrir: só os lembretes de quem está logado.
create function public.dispatch_my_due_reminders()
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception using errcode = '42501', message = 'not_authenticated';
  end if;
  return public.dispatch_due_reminders(auth.uid());
end;
$$;

revoke all on function public.dispatch_my_due_reminders() from public, anon;
grant execute on function public.dispatch_my_due_reminders() to authenticated;
