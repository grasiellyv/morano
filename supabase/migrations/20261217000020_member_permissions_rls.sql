-- SEC-AUTH-03: as permissões de morador (home_member_permissions) passam a valer no banco.
-- Até aqui só as server actions as conferiam; com a chave publicável + o próprio JWT, um morador
-- sem permissão escrevia direto na API.
--
-- Policies RESTRICTIVE se somam (AND) às de `is_home_member` que já existem. Onde a regra depende
-- de QUAIS colunas mudam, um trigger security invoker faz a conferência: ele só age quando
-- `current_user` é `authenticated`, então funções security definer, cascatas de FK e service role
-- continuam como estavam.

create function public.has_home_permission(p_home_id uuid, p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_home_member(p_home_id)
    and (
      public.has_home_role(p_home_id, '{owner,admin}')
      or coalesce((
        select case p_permission
          when 'manage_tasks' then p.can_manage_tasks
          when 'complete_tasks' then p.can_complete_tasks
          when 'manage_shopping' then p.can_manage_shopping
          when 'purchase_shopping' then p.can_purchase_shopping
          when 'manage_events' then p.can_manage_events
        end
        from public.home_member_permissions p
        where p.home_id = p_home_id and p.user_id = (select auth.uid())
      ), true)
    );
$$;

revoke all on function public.has_home_permission(uuid, text) from public, anon;
grant execute on function public.has_home_permission(uuid, text) to authenticated;

-- Escopo de cômodos: morador restrito a alguns cômodos só mexe nas tarefas deles
-- (tarefa sem cômodo continua valendo para todos), como as server actions já faziam.
create function public.has_task_room_access(p_home_id uuid, p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_room_id is null
    or public.has_home_role(p_home_id, '{owner,admin}')
    or not exists (
      select 1 from public.home_member_task_scopes s
      where s.home_id = p_home_id and s.user_id = (select auth.uid())
    )
    or exists (
      select 1 from public.home_member_task_scopes s
      where s.home_id = p_home_id and s.user_id = (select auth.uid()) and s.room_id = p_room_id
    );
$$;

revoke all on function public.has_task_room_access(uuid, uuid) from public, anon;
grant execute on function public.has_task_room_access(uuid, uuid) to authenticated;

-- Tarefas -----------------------------------------------------------------------
create policy tasks_insert_permission on public.tasks as restrictive
  for insert to authenticated
  with check (
    public.has_home_permission(home_id, 'manage_tasks')
    and public.has_task_room_access(home_id, room_id)
  );
-- Trigger e não policy: fora do cômodo a escrita deve falhar com 42501, inclusive o destino.
create function public.tasks_check_room_scope()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user = 'authenticated'
     and not (public.has_task_room_access(old.home_id, old.room_id)
              and public.has_task_room_access(new.home_id, new.room_id)) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;
  return new;
end;
$$;

create trigger check_room_scope before update on public.tasks
  for each row execute function public.tasks_check_room_scope();

create policy tasks_update_permission on public.tasks as restrictive
  for update to authenticated
  using (public.has_home_permission(home_id, 'manage_tasks'));
create policy tasks_delete_permission on public.tasks as restrictive
  for delete to authenticated
  using (public.has_home_permission(home_id, 'manage_tasks'));

create policy checklist_items_insert_permission on public.task_checklist_items as restrictive
  for insert to authenticated
  with check (public.has_home_permission(home_id, 'manage_tasks'));
create policy checklist_items_update_permission on public.task_checklist_items as restrictive
  for update to authenticated
  using (public.has_home_permission(home_id, 'manage_tasks'));
create policy checklist_items_delete_permission on public.task_checklist_items as restrictive
  for delete to authenticated
  using (public.has_home_permission(home_id, 'manage_tasks'));

create policy checklist_states_insert_permission on public.occurrence_checklist_states as restrictive
  for insert to authenticated
  with check (public.has_home_permission(home_id, 'complete_tasks'));
create policy checklist_states_update_permission on public.occurrence_checklist_states as restrictive
  for update to authenticated
  using (public.has_home_permission(home_id, 'complete_tasks'));
create policy checklist_states_delete_permission on public.occurrence_checklist_states as restrictive
  for delete to authenticated
  using (public.has_home_permission(home_id, 'complete_tasks'));

-- Recorrência: qualquer morador pode empurrar a janela de geração (roda ao abrir o app).
create policy routines_insert_permission on public.routines as restrictive
  for insert to authenticated
  with check (public.has_home_permission(home_id, 'manage_tasks'));
create policy routines_delete_permission on public.routines as restrictive
  for delete to authenticated
  using (public.has_home_permission(home_id, 'manage_tasks'));

create function public.routines_check_permission()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_housekeeping constant text[] := array['generated_until', 'ungenerated_count', 'updated_at'];
begin
  if current_user = 'authenticated'
     and (to_jsonb(new) - v_housekeeping) is distinct from (to_jsonb(old) - v_housekeeping)
     and not public.has_home_permission(old.home_id, 'manage_tasks') then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;
  return new;
end;
$$;

create trigger check_permission before update on public.routines
  for each row execute function public.routines_check_permission();

-- Rodízios: o avanço automático (índice e data) roda com o cliente de qualquer morador.
create policy task_rotations_insert_permission on public.task_rotations as restrictive
  for insert to authenticated
  with check (public.has_home_permission(home_id, 'manage_tasks'));
create policy task_rotations_delete_permission on public.task_rotations as restrictive
  for delete to authenticated
  using (public.has_home_permission(home_id, 'manage_tasks'));

create function public.task_rotations_check_permission()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_housekeeping constant text[] := array['current_member_index', 'last_rotated_at', 'updated_at'];
begin
  if current_user = 'authenticated'
     and (to_jsonb(new) - v_housekeeping) is distinct from (to_jsonb(old) - v_housekeeping)
     and not public.has_home_permission(old.home_id, 'manage_tasks') then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;
  return new;
end;
$$;

create trigger check_permission before update on public.task_rotations
  for each row execute function public.task_rotations_check_permission();

-- Ocorrências: gerar pendentes é manutenção; apagar é gerenciar; o resto é concluir.
create policy task_occurrences_delete_permission on public.task_occurrences as restrictive
  for delete to authenticated
  using (public.has_home_permission(home_id, 'manage_tasks'));

create function public.task_occurrences_check_permission()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_ignored constant text[] := array['status', 'updated_at'];
begin
  if current_user <> 'authenticated' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status = 'pending'
       and new.completed_at is null and new.completed_by is null
       and new.scheduled_for = new.original_date then
      return new;
    end if;
  elsif old.status = 'pending' and new.status = 'missed'
        and new.scheduled_for < (
          select (now() at time zone h.timezone)::date from public.homes h where h.id = new.home_id
        )
        and (to_jsonb(new) - v_ignored) = (to_jsonb(old) - v_ignored) then
    return new;
  end if;

  if not public.has_home_permission(new.home_id, 'complete_tasks')
     or not public.has_task_room_access(
          new.home_id, (select t.room_id from public.tasks t where t.id = new.task_id)
        ) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;
  return new;
end;
$$;

create trigger check_permission before insert or update on public.task_occurrences
  for each row execute function public.task_occurrences_check_permission();

-- Compras -----------------------------------------------------------------------
create policy shopping_items_insert_permission on public.shopping_items as restrictive
  for insert to authenticated
  with check (public.has_home_permission(home_id, 'manage_shopping'));
-- "Finalizar compra" apaga os itens já comprados com a permissão de comprar.
create policy shopping_items_delete_permission on public.shopping_items as restrictive
  for delete to authenticated
  using (
    public.has_home_permission(home_id, 'manage_shopping')
    or (is_purchased and public.has_home_permission(home_id, 'purchase_shopping'))
  );

create function public.shopping_items_check_permission()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_purchase constant text[] := array['is_purchased', 'purchased_at', 'purchased_by', 'updated_at'];
begin
  if current_user <> 'authenticated' then
    return new;
  end if;
  if (to_jsonb(new) - v_purchase) is distinct from (to_jsonb(old) - v_purchase)
     and not public.has_home_permission(old.home_id, 'manage_shopping') then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;
  if new.is_purchased is distinct from old.is_purchased
     and not public.has_home_permission(old.home_id, 'purchase_shopping') then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;
  return new;
end;
$$;

create trigger check_permission before update on public.shopping_items
  for each row execute function public.shopping_items_check_permission();

create policy shopping_categories_insert_permission on public.shopping_categories as restrictive
  for insert to authenticated
  with check (public.has_home_permission(home_id, 'manage_shopping'));
create policy shopping_categories_update_permission on public.shopping_categories as restrictive
  for update to authenticated
  using (public.has_home_permission(home_id, 'manage_shopping'));
create policy shopping_categories_delete_permission on public.shopping_categories as restrictive
  for delete to authenticated
  using (public.has_home_permission(home_id, 'manage_shopping'));

create policy shopping_lists_insert_permission on public.shopping_lists as restrictive
  for insert to authenticated
  with check (public.has_home_permission(home_id, 'manage_shopping'));
create policy shopping_lists_update_permission on public.shopping_lists as restrictive
  for update to authenticated
  using (public.has_home_permission(home_id, 'manage_shopping'));
create policy shopping_lists_delete_permission on public.shopping_lists as restrictive
  for delete to authenticated
  using (public.has_home_permission(home_id, 'manage_shopping'));

create policy shopping_list_items_insert_permission on public.shopping_list_items as restrictive
  for insert to authenticated
  with check (exists (
    select 1 from public.shopping_lists l
    where l.id = list_id and public.has_home_permission(l.home_id, 'manage_shopping')
  ));
create policy shopping_list_items_update_permission on public.shopping_list_items as restrictive
  for update to authenticated
  using (exists (
    select 1 from public.shopping_lists l
    where l.id = list_id and public.has_home_permission(l.home_id, 'manage_shopping')
  ));
create policy shopping_list_items_delete_permission on public.shopping_list_items as restrictive
  for delete to authenticated
  using (exists (
    select 1 from public.shopping_lists l
    where l.id = list_id and public.has_home_permission(l.home_id, 'manage_shopping')
  ));

create policy shopping_sessions_insert_permission on public.shopping_sessions as restrictive
  for insert to authenticated
  with check (public.has_home_permission(home_id, 'purchase_shopping'));

-- Eventos -----------------------------------------------------------------------
create policy events_insert_permission on public.events as restrictive
  for insert to authenticated
  with check (public.has_home_permission(home_id, 'manage_events'));
create policy events_update_permission on public.events as restrictive
  for update to authenticated
  using (public.has_home_permission(home_id, 'manage_events'));
create policy events_delete_permission on public.events as restrictive
  for delete to authenticated
  using (public.has_home_permission(home_id, 'manage_events'));

create policy event_tasks_insert_permission on public.event_tasks as restrictive
  for insert to authenticated
  with check (public.has_home_permission(home_id, 'manage_events'));
create policy event_tasks_update_permission on public.event_tasks as restrictive
  for update to authenticated
  using (public.has_home_permission(home_id, 'manage_events'));
create policy event_tasks_delete_permission on public.event_tasks as restrictive
  for delete to authenticated
  using (public.has_home_permission(home_id, 'manage_events'));

-- SEC-OPS-05b: aviso não carrega texto livre vindo do cliente. -------------------
-- O aviso "tarefa de hoje" continua sendo inserido pelo cliente, mas só para uma ocorrência real
-- da casa, e o título é escrito aqui. Os avisos com autor só aceitam os títulos que o app emite.
create function public.notifications_check_client_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_task_title text;
  v_date date;
  v_today date;
begin
  if current_user <> 'authenticated' then
    return new;
  end if;

  if tg_op = 'INSERT' and new.actor_id is null and new.type = 'task_due_today' then
    select t.title, o.scheduled_for, (now() at time zone h.timezone)::date
      into v_task_title, v_date, v_today
    from public.task_occurrences o
    join public.tasks t on t.id = o.task_id
    join public.homes h on h.id = o.home_id
    where o.id = new.entity_id and o.home_id = new.home_id;
    if not found then
      raise exception using errcode = '42501', message = 'forbidden';
    end if;
    new.title := left(v_task_title, 170)
      || case when v_date < v_today then ' está atrasada' else ' está programada para hoje' end;
    new.meta := null;
    new.target_user_id := null;
    new.occurs_on := v_date;
    return new;
  end if;

  if new.actor_id = (select auth.uid())
     and new.target_user_id is null
     and coalesce(char_length(new.meta), 0) <= 500
     and (
       (new.type = 'shopping_item_added'
         and new.title ~ '^adicionou (um item|[0-9]{1,4} itens) à lista$')
       or (new.type = 'shopping_item_purchased' and new.title = 'concluiu uma compra')
       or (new.type = 'maintenance_registered' and new.title = 'Manutenção registrada')
     ) then
    return new;
  end if;

  raise exception using errcode = '42501', message = 'forbidden';
end;
$$;

create trigger check_client_write before insert or update on public.notifications
  for each row execute function public.notifications_check_client_write();
