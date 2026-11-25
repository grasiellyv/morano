# Manutenção Completa (Frente 2) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Evoluir `/manutencao` com prioridade, tipo, responsável, histórico
estruturado (timeline) e vínculo com a lista de compras, mantendo
`maintenance_items` como base de dados (dado real em produção).

**Architecture:** Três colunas novas em `maintenance_items` (priority, type,
assigned_to); uma tabela append-only `maintenance_events` para o histórico,
escrita pelas próprias server actions (nunca por trigger de banco — mesmo
princípio da Frente 1); uma coluna `maintenance_item_id` em `shopping_items`
generalizando o vínculo que já existe para eventos, com a regra de que um
item nunca fica vinculado a evento e manutenção ao mesmo tempo.

**Tech Stack:** Next.js App Router, Supabase (Postgres + RLS), Zod 4, Vitest
(lógica pura), Playwright (fluxo completo com RLS real).

**Spec:** `docs/superpowers/specs/2026-11-25-manutencao-completa-design.md`

## Global Constraints

- `home_id` sempre derivado de `profiles.current_home_id` no servidor.
- RLS protege toda leitura/escrita das tabelas tocadas.
- Nenhum teste Vitest bate em Supabase real — lógica pura só; comportamento de
  banco/RLS vai para Playwright.
- `maintenance_events` é append-only: escrita feita pelas server actions em
  TypeScript, nunca por trigger — mesmo princípio da Frente 1 (notificações).
- `appliances`/`home_issues`/`maintenance_records`/`issue_events`
  (`20261118053904_maintenance.sql`) **não são tocados** por este plano —
  schema paralelo, intencionalmente intocado (decisão do usuário).
- Um `shopping_items` nunca fica vinculado a evento E manutenção ao mesmo
  tempo — somar de uma origem diferente da já vinculada limpa os dois
  vínculos antigos (generaliza a regra já existente entre dois eventos).
- A coluna `maintenance_items.notes` não é removida do banco; o formulário
  para de expor seu textarea; notas existentes viram eventos `note_added`
  históricos via backfill único na migration.
- "Precisa de atenção" é só `status = 'pendente'`, nunca `em_andamento`.
- `createMaintenanceItem` já emite `createNotification({ type:
  "maintenance_registered", ... })` (Frente 1) — preservar essa chamada
  exatamente como está.

## Review Focus

- **Generalizar `add_shopping_item` para dois tipos de vínculo não pode
  quebrar o fluxo de Eventos já em produção** — qualquer teste que cubra
  "soma de outra origem desvincula" precisa valer tanto para
  evento→manutenção quanto para manutenção→evento, não só um sentido.
- **Excluir uma ocorrência de manutenção com itens de compra já comprados
  não pode apagá-los** — só os pendentes, mesma regra de Eventos; fácil
  inverter a condição (`not is_purchased`) sem perceber.
- **Backfill de `notes` existentes não pode rodar duas vezes** se a migration
  for reaplicada (idempotência) nem perder notas de itens já `concluido`.
- **Timeline deve refletir o estado real mesmo se o responsável for removido
  da casa depois** — `detail` grava o nome congelado no momento do evento,
  não um FK que vira `null`/quebra depois. Garantido por construção (coluna
  `text`, sem FK) — não precisa de teste dinâmico, mas a Task 1 precisa
  acertar isso na própria definição da coluna, não só documentar a intenção.
- **"Precisa de atenção" não pode incluir `em_andamento`** — contagem
  duplicada com "Estado dos cuidados" é o tipo de bug que só aparece
  olhando a tela. Coberto por teste unitário (Task 8, Step 4) + e2e (Task 9,
  Step 5).
- **Backfill de `notes` não pode duplicar se a migration for reaplicada** —
  garantido por construção (`NOT EXISTS` na própria migration, Task 1), não
  por um teste dinâmico — este projeto não tem infraestrutura para re-rodar
  uma migration já aplicada e comparar antes/depois.

---

## Task 1: Migration — schema, generalização do vínculo de compras, backfill

**Files:**
- Create: `supabase/migrations/<ts>_manutencao_completa.sql`
- Modify: `src/types/database.ts` (regenerar)

**Interfaces:**
- Produces: colunas `maintenance_items.priority/type/assigned_to`; tabela
  `maintenance_events`; coluna `shopping_items.maintenance_item_id`; RPC
  `add_shopping_item` com 11º parâmetro `p_maintenance_item_id uuid default
  null` e a regra de vínculo único; trigger
  `delete_maintenance_pending_items`.

- [ ] **Step 1: Escrever a migration**

