-- Manutenção completa (Frente 2): prioridade, tipo, responsável, histórico estruturado e
-- vínculo com a lista de compras.
--
--  * maintenance_items ganha priority/type/assigned_to. Grants por coluna, como o resto
--    da tabela (REVOKE ALL + GRANT por coluna desde 20261120000000_manutencao_hardening).
--  * maintenance_events: histórico estruturado (criação, atribuição, mudança de status,
--    nota). Backfill único das notes existentes em um evento 'note_added', idempotente.
--  * shopping_items.maintenance_item_id: generalização do vínculo que já existe para
--    eventos (20261124000000/20261124000001). Regra: um item de compras nunca fica
--    vinculado a um evento E a uma ocorrência de manutenção ao mesmo tempo — somar
--    quantidade de uma origem DIFERENTE da atual desvincula os dois antes de aplicar o
--    novo vínculo (mesmo princípio de "soma nunca vincula, soma de outra origem
--    desvincula" já usado para eventos, generalizado para as duas colunas).
--  * add_shopping_item muda de assinatura (10 → 11 parâmetros): precisa de DROP + CREATE,
--    não CREATE OR REPLACE — Postgres identifica função por nome + tipos de argumento, e
--    um parâmetro a mais com default é uma assinatura diferente (geraria uma segunda
--    função sobrecarregada, ambígua para chamadas com os 9-10 argumentos nomeados que o
--    app já manda). O DROP explícito evita essa ambiguidade, como já foi feito em
--    20261124000000 ao adicionar p_event_id.

create type public.maintenance_priority as enum ('baixa', 'media', 'alta');
create type public.maintenance_type as enum (
  'hidraulica', 'eletrica', 'climatizacao', 'estrutura',
  'eletrodomesticos', 'outros'
);

alter table public.maintenance_items
  add column priority    public.maintenance_priority not null default 'media',
  add column type        public.maintenance_type      not null default 'outros',
  add column assigned_to uuid references public.profiles(id) on delete set null;

grant insert (priority, type, assigned_to) on public.maintenance_items to authenticated;
grant update (priority, type, assigned_to) on public.maintenance_items to authenticated;

create type public.maintenance_event_type as enum (
  'created', 'assigned', 'unassigned', 'status_changed', 'note_added'
);

create table public.maintenance_events (
  id          uuid        primary key default gen_random_uuid(),
  home_id     uuid        not null references public.homes(id) on delete cascade,
  item_id     uuid        not null references public.maintenance_items(id) on delete cascade,
  actor_id    uuid        references public.profiles(id) on delete set null,
  type        public.maintenance_event_type not null,
  detail      text        check (char_length(detail) <= 2000),
  created_at  timestamptz not null default now()
);

create index maintenance_events_item_idx on public.maintenance_events (item_id, created_at);
create index maintenance_events_home_idx on public.maintenance_events (home_id, created_at);

alter table public.maintenance_events enable row level security;

create policy maintenance_events_select on public.maintenance_events
  for select to authenticated
  using (public.is_home_member(home_id));

create policy maintenance_events_insert on public.maintenance_events
  for insert to authenticated
  with check (
    public.is_home_member(home_id)
    and (actor_id = auth.uid() or actor_id is null)
  );

grant select, insert on public.maintenance_events to authenticated;

-- Backfill único: notes existentes viram um evento histórico note_added.
-- idempotente via NOT EXISTS (não duplica se a migration for reaplicada).
insert into public.maintenance_events (home_id, item_id, actor_id, type, detail, created_at)
select mi.home_id, mi.id, null, 'note_added', left(mi.notes, 2000), mi.created_at
from public.maintenance_items mi
where mi.notes is not null and btrim(mi.notes) <> ''
  and not exists (
    select 1 from public.maintenance_events me
    where me.item_id = mi.id and me.type = 'note_added' and me.detail = left(mi.notes, 2000)
  );

-- Vínculo com compras.
alter table public.shopping_items
  add column maintenance_item_id uuid references public.maintenance_items(id) on delete set null;

create index shopping_items_maintenance_item_id_idx
  on public.shopping_items (maintenance_item_id) where maintenance_item_id is not null;

grant insert (maintenance_item_id) on public.shopping_items to authenticated;
grant update (maintenance_item_id) on public.shopping_items to authenticated;

-- add_shopping_item generalizado: vínculo único evento/manutenção por item.
-- Assinatura muda (10 → 11 parâmetros): remove a função antiga antes de criar a nova,
-- para não deixar duas sobrecargas coexistindo (ver nota no topo do arquivo).
drop function public.add_shopping_item(
  uuid, text, uuid, numeric, public.shopping_unit, text, uuid, text, text, uuid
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
  p_maintenance_item_id uuid default null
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

  -- Evento inexistente ou de outra casa vira "sem vínculo".
  if v_event is not null and not exists (
    select 1 from public.events e
    where e.id = v_event and e.home_id = p_home_id
  ) then
    v_event := null;
  end if;

  -- Ocorrência de manutenção inexistente ou de outra casa vira "sem vínculo".
  if v_maintenance is not null and not exists (
    select 1 from public.maintenance_items mi
    where mi.id = v_maintenance and mi.home_id = p_home_id
  ) then
    v_maintenance := null;
  end if;

  -- Defesa: nenhum dos dois chamadores deste plano manda os dois vínculos ao mesmo
  -- tempo, mas se algum dia acontecer, manutenção (caso de uso mais novo e mais
  -- específico) prevalece — nunca os dois juntos.
  if v_event is not null and v_maintenance is not null then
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

    -- Salvar de novo (duplo clique, reenvio) é idempotente: a MESMA origem (evento OU
    -- manutenção) pedindo o mesmo item que já está vinculado a ela não soma outra vez.
    if (v_event is not null and v_existing.event_id is not distinct from v_event)
       or (v_maintenance is not null and v_existing.maintenance_item_id is not distinct from v_maintenance)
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
        -- Soma de OUTRA origem (evento OU manutenção) troca o vínculo: limpa os DOIS e
        -- aplica o novo (que pode ser nenhum, numa adição "solta" sem origem — equivale a
        -- desvincular). Um item nunca fica com os dois vínculos preenchidos ao mesmo tempo.
        -- A mesma origem pedindo de novo já retornou acima ('unchanged'), então chegar aqui
        -- com v_event/v_maintenance não-nulo sempre significa origem diferente da atual —
        -- daí os dois são sempre reavaliados e reaplicados juntos.
        event_id = case
          when event_id is not distinct from v_event
           and maintenance_item_id is not distinct from v_maintenance
          then event_id
          else null
        end,
        maintenance_item_id = case
          when event_id is not distinct from v_event
           and maintenance_item_id is not distinct from v_maintenance
          then maintenance_item_id
          else null
        end
    where id = v_existing.id;

    return jsonb_build_object(
      'result', 'merged',
      'name', v_existing.name,
      'quantity', v_new_qty,
      'unit', v_existing.unit
    );
  end if;

  insert into public.shopping_items
    (home_id, name, category_id, quantity, unit, notes, room_id, is_purchased, mission, priority, event_id, maintenance_item_id)
  values
    (p_home_id, btrim(p_name), v_category, p_quantity, p_unit, p_notes, p_room_id, false, p_mission, coalesce(p_priority, 'normal'), v_event, v_maintenance)
  returning id into v_id;

  return jsonb_build_object('result', 'inserted', 'id', v_id);
end;
$$;

revoke all on function public.add_shopping_item(
  uuid, text, uuid, numeric, public.shopping_unit, text, uuid, text, text, uuid, uuid
) from public, anon;
grant execute on function public.add_shopping_item(
  uuid, text, uuid, numeric, public.shopping_unit, text, uuid, text, text, uuid, uuid
) to authenticated;

-- Limpeza ao excluir a ocorrência: só itens AINDA PENDENTES vinculados (itens já
-- comprados ficam no histórico sem vínculo, mesmo padrão de delete_event_pending_items).
create function public.delete_maintenance_pending_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.shopping_items
  where maintenance_item_id = old.id and home_id = old.home_id and not is_purchased;
  return old;
end;
$$;

create trigger on_maintenance_item_deleted
  before delete on public.maintenance_items
  for each row execute function public.delete_maintenance_pending_items();
