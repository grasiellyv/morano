# Onda 1 — Fechamento de lacunas (Versão Final) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar as lacunas de baixo risco identificadas na auditoria de
`design.versao final/` contra o app atual: seleção em lote na Rotina,
preferências de conta, sugestão de itens de evento por pessoa, tarefas
provisórias de evento, vínculo remédio-de-pet ↔ compras, e entrada do
assistente por categoria (sem a ação de lembrete, que fica na Onda 3 — ver
nota na Task 6).

**Architecture:** Nenhuma destas seis entregas depende das outras — são
seis fatias independentes do mesmo tamanho pequeno/médio. Duas não tocam
banco (sugestão por pessoa é config TS; preferências usa colunas simples em
`profiles`). Duas criam tabela nova seguindo o padrão de vínculo já
estabelecido em Eventos/Manutenção (soma nunca vincula, vínculo de outra
origem desvincula). Uma adiciona uma RPC atômica. Uma é só UI + schema de
ação do assistente existente.

**Tech Stack:** Next.js App Router (server actions, `FormState`), Supabase
(Postgres + RLS), Zod, Vitest (lógica pura), Playwright (fluxo com RLS
real).

**Spec:** `docs/superpowers/specs/2026-12-14-versao-final-design.md`

## Global Constraints

- `home_id` sempre derivado de `profiles.current_home_id` no servidor,
  nunca recebido do cliente.
- RLS protege toda leitura/escrita de qualquer tabela/coluna nova desta
  onda.
- Vitest cobre só lógica pura (parsing, merge, cálculo de sugestão); nada
  de Vitest batendo em Supabase real — comportamento de RLS/trigger vai
  para Playwright.
- Ícones só `lucide-react`, stroke 1.75, sem emoji; ações de adicionar
  usam o verde `--add` (`bg-add`, `variant="add"`); textos de interface em
  pt-BR.
- Qualquer vínculo opcional novo com `shopping_items` segue o padrão já em
  produção: coluna nullable, `add_shopping_item` nunca deixa duas origens
  preenchidas ao mesmo tempo, somar de uma origem diferente da já vinculada
  limpa as duas e aplica a nova (nunca "troca" sem limpar — ver
  `supabase/migrations/20261211000000_manutencao_completa.sql:206-217`
  como referência exata do formato do CASE).
- Migrations nunca editam migrations antigas; nome
  `YYYYMMDDHHMMSS_descricao.sql`, posterior à última existente
  (`20261211000000`).
- Antes de cada commit: `npx vitest run <arquivo>`, depois `npx tsc
  --noEmit` e `npx eslint` nos arquivos tocados.

## Review Focus

1. **`complete_task_occurrences_bulk` com um id de outra casa misturado no
   array** — não pode completar nenhuma ocorrência de outra casa nem falhar
   a transação inteira; cada id é validado independente, resultado reporta
   quais completaram e quais não. → teste na Task 1.
2. **Soma de item de compras vindo do pet-care, depois de um evento, depois
   de manutenção, na mesma linha** — o vínculo final deve ser sempre só o
   mais recente, nunca dois nem três preenchidos. → teste na Task 5 (as três
   combinações cruzadas, não só pet↔evento).
3. **Excluir um `pet_care_item` com item de compras já comprado** não pode
   apagar o item comprado, só desvincular (mesma regra de Eventos: só
   pendente é afetado). → teste na Task 5.
4. **Tarefa provisória de evento sobrevive à exclusão do evento** seria um
   vazamento de dado órfão — `on delete cascade` precisa estar na FK, não
   em código. → teste na Task 4.
5. **"Exportar dados" com uma casa que tem milhares de itens de compra
   histórico** não pode travar a request — usar paginação/streaming ou pelo
   menos limitar e avisar, não um `select *` sem limite. → nota na Task 2,
   sem teste de carga (fora do escopo de Vitest/Playwright deste plano).

---

## Task 1: RPC de conclusão em lote na Rotina

