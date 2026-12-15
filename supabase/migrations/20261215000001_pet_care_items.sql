-- Cuidados do animal (remédio, vacina, ração…) e o vínculo com a lista de compras.
--
--  * pet_care_items: o que o animal precisa, com dose e frequência em texto livre.
--  * shopping_items.pet_care_item_id: terceiro vínculo opcional de origem (depois de evento e
--    manutenção). Mesma regra dos outros: somar de uma origem DIFERENTE da atual desvincula
--    todas e aplica a nova; nunca ficam duas origens preenchidas no mesmo item.
--  * add_shopping_item muda de assinatura (11 → 12 parâmetros): DROP + CREATE, porque um
--    parâmetro a mais com default é outra assinatura e deixaria duas sobrecargas ambíguas.
--  * Excluir o cuidado apaga só os itens PENDENTES vinculados; comprados ficam no histórico.

create table public.pet_care_items (
  id          uuid        primary key default gen_random_uuid(),
  home_id     uuid        not null references public.homes(id) on delete cascade,
  pet_id      uuid        not null references public.pets(id) on delete cascade,
  kind        text        not null check (kind in ('remedio', 'outro')),
  name        text        not null check (char_length(btrim(name)) between 1 and 120),
  dose        text        check (char_length(dose) <= 120),
  schedule    text        check (char_length(schedule) <= 120),
  created_at  timestamptz not null default now()
);

create index pet_care_items_pet_id_idx on public.pet_care_items (pet_id);
create index pet_care_items_home_id_idx on public.pet_care_items (home_id);

alter table public.pet_care_items enable row level security;

revoke all on public.pet_care_items from anon, authenticated;
grant select, delete on public.pet_care_items to authenticated;
grant insert (home_id, pet_id, kind, name, dose, schedule) on public.pet_care_items to authenticated;
grant update (kind, name, dose, schedule) on public.pet_care_items to authenticated;

create policy pet_care_items_select on public.pet_care_items
  for select to authenticated using (public.is_home_member(home_id));
create policy pet_care_items_insert on public.pet_care_items
  for insert to authenticated
  with check (
    public.is_home_member(home_id)
    and exists (select 1 from public.pets p where p.id = pet_care_items.pet_id and p.home_id = pet_care_items.home_id)
  );
create policy pet_care_items_update on public.pet_care_items
  for update to authenticated
  using (public.is_home_member(home_id)) with check (public.is_home_member(home_id));
create policy pet_care_items_delete on public.pet_care_items
  for delete to authenticated using (public.is_home_member(home_id));

alter table public.shopping_items
  add column pet_care_item_id uuid references public.pet_care_items(id) on delete set null;

create index shopping_items_pet_care_item_id_idx
  on public.shopping_items (pet_care_item_id) where pet_care_item_id is not null;

grant insert (pet_care_item_id) on public.shopping_items to authenticated;
grant update (pet_care_item_id) on public.shopping_items to authenticated;

drop function public.add_shopping_item(
  uuid, text, uuid, numeric, public.shopping_unit, text, uuid, text, text, uuid, uuid
);