```sql
create type public.maintenance_priority as enum ('baixa', 'media', 'alta');
create type public.maintenance_type as enum (
  'hidraulica', 'eletrica', 'climatizacao', 'estrutura',
  'eletrodomesticos', 'outros'
);

alter table public.maintenance_items
  add column priority    public.maintenance_priority not null default 'media',
  add column type        public.maintenance_type      not null default 'outros',
  add column assigned_to uuid references public.profiles(id) on delete set null;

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
select mi.home_id, mi.id, null, 'note_added', mi.notes, mi.created_at
from public.maintenance_items mi
where mi.notes is not null and btrim(mi.notes) <> ''
  and not exists (
    select 1 from public.maintenance_events me
    where me.item_id = mi.id and me.type = 'note_added' and me.detail = mi.notes
  );

-- Vínculo com compras.
alter table public.shopping_items
  add column maintenance_item_id uuid references public.maintenance_items(id) on delete set null;

create index shopping_items_maintenance_item_id_idx
  on public.shopping_items (maintenance_item_id);

grant update (maintenance_item_id) on public.shopping_items to authenticated;

-- add_shopping_item generalizado: vínculo único evento/manutenção por item.
-- Mesmo corpo de 20261124000001, com p_maintenance_item_id adicionado e a
-- regra "soma de outra origem desvincula" generalizada para os dois tipos.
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
  p_maintenance_item_id uuid default null
)
returns jsonb
-- ... corpo: mesma lógica de v_key/advisory lock/categoria/evento já existente,
-- MAIS validação do home de p_maintenance_item_id (vira null se de outra casa),
-- MAIS no ramo de soma (`found`): se v_existing já tem event_id OU
-- maintenance_item_id preenchido E diferente do novo vínculo sendo somado,
-- limpa os DOIS (`event_id = null, maintenance_item_id = null`) antes de
-- aplicar o novo. Na idempotência ("mesma origem pedindo de novo"), comparar
-- tanto v_event quanto v_maintenance contra os valores já gravados.
as $$ ... $$;

-- Limpeza ao excluir a ocorrência: só itens AINDA PENDENTES vinculados.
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
```

O corpo completo de `add_shopping_item` (a função inteira, não só o diff) está
em `supabase/migrations/20261124000001_shopping_event_link_fixes.sql` — a
implementação parte dali, generalizando `v_event`/`event_id` para também
cobrir `v_maintenance`/`maintenance_item_id` em paralelo, linha por linha.

- [ ] **Step 2: Aplicar no banco local**

Run: `npx supabase db push --local`
Expected: migration aplicada sem erro.

- [ ] **Step 3: Regenerar tipos**

Run: `npx supabase gen types typescript --local 2>/dev/null > src/types/database.ts`

- [ ] **Step 4: Verificar TypeScript**

Run: `npx tsc --noEmit`
Expected: sem erros novos.

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/<ts>_manutencao_completa.sql src/types/database.ts
git commit -m "feat(manutencao): schema completo — prioridade, tipo, responsável, histórico, vínculo com compras"
```

---

## Task 2: Lógica pura — labels, parsing de itens, e wrapper de compras

**Files:**
- Create: `src/features/manutencao/labels.ts`
- Create: `src/features/manutencao/labels.test.ts`
- Create: `src/features/manutencao/maintenance-items.ts`
- Create: `src/features/manutencao/maintenance-items.test.ts`

**Interfaces:**
- Consumes: `parseProductItems`, `EventItemInput`, `LinkedEventItem` de
  `src/features/events/event-items.ts` (já exportados, já genéricos —
  reutilizar diretamente, **não** mover/refatorar esse arquivo).
- Produces:
  - Em `labels.ts`: `export type MaintenanceType =
    Database["public"]["Enums"]["maintenance_type"];` e `export type
    MaintenanceEventType = Database["public"]["Enums"]["maintenance_event_type"];`
    — **definição única** dos dois aliases (mesmo padrão de `ShoppingUnit`
    em `src/features/shopping/suggest.ts` e de `NotificationType` na Frente
    1); toda outra task que precisar deles importa de `labels.ts`, nunca
    redeclara nem referencia `Database[...]` diretamente de novo.
  - `MAINTENANCE_PRIORITY_LABEL: Record<"baixa"|"media"|"alta", string>`
  - `MAINTENANCE_TYPE_LABEL: Record<MaintenanceType, string>` (6 valores do enum)
  - `MAINTENANCE_EVENT_LABEL(type: MaintenanceEventType, detail: string | null): { title: string; meta: string | null }`
    — formata cada tipo de evento para exibição na timeline (ex.:
    `status_changed` com `detail="em_andamento"` → `{ title: "Status alterado", meta: "Em andamento" }`).
  - `MAX_MAINTENANCE_ITEMS = 10` e `parseMaintenanceItems(raw)` — wrapper fino
    de `parseProductItems(raw, { max: 10, noun: "ocorrência" })`.
  - `type MaintenanceItemInput = EventItemInput` (alias — mesmo shape,
    reexportado para o resto do módulo não importar de `events`).
  - `type LinkedMaintenanceItem = LinkedEventItem` (alias, mesmo motivo).

Usadas por Task 4 (queries), Task 5 (actions) e Task 6/7 (UI).

- [ ] **Step 1: Escrever os testes de `labels.ts`**

```typescript
import { describe, expect, it } from "vitest";
import { MAINTENANCE_PRIORITY_LABEL, MAINTENANCE_TYPE_LABEL, MAINTENANCE_EVENT_LABEL } from "./labels";