> **Movida (2026-12-14):** feita no plano `2026-12-14-inicio-rotina-redesign.md` (Tasks 1 e 5). Não executar aqui.

**Files:**
- Create: `supabase/migrations/<ts>_task_occurrences_bulk_complete.sql`
- Modify: `src/types/database.ts` (regenerar)
- Modify: `src/features/tasks/actions.ts` — nova action `completeOccurrencesBulk`
- Modify: `src/features/tasks/components/` — UI de seleção múltipla na visão
  Dia (o componente de lista de ocorrências do dia; confirmar o arquivo
  exato lendo `src/app/(app)/rotina/page.tsx` antes de editar)
- Test: `src/features/tasks/actions.test.ts`

**Interfaces:**
- Produces: RPC `public.complete_task_occurrences_bulk(p_occurrence_ids
  uuid[]) returns jsonb` — `{ completed: uuid[], skipped: uuid[] }`.
  `skipped` cobre qualquer id que não existe, não pertence à casa do
  usuário, ou já está `completed`. Reusa `public.task_occurrence_access`
  (já existe, `supabase/migrations/20261126000001_undo_skip_occurrence.sql`)
  por id, num loop — não reimplementa a checagem de acesso.
- Consumes: nenhuma interface de outra task desta onda.

- [ ] **Step 1: Escrever a migration**

```sql
create function public.complete_task_occurrences_bulk(p_occurrence_ids uuid[])
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_access jsonb;
  v_completed uuid[] := '{}';
  v_skipped uuid[] := '{}';
begin
  foreach v_id in array p_occurrence_ids loop
    v_access := public.task_occurrence_access(v_id);
    if v_access->>'result' <> 'ok' then
      v_skipped := v_skipped || v_id;
      continue;
    end if;
    update public.task_occurrences
    set status = 'completed', completed_at = now(), completed_by = (select auth.uid())
    where id = v_id;
    v_completed := v_completed || v_id;
  end loop;

  return jsonb_build_object('completed', v_completed, 'skipped', v_skipped);
end;
$$;

revoke all on function public.complete_task_occurrences_bulk(uuid[]) from public, anon;
grant execute on function public.complete_task_occurrences_bulk(uuid[]) to authenticated;
```

- [ ] **Step 2: Rodar a migration local e regenerar `src/types/database.ts`**
- [ ] **Step 3: Escrever o teste de `completeOccurrencesBulk` (lógica da action: parse do array de ids do FormData, chamada da RPC, revalidate)** — cobre: array vazio retorna sem chamar a RPC; mistura de ids válidos/inválidos repassa `skipped` para o toast de aviso.
- [ ] **Step 4: Implementar `completeOccurrencesBulk(_: FormState, fd: FormData)` em `actions.ts`** seguindo o padrão de `FormState` já usado em `tasks/actions.ts`.
- [ ] **Step 5: UI de seleção múltipla na visão Dia** — modo de seleção (toggle), contador de selecionadas, botão "Concluir N" que chama a action; manter o toque único (sem seleção) completando uma ocorrência como hoje.
- [ ] **Step 6: Rodar `npx vitest run src/features/tasks/actions.test.ts`**
- [ ] **Step 7: Commit**

---

## Task 2: Preferências de conta

**Files:**
- Create: `supabase/migrations/<ts>_profile_preferences.sql`
- Modify: `src/types/database.ts` (regenerar)
- Modify: `src/features/auth/` — nova action `updatePreferences` e action
  `exportAccountData` (confirmar se existe `src/features/auth/actions.ts`
  antes de criar arquivo novo)
- Modify: `src/app/(app)/perfil/page.tsx` — UI de Preferências (tema,
  texto ampliado, alto contraste, exportar dados)
- Test: arquivo de teste espelhando o módulo onde a action for criada

