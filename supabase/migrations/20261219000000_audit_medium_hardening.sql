-- Correções da auditoria de 16/12: SEC-PAY-02 e SEC-OPS-05c.

-- 1) SEC-PAY-02: quantidade negativa subtraía de um item existente (a RPC soma) e NaN era aceito.
create or replace function public.add_shopping_item(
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
  -- NaN é maior que qualquer número no Postgres, então passa em `> 0`: o teto é o que o barra.
  if p_quantity is null or not (p_quantity > 0 and p_quantity <= 9999) then
    raise exception using errcode = '22023', message = 'invalid_quantity';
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

update public.shopping_items set quantity = 1 where quantity = 'NaN'::numeric;
update public.shopping_list_items set quantity = 1 where quantity = 'NaN'::numeric;
alter table public.shopping_items
  add constraint shopping_items_quantity_not_nan check (quantity <> 'NaN'::numeric);
alter table public.shopping_list_items
  add constraint shopping_list_items_quantity_not_nan check (quantity <> 'NaN'::numeric);

-- 2) SEC-OPS-05c: TRUNCATE não passa por RLS, e o visitante sem login só usa RPCs
--    (lista pública e convite são funções security definer).
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke all on all tables in schema public from anon;
alter default privileges for role postgres in schema public
  revoke truncate, references, trigger on tables from anon, authenticated;
alter default privileges for role postgres in schema public
  revoke all on tables from anon;