create function public.add_shopping_item(
  p_home_id uuid,
  p_name text,
  p_category_id uuid,
  p_quantity numeric,
  p_unit public.shopping_unit,
  p_notes text,
  p_room_id uuid,
  p_mission text,
  p_priority text,
  p_event_id uuid default null,
  p_maintenance_item_id uuid default null,
  p_pet_care_item_id uuid default null
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_key text := public.shopping_name_key(p_name);
  v_existing public.shopping_items%rowtype;
  v_new_qty numeric;
  v_id uuid;
  v_category uuid := p_category_id;
  v_event uuid := p_event_id;
  v_maintenance uuid := p_maintenance_item_id;
  v_pet_care uuid := p_pet_care_item_id;
begin
  if v_key = '' then
    raise exception using errcode = '22023', message = 'invalid_name';
  end if;
  if not public.can_manage_shopping(p_home_id) then
    raise exception using errcode = '42501', message = 'forbidden';
  end if;

  -- Serializa adições da mesma casa: duas pessoas adicionando "Leite" juntas
  -- resultam em UMA linha com a soma, não em duas linhas nem em soma perdida.
  perform pg_advisory_xact_lock(hashtextextended('shopping_add:' || p_home_id::text, 0));

  -- Categoria apagada ou de outra casa (ex.: vinda do histórico) vira "sem categoria".
  if v_category is not null and not exists (
    select 1 from public.shopping_categories c
    where c.id = v_category and c.home_id = p_home_id
  ) then
    v_category := null;
  end if;

  -- Evento, manutenção ou cuidado inexistente ou de outra casa vira "sem vínculo".
  if v_event is not null and not exists (
    select 1 from public.events e where e.id = v_event and e.home_id = p_home_id
  ) then
    v_event := null;
  end if;

  if v_maintenance is not null and not exists (
    select 1 from public.maintenance_items mi where mi.id = v_maintenance and mi.home_id = p_home_id
  ) then
    v_maintenance := null;
  end if;

  if v_pet_care is not null and not exists (
    select 1 from public.pet_care_items pc where pc.id = v_pet_care and pc.home_id = p_home_id
  ) then
    v_pet_care := null;
  end if;

  -- Defesa: nenhum chamador manda mais de uma origem, mas se acontecer só uma sobrevive
  -- (a mais específica e mais nova): cuidado de animal > manutenção > evento.
  if v_pet_care is not null then
    v_event := null;
    v_maintenance := null;
  elsif v_maintenance is not null then
    v_event := null;
  end if;

  select * into v_existing
  from public.shopping_items i
  where i.home_id = p_home_id
    and not i.is_purchased
    and public.shopping_name_key(i.name) = v_key
  order by i.created_at
  limit 1;

  if found then
    if v_existing.unit <> p_unit then
      return jsonb_build_object(
        'result', 'conflict',
        'name', v_existing.name,
        'quantity', v_existing.quantity,
        'unit', v_existing.unit
      );
    end if;

    -- Salvar de novo (duplo clique, reenvio) é idempotente: a MESMA origem pedindo o mesmo
    -- item que já está vinculado a ela não soma outra vez.
    if (v_event is not null and v_existing.event_id is not distinct from v_event)
       or (v_maintenance is not null and v_existing.maintenance_item_id is not distinct from v_maintenance)
       or (v_pet_care is not null and v_existing.pet_care_item_id is not distinct from v_pet_care)
    then
      return jsonb_build_object(
        'result', 'unchanged',
        'name', v_existing.name,
        'quantity', v_existing.quantity,
        'unit', v_existing.unit
      );
    end if;

    v_new_qty := least(round(v_existing.quantity + p_quantity, 2), 9999);
    update public.shopping_items
    set quantity = v_new_qty,
        -- Quem marca "Urgente" ao adicionar de novo espera que o item vire urgente.
        priority = case when p_priority = 'urgente' then 'urgente' else priority end,
        category_id = coalesce(category_id, v_category),
        -- Soma de OUTRA origem limpa os três vínculos e aplica o novo (que pode ser nenhum, numa
        -- adição "solta"). Chegar aqui com algum vínculo novo não-nulo sempre significa origem
        -- diferente da atual (a mesma origem já retornou 'unchanged' acima), então os três são
        -- reavaliados juntos: ou nada muda, ou todos viram null.
        event_id = case
          when event_id is not distinct from v_event
           and maintenance_item_id is not distinct from v_maintenance
           and pet_care_item_id is not distinct from v_pet_care
          then event_id else null end,
        maintenance_item_id = case
          when event_id is not distinct from v_event
           and maintenance_item_id is not distinct from v_maintenance
           and pet_care_item_id is not distinct from v_pet_care
          then maintenance_item_id else null end,
        pet_care_item_id = case
          when event_id is not distinct from v_event
           and maintenance_item_id is not distinct from v_maintenance
           and pet_care_item_id is not distinct from v_pet_care
          then pet_care_item_id else null end
    where id = v_existing.id;

    return jsonb_build_object(
      'result', 'merged',
      'name', v_existing.name,
      'quantity', v_new_qty,
      'unit', v_existing.unit
    );
  end if;

  insert into public.shopping_items
    (home_id, name, category_id, quantity, unit, notes, room_id, is_purchased, mission, priority,
     event_id, maintenance_item_id, pet_care_item_id)
  values
    (p_home_id, btrim(p_name), v_category, p_quantity, p_unit, p_notes, p_room_id, false, p_mission,
     coalesce(p_priority, 'normal'), v_event, v_maintenance, v_pet_care)
  returning id into v_id;

  return jsonb_build_object('result', 'inserted', 'id', v_id);
end;
$$;

revoke all on function public.add_shopping_item(
  uuid, text, uuid, numeric, public.shopping_unit, text, uuid, text, text, uuid, uuid, uuid
) from public, anon;
grant execute on function public.add_shopping_item(
  uuid, text, uuid, numeric, public.shopping_unit, text, uuid, text, text, uuid, uuid, uuid
) to authenticated;

-- Excluir o cuidado (ou o animal, em cascata) apaga só os itens AINDA PENDENTES vinculados;
-- itens já comprados ficam no histórico sem vínculo (a FK é `on delete set null`).
create function public.delete_pet_care_pending_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.shopping_items
  where pet_care_item_id = old.id and home_id = old.home_id and not is_purchased;
  return old;
end;
$$;

revoke all on function public.delete_pet_care_pending_items() from public, anon, authenticated;

create trigger on_pet_care_item_deleted
  before delete on public.pet_care_items
  for each row execute function public.delete_pet_care_pending_items();