**Interfaces:**
- Produces: colunas `profiles.theme text not null default 'claro' check
  (theme in ('claro','escuro'))`, `profiles.large_text boolean not null
  default false`, `profiles.high_contrast boolean not null default false`.
  Action `updatePreferences(_: FormState, fd: FormData)`. Action
  `exportAccountData()` retornando um `Blob`/string JSON para download
  (sem salvar nada novo no banco).

- [ ] **Step 1: Migration** — `alter table public.profiles add column theme text not null default 'claro' check (theme in ('claro','escuro')), add column large_text boolean not null default false, add column high_contrast boolean not null default false;`
- [ ] **Step 2: Rodar a migration local e regenerar tipos**
- [ ] **Step 3: Teste de `updatePreferences`** — valida `theme` só aceita `'claro'`/`'escuro'`, persiste os três campos.
- [ ] **Step 4: Implementar `updatePreferences`**
- [ ] **Step 5: Teste de `exportAccountData`** — monta um objeto com os dados do usuário/casa que ele pode ver (perfil, itens de compra, tarefas, pets — escopo exato fica a cargo do builder, mas tem que ser só dados que o próprio RLS já deixaria o usuário ler) e serializa em JSON; **sem** paginação artificial de teste (não precisa simular milhares de linhas), mas a implementação real deve usar `.limit()`/paginação nas queries que alimentam o export (ver Review Focus item 5).
- [ ] **Step 6: Implementar `exportAccountData`**
- [ ] **Step 7: UI em `/perfil`** — seção "Preferências": toggle tema, toggle texto ampliado, toggle alto contraste, botão "Exportar meus dados" (dispara o download do JSON).
- [ ] **Step 8: Rodar os testes do arquivo**
- [ ] **Step 9: Commit**

---

## Task 3: Sugestão de itens de evento por pessoa

**Files:**
- Create: `src/features/events/suggest-items.ts`
- Modify: `src/features/events/components/` — formulário de evento passa a
  mostrar a sugestão calculada (confirmar o arquivo exato do formulário de
  criação de evento antes de editar)
- Test: `src/features/events/suggest-items.test.ts`

**Interfaces:**
- Produces: `suggestEventItems(guestCount: number, eventType: EventType):
  SuggestedItem[]` onde `SuggestedItem = { name: string; category: string;
  quantity: number; unit: ShoppingUnit }`. Config fixa interna
  (categoria × quantidade por convidado), não tabela — mesmo padrão de
  `MISSIONS`.
- Consumes: `EventType` (tipo já existente em `src/features/events/schemas.ts`
  — confirmar o nome exato do enum antes de importar).

- [ ] **Step 1: Teste de `suggestEventItems`** — para `guestCount = 4` e um tipo de evento, a quantidade de um item escala com o número de convidados (ex.: bebida = `guestCount * fator`, arredondado para a unidade); `guestCount = 0` não quebra (retorna lista vazia ou quantidade mínima, decisão do builder, mas sem divisão por zero).
- [ ] **Step 2: Implementar `suggestEventItems`** com a config fixa de categoria × quantidade por pessoa (valores exatos ficam a cargo do builder — não há spec de produto com números reais aqui, só o comportamento de escalar por convidado).
- [ ] **Step 3: UI** — ao informar nº de convidados no formulário de evento, mostrar a lista sugerida com opção de marcar "já tenho" (remove da sugestão) antes de salvar, reaproveitando o fluxo de itens que o formulário de evento já tem.
- [ ] **Step 4: Rodar `npx vitest run src/features/events/suggest-items.test.ts`**
- [ ] **Step 5: Commit**

---

## Task 4: Tarefas provisórias de evento

**Files:**
- Create: `supabase/migrations/<ts>_event_tasks.sql`
- Modify: `src/types/database.ts` (regenerar)
- Create: `src/features/events/event-tasks.ts` (queries)
- Create: `src/features/events/actions-tasks.ts` (server actions)
- Modify: `src/features/events/components/` — UI da tarefa provisória
  dentro da tela de evento
- Test: `src/features/events/event-tasks.test.ts`,
  `src/features/events/actions-tasks.test.ts`