describe("MAINTENANCE_PRIORITY_LABEL / MAINTENANCE_TYPE_LABEL", () => {
  it("tem rótulo para os 3 níveis de prioridade", () => {
    expect(Object.keys(MAINTENANCE_PRIORITY_LABEL)).toHaveLength(3);
  });
  it("tem rótulo para os 6 tipos", () => {
    expect(Object.keys(MAINTENANCE_TYPE_LABEL)).toHaveLength(6);
  });
});

describe("MAINTENANCE_EVENT_LABEL", () => {
  it("created não tem meta", () => {
    expect(MAINTENANCE_EVENT_LABEL("created", null)).toEqual({ title: "Ocorrência registrada", meta: null });
  });
  it("status_changed traduz o status para rótulo em PT-BR", () => {
    expect(MAINTENANCE_EVENT_LABEL("status_changed", "em_andamento")).toEqual({
      title: "Status alterado", meta: "Em andamento",
    });
  });
  it("assigned mostra o nome gravado no detail", () => {
    expect(MAINTENANCE_EVENT_LABEL("assigned", "Rafael")).toEqual({
      title: "Responsável definido", meta: "Rafael",
    });
  });
  it("note_added mostra o texto da nota", () => {
    expect(MAINTENANCE_EVENT_LABEL("note_added", "Encanador vem na terça")).toEqual({
      title: "Nota adicionada", meta: "Encanador vem na terça",
    });
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

Run: `npx vitest run src/features/manutencao/labels.test.ts`

- [ ] **Step 3: Implementar `labels.ts`**

`MaintenanceType`/`MaintenanceEventType` são definidos neste mesmo arquivo
(ver Produces acima) a partir de `Database["public"]["Enums"][...]`.
`MAINTENANCE_EVENT_LABEL` é um `switch` exaustivo sobre os 5 valores de
`MaintenanceEventType`; `status_changed`
usa um `Record<status, label>` interno (reaproveitar os rótulos já usados em
`maintenance-item-card.tsx` para os badges, se existirem — conferir antes de
inventar um novo).

- [ ] **Step 4: Rodar e confirmar sucesso**

- [ ] **Step 5: Escrever os testes de `maintenance-items.ts`**

```typescript
import { describe, expect, it } from "vitest";
import { parseMaintenanceItems, MAX_MAINTENANCE_ITEMS } from "./maintenance-items";

describe("parseMaintenanceItems", () => {
  it("vazio retorna lista vazia", () => {
    expect(parseMaintenanceItems(null)).toEqual({ ok: true, items: [] });
  });
  it("acima do limite retorna erro com o substantivo certo", () => {
    const many = JSON.stringify(
      Array.from({ length: MAX_MAINTENANCE_ITEMS + 1 }, (_, i) => ({
        name: `item${i}`, quantity: 1, unit: "un", category_id: null,
      })),
    );
    const result = parseMaintenanceItems(many);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain("ocorrência");
  });
});
```

- [ ] **Step 6: Rodar, confirmar falha, implementar, confirmar sucesso**

`parseMaintenanceItems` é um wrapper de uma linha chamando `parseProductItems`
(importado de `@/features/events/event-items`) com `{ max:
MAX_MAINTENANCE_ITEMS, noun: "ocorrência" }`.

- [ ] **Step 7: Commit**

```bash
git add src/features/manutencao/labels.ts src/features/manutencao/labels.test.ts src/features/manutencao/maintenance-items.ts src/features/manutencao/maintenance-items.test.ts
git commit -m "feat(manutencao): labels e parsing de itens vinculados"
```

---

## Task 3: Schemas Zod

**Files:**
- Modify: `src/features/manutencao/schemas.ts`
- Modify: `src/features/manutencao/schemas.test.ts`

**Interfaces:**
- Consumes: nada de outras tasks desta frente.
- Produces:
  - `createMaintenanceSchema` ganha `priority` (enum, default `"media"` se
    ausente), `type` (enum, default `"outros"`), `assigned_to` (uuid
    opcional) — e **perde** `notes` (não é mais aceito na criação).
  - `updateMaintenanceSchema` mesma mudança (ganha os 3 campos, perde `notes`).
  - `assignMaintenanceItemSchema = z.object({ id: z.uuid(), assigned_to: z.uuid().nullable() })`
  - `addMaintenanceNoteSchema = z.object({ id: z.uuid(), note: z.string().trim().min(1).max(2000) })`

Consumida por Task 5 (actions).

- [ ] **Step 1: Escrever os testes novos/atualizados**

```typescript
describe("createMaintenanceSchema", () => {
  it("aceita priority/type/assigned_to", () => {
    expect(createMaintenanceSchema.safeParse({
      title: "Vazamento", priority: "alta", type: "hidraulica",
      assigned_to: "00000000-0000-1000-8000-000000000001",
    }).success).toBe(true);
  });
  it("priority ausente vira media", () => {
    const parsed = createMaintenanceSchema.safeParse({ title: "Vazamento" });
    expect(parsed.success && parsed.data.priority).toBe("media");
  });
  it("não aceita mais notes", () => {
    // notes não faz parte do schema; se enviado, é ignorado pelo Zod (não gera erro,
    // mas também não aparece em parsed.data) — confirmar com .shape que a chave não existe.
    expect("notes" in createMaintenanceSchema.shape).toBe(false);
  });
});

describe("assignMaintenanceItemSchema", () => {
  it("aceita assigned_to null (desatribuir)", () => {
    expect(assignMaintenanceItemSchema.safeParse({
      id: "00000000-0000-1000-8000-000000000001", assigned_to: null,
    }).success).toBe(true);
  });
});

describe("addMaintenanceNoteSchema", () => {
  it("rejeita nota vazia", () => {
    expect(addMaintenanceNoteSchema.safeParse({
      id: "00000000-0000-1000-8000-000000000001", note: "  ",
    }).success).toBe(false);
  });
});
```

- [ ] **Step 2: Rodar e confirmar falha**

- [ ] **Step 3: Implementar**

Remover `notes` de `createMaintenanceSchema`/`updateMaintenanceSchema`;
adicionar os 3 campos novos com os defaults especificados.

- [ ] **Step 4: Rodar e confirmar sucesso**

- [ ] **Step 5: Commit**

```bash
git add src/features/manutencao/schemas.ts src/features/manutencao/schemas.test.ts
git commit -m "feat(manutencao): schemas com prioridade, tipo, responsável; remove notes da criação/edição"
```

---

## Task 4: Queries — itens com responsável, timeline, itens de compra vinculados

**Files:**
- Modify: `src/features/manutencao/queries.ts`

**Interfaces:**
- Consumes: `LinkedMaintenanceItem` (Task 2).
- Produces:
  ```typescript
  export type MaintenanceItem = {
    // campos já existentes +
    priority: "baixa" | "media" | "alta";
    type: Database["public"]["Enums"]["maintenance_type"];
    assigned_to: string | null;
    assigned_name: string | null; // join em profiles
  };
  export type MaintenanceEventRow = {
    id: string; type: Database["public"]["Enums"]["maintenance_event_type"];
    detail: string | null; actor_name: string | null; created_at: string;
  };
  export async function getMaintenanceItems(supabase, homeId): Promise<MaintenanceItem[]>; // já existe, estendido
  export async function getMaintenanceEvents(supabase, itemId): Promise<MaintenanceEventRow[]>;
  export async function getLinkedMaintenanceItems(supabase, itemId): Promise<LinkedMaintenanceItem[]>;
  ```
  Consumida por Task 6 (UI da lista), Task 7 (UI de detalhe/timeline).

- [ ] **Step 1: Estender `getMaintenanceItems`**

Adicionar `priority, type, assigned_to` ao `select`, mais join
`assigned:profiles(full_name)` (nome fica `assigned_name` no retorno —
aplicar `firstName` só na UI, a query devolve o nome completo).

- [ ] **Step 2: Implementar `getMaintenanceEvents`**

`select id, type, detail, created_at, actor:profiles(full_name) from
maintenance_events where item_id = :itemId order by created_at asc` —
ordem crescente (timeline lê de cima para baixo, mais antigo primeiro, como
o wireframe mostra "1, 2, 3...").

- [ ] **Step 3: Implementar `getLinkedMaintenanceItems`**

`select id, name, quantity, unit, is_purchased from shopping_items where
maintenance_item_id = :itemId` — mesmo shape de `LinkedEventItem`.

- [ ] **Step 4: Verificar TypeScript**

Run: `npx tsc --noEmit`

- [ ] **Step 5: Commit**

```bash
git add src/features/manutencao/queries.ts
git commit -m "feat(manutencao): queries de responsável, timeline e itens vinculados"
```

---

## Task 5: Actions — criar com vínculos, atribuir responsável, anotar, histórico automático

**Files:**
- Modify: `src/features/manutencao/actions.ts`
- Create: `src/features/manutencao/events.ts`

**Interfaces:**
- Consumes: `assignMaintenanceItemSchema`, `addMaintenanceNoteSchema` (Task 3);
  `parseMaintenanceItems` (Task 2); `MaintenanceEventType` (Task 2, de
  `labels.ts` — importar de lá, não redeclarar nem referenciar
  `Database[...]` direto); `addShoppingItem` (já existe, ganha
  `maintenanceItemId?: string | null` em `AddItemInput` — ver Step 1).
- Produces:
  ```typescript
  // events.ts
  export async function logMaintenanceEvent(
    supabase, args: { homeId: string; itemId: string; actorId: string | null;
      type: MaintenanceEventType; detail?: string | null },
  ): Promise<void>; // nunca lança — mesmo princípio de createNotification/trackEvent

  // actions.ts (novas, além das 5 já existentes)
  export async function assignMaintenanceItem(_: FormState, fd): Promise<FormState>;
  export async function addMaintenanceNote(_: FormState, fd): Promise<FormState>;

  // helper de vínculo com compras, paralelo a addEventItems
  export async function addMaintenanceItems(
    supabase, args: { homeId: string; maintenanceItemId: string; title: string;
      items: MaintenanceItemInput[]; canManageShopping: boolean },
  ): Promise<Array<{ name: string; result: AddItemResult }>>;
  ```
  Consumida por Task 6 (form de criação) e Task 7 (tela de detalhe).

- [ ] **Step 1: Estender `AddItemInput`/`addShoppingItem`**

Em `src/features/shopping/add-item.ts`: adicionar `maintenanceItemId?: string
| null` a `AddItemInput`, e no corpo de `addShoppingItem`, mesmo padrão de
`p_event_id` — só inclui `p_maintenance_item_id` nos args quando
`input.maintenanceItemId` está presente.

- [ ] **Step 2: Implementar `addMaintenanceItems` em `src/features/manutencao/actions.ts`**

Cópia estrutural de `addEventItems` (`src/features/events/save-items.ts`):
mesmo laço sequencial, mesma mensagem de erro `forbidden`, `notes` do item de
compra vira `` `Para: ${title}`.slice(0, 200) ``. **Não envia `mission`** —
`shopping_items.mission` tem CHECK constraint no banco restrita a
`'abastecimento'|'reposicao'|'ocasioes'` (`20261123000004_shopping_v3.sql`);
adicionar um 4º valor alteraria uma constraint compartilhada com Compras,
fora do escopo desta frente. O vínculo real é `maintenance_item_id`, não
`mission` — item fica sem missão (`null`), igual a qualquer item de compra
"solto".

- [ ] **Step 3: Implementar `logMaintenanceEvent` em `events.ts`**

`insert into maintenance_events (home_id, item_id, actor_id, type, detail)` —
`try/catch` que só loga (`console.error`) e nunca lança, mesmo princípio de
`trackEvent`/`createNotification`.

- [ ] **Step 4: Atualizar `createMaintenanceItem`**

Grava `priority`/`type`/`assigned_to` no insert (sem `notes`); chama
`logMaintenanceEvent({ type: "created", detail: null })`; se `items` (JSON de
compras) vier no FormData, chama `addMaintenanceItems` depois do insert;
mantém a chamada existente de `createNotification({ type:
"maintenance_registered", ... })` exatamente como está.

- [ ] **Step 5: Implementar `assignMaintenanceItem`**

Lê o `assigned_to` atual antes de atualizar (para decidir
`assigned`/`unassigned`); atualiza `maintenance_items.assigned_to`; grava
evento com `detail` = nome completo do novo responsável (busca
`profiles.full_name` pelo novo `assigned_to`) ou `null` se desatribuindo.
Chama `revalidatePath("/manutencao")` ao final — mesmo padrão das actions já
existentes neste arquivo (`createMaintenanceItem`, `updateMaintenanceStatus`
já fazem isso). Revalidar a rota de detalhe (`/manutencao/[id]`) fica para a
Task 7, que cria essa rota — ela volta a este arquivo para adicionar essa
chamada quando a rota existir.

- [ ] **Step 6: Implementar `addMaintenanceNote`**

Insere evento `note_added` com `detail = note` — **não** grava mais em
`maintenance_items.notes` (coluna congelada, só histórico antigo). Chama
`revalidatePath("/manutencao")` ao final, mesmo padrão do Step 5 (a
revalidação da rota de detalhe fica para a Task 7, pelo mesmo motivo).

- [ ] **Step 7: Atualizar `updateMaintenanceStatus`**

Depois do update bem-sucedido, grava evento `status_changed` com `detail` =
novo status (string crua, ex. `"em_andamento"` — `MAINTENANCE_EVENT_LABEL`
traduz na leitura).

- [ ] **Step 8: Verificar TypeScript e suíte Vitest completa**

Run: `npx tsc --noEmit && npx vitest run --no-coverage`

- [ ] **Step 9: Commit**

```bash
git add src/features/manutencao/actions.ts src/features/manutencao/events.ts src/features/shopping/add-item.ts
git commit -m "feat(manutencao): actions de atribuir/anotar/vincular compras e histórico automático"
```

---

## Task 6: UI — formulário de criação com prioridade/tipo/responsável/compras

**Files:**
- Modify: `src/features/manutencao/components/add-maintenance-form.tsx`
- Create: `src/features/manutencao/components/maintenance-items-field.tsx`
- Modify: `src/app/(app)/manutencao/page.tsx` (passar `members` para o form)

**Interfaces:**
- Consumes: `MAINTENANCE_PRIORITY_LABEL`, `MAINTENANCE_TYPE_LABEL` (Task 2);
  `createMaintenanceItem` (Task 5, já atualizada).
- Produces: nada consumido por outras tasks.

- [ ] **Step 1: Criar `MaintenanceItemsField`**

Cópia estrutural de `src/features/events/components/event-items-field.tsx`,
trocando: import de `MAX_MAINTENANCE_ITEMS`/`MaintenanceItemInput` (Task 2) no
lugar de `MAX_EVENT_ITEMS`/`EventItemInput`; textos ("Itens / Compras
necessárias" → mantém; "Entram na lista de compras quando você salvar o
evento" → "...quando você registrar a ocorrência"); `aria-label` do campo de
nome ("Produto do evento" → "Produto da manutenção"). Resto do componente
(merge de itens, autocomplete, remoção) idêntico — é intencionalmente uma
cópia, não uma generalização (ver spec, Approaches/Builder's Calls).

- [ ] **Step 2: Adicionar campos ao formulário de criação**

Seletor segmentado de prioridade (3 botões, como o wireframe — reaproveitar o
padrão de segmented control já usado em algum formulário do app, ex. o
seletor de rotina do onboarding, se existir um componente compartilhado;
senão 3 botões simples), `<select>` de tipo com as 6 opções de
`MAINTENANCE_TYPE_LABEL`, `<select>` de responsável (opção vazia = "Ninguém
definido" + lista de membros da casa — mesmo padrão de
`edit-occurrence-sheet.tsx:265-277`), e `<MaintenanceItemsField />` dentro de
uma seção expansível "Precisa comprar alguma peça?".

- [ ] **Step 3: Passar `members` da página para o form**

Em `/manutencao/page.tsx`, buscar os membros da casa (reaproveitar
`getHomeMembers` de `@/features/members/queries`, já usado em outras páginas)
e passar para `AddMaintenanceForm`.

- [ ] **Step 4: Verificar TypeScript e suíte Vitest completa**

- [ ] **Step 5: Commit**

```bash
git add src/features/manutencao/components/add-maintenance-form.tsx src/features/manutencao/components/maintenance-items-field.tsx src/app/\(app\)/manutencao/page.tsx
git commit -m "feat(manutencao): formulário com prioridade, tipo, responsável e vínculo de compras"
```

---

## Task 7: UI — tela de detalhe com timeline e necessidades relacionadas

**Files:**
- Create: `src/app/(app)/manutencao/[id]/page.tsx`
- Create: `src/features/manutencao/components/maintenance-timeline.tsx`
- Create: `src/features/manutencao/components/assign-maintenance-form.tsx`
- Create: `src/features/manutencao/components/add-note-form.tsx`

**Interfaces:**
- Consumes: `getMaintenanceEvents`, `getLinkedMaintenanceItems` (Task 4);
  `assignMaintenanceItem`, `addMaintenanceNote` (Task 5);
  `MAINTENANCE_EVENT_LABEL` (Task 2).
- Produces: nada consumido por outras tasks.

- [ ] **Step 1: Implementar `/manutencao/[id]/page.tsx`**

Server component: `requireUser()` → resolve `homeId` → busca o item (404/
redirect se não existir ou for de outra casa — RLS já garante isolamento,
tratar `null` do `maybeSingle()`), `getMaintenanceEvents`,
`getLinkedMaintenanceItems`, membros da casa (para o form de atribuir) em
paralelo. Renderiza: badge de status, bloco "Responsabilidade" (nome atual +
`AssignMaintenanceForm`), `MaintenanceTimeline`, seção "Necessidades
relacionadas" (lista os itens vinculados, link para `/compras`), `AddNoteForm`.

- [ ] **Step 2: Implementar `MaintenanceTimeline`**

Lista numerada (`1.`, `2.`, ...) usando `MAINTENANCE_EVENT_LABEL(type,
detail)` por linha + data formatada em PT-BR (reaproveitar o formatador já
usado em `rotina-format.ts` ou o criado na Frente 1 em
`group-by-day.ts`/`display.ts`, se fizer sentido — conferir antes de
escrever um terceiro formatador de data PT-BR no projeto).

- [ ] **Step 3: Implementar `AssignMaintenanceForm` e `AddNoteForm`**

Ambos formulários simples de um campo + submit, chamando
`assignMaintenanceItem`/`addMaintenanceNote` via `useActionState`, com
`revalidatePath` da própria página de detalhe (adicionar nas actions da Task
5 se ainda não tiver).

- [ ] **Step 4: Verificar TypeScript e suíte Vitest completa**

- [ ] **Step 5: Commit**

```bash
git add src/app/\(app\)/manutencao/\[id\]/page.tsx src/features/manutencao/components/maintenance-timeline.tsx src/features/manutencao/components/assign-maintenance-form.tsx src/features/manutencao/components/add-note-form.tsx
git commit -m "feat(manutencao): tela de detalhe com timeline, responsável e necessidades relacionadas"
```

---

## Task 8: UI — tela principal com "Precisa de atenção" e grid "Áreas da casa"

**Files:**
- Modify: `src/app/(app)/manutencao/page.tsx`
- Modify: `src/features/manutencao/components/maintenance-list.tsx`
- Modify: `src/features/manutencao/components/maintenance-item-card.tsx`

**Interfaces:**
- Consumes: `MaintenanceItem` estendido (Task 4); `MAINTENANCE_TYPE_LABEL`,
  `MAINTENANCE_PRIORITY_LABEL` (Task 2).
- Produces: nada consumido por outras tasks (última task de UI).

**Atenção:** `src/app/(app)/manutencao/page.tsx` já foi modificado pela Task 6
(passa `members` para o formulário de criação). Esta task **adiciona** a
seção "Precisa de atenção" e o grid ao que já está lá — não reescrever o
arquivo do zero nem remover a busca de `members` já existente.

- [ ] **Step 1: Seção "Precisa de atenção"**

Filtra `items` por `status === "pendente"` (nunca `em_andamento` — ver Global
Constraints), ordenado por prioridade (alta primeiro). Cada card: título,
badge de prioridade, cômodo, data, nome do responsável (link para
`/manutencao/[id]`).

- [ ] **Step 2: Grid "Áreas da casa"**

6 células (uma por valor de `MAINTENANCE_TYPE_LABEL`), cada uma com a
contagem de itens daquele `type` (qualquer status — o wireframe não
distingue). Computar client-side a partir de `items` já carregado (sem query
nova) ou agregar no servidor — decisão do builder, não muda o resultado.

- [ ] **Step 3: Atualizar `maintenance-item-card.tsx`**

Exibir badge de prioridade e nome do responsável (se houver) no card
existente, sem remover nada do que já mostra.

- [ ] **Step 4: Teste do Review Focus — "Precisa de atenção" exclui em_andamento**

```typescript
// src/features/manutencao/attention.test.ts (ou onde a função de filtro viver)
import { describe, expect, it } from "vitest";
import { filterNeedsAttention } from "./attention"; // nome exato fica a critério do builder

describe("filterNeedsAttention", () => {
  it("inclui pendente, exclui em_andamento", () => {
    const items = [
      { id: "1", status: "pendente" },
      { id: "2", status: "em_andamento" },
    ] as any[];
    expect(filterNeedsAttention(items).map((i) => i.id)).toEqual(["1"]);
  });
});
```

Extrair a lógica de filtro para uma função pura testável (não só JSX inline)
é o que esse teste exige — se o builder preferir inline, precisa justificar
por que não extrair quebra algo, já que o Review Focus pede exatamente essa
cobertura.

- [ ] **Step 5: Verificar TypeScript e suíte Vitest completa**

- [ ] **Step 6: Commit**

```bash
git add src/app/\(app\)/manutencao/page.tsx src/features/manutencao/components/maintenance-list.tsx src/features/manutencao/components/maintenance-item-card.tsx src/features/manutencao/attention.ts src/features/manutencao/attention.test.ts
git commit -m "feat(manutencao): tela principal com Precisa de atenção e grid de áreas da casa"
```

---

## Task 9: Testes Playwright — vínculo com compras, timeline, vínculo único

**Files:**
- Modify: `tests/e2e/manutencao.spec.ts` (ou criar
  `tests/e2e/manutencao-completa.spec.ts` — decisão do builder, mas preferir
  estender o arquivo existente se a suite não ficar excessivamente longa)

**Interfaces:**
- Consumes: `ensureConfirmedUser`/`createTestAdminClient` (já usados por
  `notificacoes.spec.ts`, mesmo padrão).
- Produces: nada consumido por outra task.

- [ ] **Step 1: Teste — criar ocorrência com prioridade/tipo/responsável**

Preenche o formulário completo, confirma que o card exibe prioridade e
responsável corretamente.

- [ ] **Step 2: Teste — timeline mostra created, assigned, status_changed, note_added em ordem**

Cria ocorrência (sem responsável) → atribui alguém → muda status para "Em
andamento" → adiciona uma nota → abre `/manutencao/[id]` → confirma as 4
linhas na ordem certa com os textos certos.

- [ ] **Step 3: Teste — vínculo com compras aparece em /compras e some ao excluir (só se pendente)**

Cria ocorrência com 1 item vinculado → confirma que aparece em `/compras` →
exclui a ocorrência → confirma que o item pendente sumiu de `/compras`.
Variante: marca o item como comprado antes de excluir → confirma que ele
**continua** em `/compras` (histórico) depois da exclusão.

- [ ] **Step 4: Teste — vínculo único entre evento e manutenção, nos dois sentidos (Review Focus)**

Dois cenários no mesmo teste (ou dois testes separados — critério do
builder), cobrindo as duas direções que a generalização da Task 1 precisa
acertar:
- **Evento → manutenção:** cria um evento com um item de compras vinculado →
  cria uma ocorrência de manutenção pedindo o MESMO item (mesmo nome/unidade,
  soma quantidade) → confirma via `createTestAdminClient` que o item tem
  `maintenance_item_id` preenchido e `event_id` nulo.
- **Manutenção → evento:** cria uma ocorrência de manutenção com um item
  vinculado → cria um evento pedindo o MESMO item → confirma que agora
  `event_id` está preenchido e `maintenance_item_id` ficou nulo.

Testar só um sentido não prova a generalização — é exatamente o risco
marcado no Review Focus do cabeçalho deste plano.

- [ ] **Step 5: Teste — "Precisa de atenção" não mostra item em_andamento**

Cria 2 ocorrências, marca uma como "Em andamento" → `/manutencao` mostra só
a pendente na seção "Precisa de atenção".

- [ ] **Step 6: Rodar a suíte e2e**

Run: `npx playwright test tests/e2e/manutencao.spec.ts --workers=4` (ajustar
o nome do arquivo conforme a decisão do Step 1 desta task).
Expected: todos os testes passam.

- [ ] **Step 7: Commit**

```bash
git add tests/e2e/manutencao.spec.ts
git commit -m "test(manutencao): e2e cobrindo timeline, vínculo de compras e vínculo único evento/manutenção"
```

---

## Task 10: Migration de produção e verificação final

**Files:** nenhum arquivo novo — só comandos.

- [ ] **Step 1: Rodar toda a suíte Vitest**

Run: `npx vitest run --no-coverage`
Expected: 100% passando.

- [ ] **Step 2: Rodar toda a suíte Playwright**

Run: `npx playwright test`
Expected: 100% passando.

- [ ] **Step 3: Parar e confirmar com o usuário antes de aplicar a migration em produção**

Efeito em banco compartilhado — mesmo padrão seguido na Frente 1. Antes de
rodar, conferir `npx supabase migration list --remote` contra o histórico
local (a Frente 1 encontrou divergência por trabalho concorrente de outra
sessão — repetir essa checagem antes de aplicar às cegas).

- [ ] **Step 4: Aplicar a migration em produção**

Run: `npx supabase db push --remote --yes`

- [ ] **Step 5: Push para o repositório remoto**

Run: `git push`