**Interfaces:**
- Produces: tabela `event_tasks (id uuid pk, home_id uuid not null
  references homes(id) on delete cascade, event_id uuid not null
  references events(id) on delete cascade, title text not null check
  (char_length(title) <= 200), status text not null default 'pendente'
  check (status in ('pendente','andamento','feito')), created_by uuid
  references profiles(id) on delete set null, created_at timestamptz not
  null default now())`. RLS: mesma regra de acesso de `events` (membro da
  casa lê/escreve). Query `getEventTasks(supabase, eventId):
  Promise<EventTask[]>`. Actions `addEventTask`, `cycleEventTaskStatus`
  (pendente→andamento→feito→pendente, um toque avança), `removeEventTask`.

- [ ] **Step 1: Migration** — tabela + RLS (policies espelhando as de `events` — membro da casa via `home_members`) + índice em `event_id`.

```sql
create table public.event_tasks (
  id          uuid        primary key default gen_random_uuid(),
  home_id     uuid        not null references public.homes(id) on delete cascade,
  event_id    uuid        not null references public.events(id) on delete cascade,
  title       text        not null check (char_length(title) <= 200),
  status      text        not null default 'pendente' check (status in ('pendente','andamento','feito')),
  created_by  uuid        references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index event_tasks_event_id_idx on public.event_tasks(event_id);

alter table public.event_tasks enable row level security;
-- policies: espelhar exatamente as de `events` (select/insert/update/delete
-- para membro da casa via home_members) — ver migration original de `events`
-- para o texto exato das policies a copiar.
```

- [ ] **Step 2: Rodar a migration local e regenerar tipos**
- [ ] **Step 3: Teste de `getEventTasks`** — retorna ordenado por `created_at`, escopado por `event_id`.
- [ ] **Step 4: Implementar `getEventTasks`**
- [ ] **Step 5: Teste de `cycleEventTaskStatus`** — pendente→andamento, andamento→feito, feito→pendente (ciclo fechado); id de tarefa de outra casa retorna erro, não executa.
- [ ] **Step 6: Implementar `addEventTask`/`cycleEventTaskStatus`/`removeEventTask`**
- [ ] **Step 7: Teste e2e (Playwright) confirmando que excluir o evento remove as tarefas provisórias junto (cascade real, não só em teste unitário)** — adicionar a `tests/e2e/eventos-compras.spec.ts` ou arquivo e2e de eventos equivalente.
- [ ] **Step 8: UI dentro da tela de evento** — lista de tarefas com toque para avançar status, botão de adicionar, botão de remover.
- [ ] **Step 9: Rodar os testes**
- [ ] **Step 10: Commit**

---

## Task 5: Vínculo remédio-de-pet ↔ compras

**Files:**
- Create: `supabase/migrations/<ts>_pet_care_items.sql`
- Modify: `src/types/database.ts` (regenerar)
- Create: `src/features/pets/care-items.ts` (queries)
- Modify: `src/features/pets/actions.ts` — actions de cuidado (adicionar,
  editar, "comprar agora" que soma em `shopping_items` via
  `add_shopping_item`)
- Modify: `src/features/pets/components/` — ficha do animal ganha seção de
  remédios/estoque
- Test: `supabase/tests/<n>_pet_care_items.test.sql` (pgTAP, mesmo padrão
  usado para `add_shopping_item` nas frentes anteriores — confirmar o
  arquivo de teste pgTAP mais recente de compras antes de escrever),
  `src/features/pets/care-items.test.ts`

**Interfaces:**
- Produces: tabela `pet_care_items (id uuid pk, home_id uuid not null,
  pet_id uuid not null references pets(id) on delete cascade, kind text
  not null check (kind in ('remedio','outro')), name text not null, dose
  text, schedule text, created_at timestamptz not null default now())`.
  Coluna `shopping_items.pet_care_item_id uuid references
  pet_care_items(id) on delete set null`. `add_shopping_item` ganha
  **terceiro** parâmetro de vínculo, `p_pet_care_item_id uuid default
  null`, com a mutualidade estendida para três (nunca dois preenchidos,
  nunca três).

- [ ] **Step 1: Migration — tabela `pet_care_items`, coluna de vínculo, e nova versão de `add_shopping_item`.**

A extensão da mutualidade de dois para três vínculos segue exatamente o
mesmo padrão da migration anterior
(`20261211000000_manutencao_completa.sql`), só que agora com três
variáveis. Drop da assinatura de 11 argumentos, create da de 12:

```sql
create table public.pet_care_items (
  id          uuid        primary key default gen_random_uuid(),
  home_id     uuid        not null references public.homes(id) on delete cascade,
  pet_id      uuid        not null references public.pets(id) on delete cascade,
  kind        text        not null check (kind in ('remedio','outro')),
  name        text        not null check (char_length(name) <= 200),
  dose        text,
  schedule    text,
  created_at  timestamptz not null default now()
);
create index pet_care_items_pet_id_idx on public.pet_care_items(pet_id);
alter table public.pet_care_items enable row level security;
-- policies: membro da casa via home_members, mesma regra de `pets`.

alter table public.shopping_items
  add column pet_care_item_id uuid references public.pet_care_items(id) on delete set null;

drop function public.add_shopping_item(
  uuid, text, uuid, numeric, public.shopping_unit, text, uuid, text, text, uuid, uuid
);

create function public.add_shopping_item(
  p_home_id uuid, p_name text, p_category_id uuid, p_quantity numeric,
  p_unit public.shopping_unit, p_notes text, p_room_id uuid, p_mission text,
  p_priority text, p_event_id uuid default null, p_maintenance_item_id uuid default null,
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

  perform pg_advisory_xact_lock(hashtextextended('shopping_add:' || p_home_id::text, 0));

  if v_category is not null and not exists (
    select 1 from public.shopping_categories c where c.id = v_category and c.home_id = p_home_id
  ) then
    v_category := null;
  end if;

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

  -- Mutualidade de três: no máximo um vínculo sobrevive. Ordem de
  -- prioridade quando mais de um chega preenchido (defesa, não deveria
  -- acontecer com os chamadores deste plano): pet-care > manutenção > evento.
  if v_pet_care is not null then
    v_event := null;
    v_maintenance := null;
  elsif v_maintenance is not null then
    v_event := null;
  end if;

  select * into v_existing
  from public.shopping_items i
  where i.home_id = p_home_id and not i.is_purchased
    and public.shopping_name_key(i.name) = v_key
  order by i.created_at
  limit 1;

  if found then
    if v_existing.unit <> p_unit then
      return jsonb_build_object('result', 'conflict', 'name', v_existing.name,
        'quantity', v_existing.quantity, 'unit', v_existing.unit);
    end if;

    if (v_event is not null and v_existing.event_id is not distinct from v_event)
       or (v_maintenance is not null and v_existing.maintenance_item_id is not distinct from v_maintenance)
       or (v_pet_care is not null and v_existing.pet_care_item_id is not distinct from v_pet_care)
    then
      return jsonb_build_object('result', 'unchanged', 'name', v_existing.name,
        'quantity', v_existing.quantity, 'unit', v_existing.unit);
    end if;

    v_new_qty := least(round(v_existing.quantity + p_quantity, 2), 9999);
    update public.shopping_items
    set quantity = v_new_qty,
        priority = case when p_priority = 'urgente' then 'urgente' else priority end,
        category_id = coalesce(category_id, v_category),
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

    return jsonb_build_object('result', 'merged', 'name', v_existing.name,
      'quantity', v_new_qty, 'unit', v_existing.unit);
  end if;

  insert into public.shopping_items
    (home_id, name, category_id, quantity, unit, notes, room_id, is_purchased, mission, priority, event_id, maintenance_item_id, pet_care_item_id)
  values
    (p_home_id, btrim(p_name), v_category, p_quantity, p_unit, p_notes, p_room_id, false, p_mission, coalesce(p_priority, 'normal'), v_event, v_maintenance, v_pet_care)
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

-- Trigger: excluir um pet_care_item apaga os itens PENDENTES vinculados
-- (mesma regra de events_delete_pending_items — copiar o texto exato
-- dessa função/trigger de `20261124000001_shopping_event_link_fixes.sql`,
-- trocando a coluna de referência para pet_care_item_id).
```

- [ ] **Step 2: Rodar a migration local e regenerar tipos**
- [ ] **Step 3: pgTAP cobrindo as combinações cruzadas das três origens** — pet→evento desvincula os dois e aplica evento; evento→pet-care idem; manutenção→pet-care idem; mesma origem somando de novo não duplica vínculo (`unchanged`); excluir `pet_care_item` com item já comprado não apaga o item, só desvincula.
- [ ] **Step 4: Teste de `care-items.ts` (queries)** — listagem por pet, ordenada.
- [ ] **Step 5: Implementar queries + actions** (`addCareItem`, `editCareItem`, `removeCareItem`, `restockCareItem` que chama `add_shopping_item` com `p_pet_care_item_id`).
- [ ] **Step 6: UI na ficha do animal** — seção de remédios/estoque com botão "Comprar agora" por item.
- [ ] **Step 7: Rodar os testes (pgTAP via `supabase test db`, Vitest via `npx vitest run`)**
- [ ] **Step 8: Commit**

---

## Task 6: Entrada do assistente por categoria + tour guiado

**Files:**
- Modify: `src/features/assistant/schemas.ts` — nova action
  `ASK_ABOUT_HOME` (pergunta informativa, só leitura, sem execução de
  efeito colateral)
- Modify: `src/features/assistant/plan.ts`, `execute.ts` — tratamento da
  nova action
- Modify: `src/features/assistant/components/` — tela de entrada com 4
  categorias (Comprar/Lembrar/Cozinhar/Casa) e exemplos clicáveis por
  categoria, tour guiado (spotlight) no primeiro uso
- Test: `src/features/assistant/assistant.test.ts`

**Nota de sequenciamento:** a categoria "Lembrar" e "Cozinhar" na tela de
entrada só ficam com exemplos funcionais depois que `reminders` (Onda 3) e
`recipes` (Onda 3) existirem — nesta task elas aparecem na UI com exemplos
que, por enquanto, caem em "não reconhecido" (mesmo comportamento que o
assistente já tem hoje para qualquer intenção fora do escopo atual). As
ações `CREATE_REMINDER`/receita entram no schema de ações só quando a Onda
3 implementar cada domínio — não duplicar aqui.

**Interfaces:**
- Produces: `ACTION_TYPES` ganha `"ASK_ABOUT_HOME"`; `execute.ts` trata
  esse tipo respondendo com uma pergunta pré-computada (ex.: "quem tem mais
  tarefas pendentes") sem side effect.
- Consumes: nenhuma interface de outra task desta onda.

- [ ] **Step 1: Teste de `ASK_ABOUT_HOME`** — não é persistido em lugar nenhum, não conta como ação "executável" que precisa de confirmação (diferente de `CREATE_*`), responde com o dado calculado a partir das queries já existentes das features tocadas.
- [ ] **Step 2: Implementar `ASK_ABOUT_HOME` em `schemas.ts`/`plan.ts`/`execute.ts`**
- [ ] **Step 3: Tela de entrada com 4 categorias** — grid de categorias, exemplos clicáveis por categoria que preenchem o campo de texto (não enviam sozinhos).
- [ ] **Step 4: Tour guiado (spotlight) no primeiro uso** — flag local (ex.: `localStorage`) para não repetir depois da primeira vez; nenhum dado novo no banco.
- [ ] **Step 5: Rodar `npx vitest run src/features/assistant/assistant.test.ts`**
- [ ] **Step 6: Commit**
