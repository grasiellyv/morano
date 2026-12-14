# Parte B — Evento ↔ Compras e Membros unificado — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ligar eventos à lista de compras (itens vinculados, apagados junto com o evento se ainda pendentes) e reunir Moradores, Convites pendentes e Histórico de convites numa única página com seções que abrem e fecham.

**Architecture:** B1 adiciona `shopping_items.event_id`, estende a RPC atômica `add_shopping_item` e um gatilho de exclusão; o formulário do evento reaproveita o `ProductAutocomplete` da Parte A e as server actions de evento chamam `addShoppingItem` depois de salvar o evento. B2 extrai o `Collapsible` da Rotina para um componente compartilhado e monta `/casa/membros` com três seções; as rotas antigas viram redirects.

**Tech Stack:** Next.js 16.4 (server actions), React 19.3, Supabase (Postgres, RLS, RPC, pgTAP), Tailwind 4, Vitest + Testing Library.

**Spec:** PDF "MORANO — Especificação de Ajustes e Melhorias" §2.2 e §5.1 + decisões de 2026-11-23 em `docs/superpowers/plans/2026-11-23-ajustes-ui-ux-especificacao.md` (Parte B).

**Branch:** `feat/evento-compras-membros`, criada a partir de `feat/ajustes-ui-especificacao` (PR #3 ainda aberto: B2 usa o `PageHeader` da Task 4 e B1 usa o `ProductAutocomplete` da Task 7). Depois do merge do #3, retargetar o PR para `main`.

## Global Constraints

- Itens de evento entram com `mission: "ocasioes"`; rótulo exibido: `"Vinculado a: <título do evento>"`.
- Máximo de **20 itens** por salvamento do evento.
- Excluir evento apaga os itens **pendentes** vinculados; os **comprados** ficam e perdem o vínculo (`on delete set null`).
- Aviso no diálogo de exclusão: `"Os N itens pendentes deste evento saem da lista de compras."` (singular com N=1: `"O 1 item pendente deste evento sai da lista de compras."`); sem pendentes, o texto atual.
- Membros: seções **Moradores** (aberta), **Convites pendentes** e **Histórico de convites** (fechadas por padrão); histórico inclui `accepted`, `revoked` e `expired` (e `pending` vencido exibido como "Expirado"); limite 20.
- Só dono/admin vê Convites e Histórico (RLS `home_invites_select_admin` já impõe).
- Redirects: `/casa/membros/convidar` → `/casa/membros?secao=convites&novo=1`; `/casa/membros/convites` → `/casa/membros?secao=convites`. "Voltar" → `/casa`.
- Ícones só `lucide-react` (traço 1.75); ações de adicionar em verde `--add`; textos em pt-BR.
- Migrations nunca editam migrations antigas; nome `YYYYMMDDHHMMSS_*.sql`, posterior a `20261123000014`.
- Antes de cada commit: `npx vitest run`, `npx tsc --noEmit`, e `npx eslint` nos arquivos tocados.

## Decisões (aprovadas em 2026-11-23)

- **D1 — Soma com item que já existe.** Se o evento pede "Leite" e já há "Leite" pendente (de outro uso), a RPC **soma a quantidade e NÃO vincula** o item ao evento. Motivo: se vinculasse, excluir o evento apagaria um item que a pessoa pôs na lista por outro motivo. Custo: o selo "Vinculado a" não aparece nesse item, e a mensagem de salvamento diz "Leite já estava na lista: quantidade somada". (O texto da Parte B1 anterior propunha `coalesce(event_id, p_event_id)`; esta decisão o substitui.)
- **D2 — Edição do evento remove itens vinculados.** No modo edição, cada item vinculado **pendente** tem botão "Remover", que o apaga do evento **e da lista de Compras** (confirmação antes). Itens já **comprados** aparecem só para leitura (são histórico). Quem pode gerenciar eventos mas não Compras vê o botão desabilitado com a dica "Sem permissão para Compras". Também é possível adicionar novos itens.
- **D3 — Migration retrocompatível.** `p_event_id uuid default null` (último parâmetro), função antiga de 9 argumentos removida na mesma migration. Assim, **migration primeiro, deploy depois** funciona: o frontend antigo, que manda 9 argumentos, cai na função nova com `p_event_id = null`. O contrário (deploy antes da migration) **não** funciona — o frontend novo manda `p_event_id` e a função antiga não o conhece — então a ordem continua sendo: aplicar a migration no Supabase de produção, depois fazer o deploy.

## Review Focus

1. **Membro sem permissão de Compras exclui evento com itens** — a exclusão funciona e os pendentes saem (gatilho `security definer`). → pgTAP em B1.1.
2. **Item comprado de evento excluído** — fica no histórico, sem vínculo, sem erro. → pgTAP em B1.1.
3. **Falha parcial ao salvar** — evento salvo e 1 item sem permissão/unidade conflitante: mensagem lista o que não entrou, sem apagar o evento. → teste em B1.3.
4. **Convite pendente vencido** — aparece em "Histórico" como Expirado, não em "pendentes" aceitando revogar. → teste em B2.1.
5. **Remover item vinculado já comprado ou sem permissão de Compras** — não apaga histórico; botão desabilitado/erro claro. → teste em B1.5.
6. **Usuário comum abre `?secao=convites`** — cai em Moradores sem erro nem dados de convites. → teste em B2.3.

---

# B1 — Vínculo Evento ↔ Compras

### Task B1.1: Migration — coluna, RPC e gatilho de exclusão

**Files:**
- Create: `supabase/migrations/20261124000000_shopping_event_link.sql`
- Create: `supabase/tests/06_event_shopping.test.sql` (plano de testes próprio; seguir o cabeçalho e os helpers de `04_shopping_attachments.test.sql`)
- Modify: `src/types/database.ts` (regenerar com `npm run db:types`; sem Supabase local, editar à mão `shopping_items` Row/Insert/Update e `add_shopping_item` Args)

**Interfaces:**
- Produces: coluna `shopping_items.event_id uuid null references public.events(id) on delete set null`; função `public.add_shopping_item(p_home_id uuid, p_name text, p_category_id uuid, p_quantity numeric, p_unit public.shopping_unit, p_notes text, p_room_id uuid, p_mission text, p_priority text, p_event_id uuid default null)` retornando o mesmo jsonb de antes (`inserted` | `merged` | `conflict`).

- [ ] **Step 1: Write the failing pgTAP test** (`06_event_shopping.test.sql`) com os casos: (a) `add_shopping_item(..., p_event_id)` insere linha com `event_id`; (b) segunda chamada do mesmo nome sem vínculo prévio soma e **não** altera `event_id` (D1); (c) evento com 1 item pendente e 1 comprado: `delete from events` → pendente some, comprado fica com `event_id is null`; (d) usuário com `can_manage_events` e **sem** `can_manage_shopping` consegue excluir o evento e os pendentes saem; (e) `p_event_id` de evento de **outra casa** é ignorado (vira `null`) em vez de vincular; (f) **retrocompatibilidade:** chamada com os 9 argumentos antigos (sem `p_event_id`) funciona e insere com `event_id is null`; só existe **uma** função `add_shopping_item` (consulta a `pg_proc` retorna 1 linha).
- [ ] **Step 2: Run** `npm run db:test` — Expected: FAIL (função de 10 argumentos não existe).
- [ ] **Step 3: Implement a migration:** `alter table … add column event_id …` + índice em `(event_id)`; `grant insert (event_id) on public.shopping_items to authenticated` (os grants da tabela são por coluna — ver `20261123000003_shopping_items_grants.sql`); `drop function` da assinatura de 9 argumentos e `create function` de 10 (corpo = o de `20261123000014_shopping_atomic_add_share_perms.sql:72-160`, mais: valida `p_event_id` contra `events.home_id = p_home_id`, grava `event_id` só no `insert`, nunca no ramo `merged`); refazer `revoke/grant execute`; função `public.delete_event_pending_items()` `security definer`, `set search_path = ''`, `delete from public.shopping_items where event_id = old.id and not is_purchased`, com `revoke all … from public, anon, authenticated`; gatilho `before delete on public.events for each row`.
- [ ] **Step 4: Run** `npm run db:reset && npm run db:test` — Expected: PASS, incluindo as suítes 01–05.
- [ ] **Step 5: Commit** `feat(db): vínculo evento ↔ itens de compras e limpeza ao excluir evento`

---

### Task B1.2: Código de compras conhece o evento (RPC, query, selo)

**Files:**
- Modify: `src/features/shopping/add-item.ts` (campo `eventId`, argumento `p_event_id`)
- Modify: `src/features/shopping/queries.ts` (`ShoppingItem.event: { id: string; title: string } | null`; select `event:events(id, title)`)
- Modify: `src/features/shopping/components/shopping-item-row.tsx:190-200` (selo)
- Test: `src/features/shopping/add-item.test.ts` (novo), `src/features/shopping/components/shopping-item-row.test.tsx` (novo)

**Interfaces:**
- Consumes: função da Task B1.1.
- Produces: `AddItemInput` ganha `eventId?: string | null`; `addShoppingItem(supabase, input)` envia `p_event_id: input.eventId ?? null`; `ShoppingItem.event`.

- [ ] **Step 1: Write the failing tests** — `add-item.test.ts`: com `supabase = { rpc: vi.fn().mockResolvedValue({ data: { result: "inserted" }, error: null }) }`, `addShoppingItem(supabase, { homeId: "h", name: "Leite", quantity: 1, unit: "un", eventId: "e1" })` chama `rpc("add_shopping_item", expect.objectContaining({ p_event_id: "e1" }))`; sem `eventId`, `p_event_id` é `null`. `shopping-item-row.test.tsx` (mockar `@/features/shopping/actions`): item com `event: { id: "e1", title: "Visita Teste" }` mostra texto `Visita Teste` e `aria-label="Vinculado a: Visita Teste"`; item com `event: null` não mostra nenhum selo.
- [ ] **Step 2: Run** `npx vitest run src/features/shopping` — Expected: FAIL.
- [ ] **Step 3: Implement** — selo com ícone `CalendarDays` (traço 1.75) ao lado dos selos de missão/urgência; manter o `ShoppingItem` consumido por `inicio/page.tsx` e `compras/page.tsx` compilando (`npx tsc --noEmit`).
- [ ] **Step 4: Run** os testes — Expected: PASS.
- [ ] **Step 5: Commit** `feat(compras): itens vinculados a evento com selo`

---

### Task B1.3: Salvar evento com itens (schema + actions)

**Files:**
- Modify: `src/features/events/schemas.ts`
- Create: `src/features/events/event-items.ts`, `src/features/events/event-items.test.ts`
- Modify: `src/features/events/actions.ts` (`createEvent`, `updateEvent`)

**Interfaces:**
- Consumes: `addShoppingItem`, `AddItemResult`, `mergedMessage`, `conflictMessage` de `src/features/shopping/add-item.ts`.
- Produces:
  - `type EventItemInput = { name: string; quantity: number; unit: ShoppingUnit; category_id: string | null }`
  - `parseEventItems(raw: string | null | undefined): { ok: true; items: EventItemInput[] } | { ok: false; message: string }` — JSON inválido, item sem nome ou mais de 20 itens → `ok: false`; vazio/ausente → `{ ok: true, items: [] }`; nomes duplicados (normalizados) são fundidos somando quantidade quando a unidade é igual.
  - `summarizeEventItemResults(title: string, results: Array<{ name: string; result: AddItemResult }>): string` — mensagem final: `"Evento criado."`/`"Evento atualizado."` + frase por falha.

- [ ] **Step 1: Write the failing tests** (`event-items.test.ts`):
```ts
it("vazio vira lista vazia", () => expect(parseEventItems("")).toEqual({ ok: true, items: [] }));
it("rejeita mais de 20 itens", () => {
  const raw = JSON.stringify(Array.from({ length: 21 }, (_, i) => ({ name: `Item ${i}`, quantity: 1, unit: "un", category_id: null })));
  expect(parseEventItems(raw)).toEqual({ ok: false, message: "No máximo 20 itens por evento." });
});
it("rejeita JSON inválido e item sem nome", () => {
  expect(parseEventItems("{x").ok).toBe(false);
  expect(parseEventItems(JSON.stringify([{ name: " ", quantity: 1, unit: "un", category_id: null }])).ok).toBe(false);
});
it("funde nomes repetidos de mesma unidade", () => {
  const r = parseEventItems(JSON.stringify([
    { name: "Leite", quantity: 1, unit: "l", category_id: null }, { name: "leite ", quantity: 2, unit: "l", category_id: null },
  ]));
  expect(r).toEqual({ ok: true, items: [{ name: "Leite", quantity: 3, unit: "l", category_id: null }] });
});
it("falha parcial: evento salvo e itens que não entraram listados", () => {
  const msg = summarizeEventItemResults("Visita Teste", [
    { name: "Leite", result: { result: "inserted" } },
    { name: "Café", result: { result: "error", forbidden: true } },
    { name: "Pão", result: { result: "conflict", name: "Pão", quantity: 2, unit: "pacote" } },
  ]);
  expect(msg).toContain("Evento criado.");
  expect(msg).toContain("Café");
  expect(msg).toContain("sem permissão para Compras");
  expect(msg).toContain("Pão");
});
it("tudo certo não acrescenta aviso", () =>
  expect(summarizeEventItemResults("X", [{ name: "Leite", result: { result: "inserted" } }])).toBe("Evento criado."));
```
(`summarizeEventItemResults` recebe o verbo via parâmetro extra `verb: "criado" | "atualizado"` se o implementador preferir; os testes acima então passam `"criado"`.)
- [ ] **Step 2: Run** `npx vitest run src/features/events` — Expected: FAIL.
- [ ] **Step 3: Implement** `event-items.ts` (zod para validar cada item). Em `createEvent`/`updateEvent`: ler `items` do `FormData` com `parseEventItems`; `ok: false` → `{ status: "error", fieldErrors: { items: message } }` **antes** de gravar o evento; gravar o evento com `.select("id").single()` (create) ou usar `parsed.data.id` (update); para cada item chamar `addShoppingItem(supabase, { homeId, name, categoryId, quantity, unit, mission: "ocasioes", eventId, notes: \`Para: ${title}\`.slice(0, 200) })`; só chamar se o membro tiver permissão de Compras (`getMemberPermissions` → `bypass || can_manage_shopping`), senão listar todos como "sem permissão para Compras" sem tentar; `revalidatePath("/compras")` quando houver itens; mensagem final via `summarizeEventItemResults`.
- [ ] **Step 4: Run** `npx vitest run src/features/events && npx tsc --noEmit` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(eventos): salvar itens de compras junto com o evento`

---

### Task B1.4: Formulário do evento — seção "Itens / Compras necessárias" e aviso de exclusão

**Files:**
- Create: `src/features/events/components/event-items-field.tsx`, `src/features/events/components/event-items-field.test.tsx`
- Modify: `src/features/events/components/event-form.tsx` (seção antes da Descrição; descrição do `ConfirmDialog` de exclusão)
- Modify: `src/features/events/queries.ts` (`getEventShoppingItems`)
- Modify: `src/features/tasks/components/task-list.tsx` (props `productSources`, `eventItems`) e `src/app/(app)/rotina/page.tsx` (buscar fontes e itens vinculados no `Promise.all`)

**Interfaces:**
- Consumes: `ProductAutocomplete`, `SuggestionSources`, `ProductSuggestion` (Parte A, Task 7); `EventItemInput` (B1.3).
- Produces:
  - `getEventShoppingItems(supabase: SupabaseClient<Database>, eventIds: string[]): Promise<Record<string, Array<{ id: string; name: string; quantity: number; unit: string; is_purchased: boolean }>>>` (vazio → `{}`; erro → `{}`)
  - `<EventItemsField sources: SuggestionSources; linked?: Array<{ id: string; name: string; quantity: number; unit: string; is_purchased: boolean }>; removeAction?: (_: FormState, fd: FormData) => Promise<FormState>; canRemove?: boolean; disabledReason?: string />` — escreve `<input type="hidden" name="items" value={JSON} />` com os itens novos; a lista `linked` e o botão "Remover" ficam na Task B1.5.
  - `EventForm` ganha props `productSources?: SuggestionSources` e `linkedItems?: …` (omitidas = sem a seção).
  - `pendingCountText(n: number): string | null` exportado de `event-form.tsx` (ou de um módulo puro ao lado): `null` para 0; senão a frase da Global Constraints.

- [ ] **Step 1: Write the failing tests** — `event-items-field.test.tsx`: digitar `lei` e escolher "Leite" adiciona chip "Leite 1 l" e o hidden `items` contém `[{"name":"Leite","quantity":1,"unit":"l","category_id":"cat-ali"}]`; botão "Remover Leite" tira o chip e o hidden volta a `[]`; adicionar o mesmo nome duas vezes mostra um chip só (soma na action); com `linked` mostra "Já na lista" com cada nome e link `/compras` (a remoção é da B1.5); mais de 20 itens desabilita o campo com a mensagem "No máximo 20 itens por evento.". Teste puro: `pendingCountText(0) === null`, `pendingCountText(1)` e `pendingCountText(3)` conforme a Global Constraints.
- [ ] **Step 2: Run** `npx vitest run src/features/events` — Expected: FAIL.
- [ ] **Step 3: Implement** o campo (cartão com título "Itens / Compras necessárias", dica "Entram na lista de compras ao salvar o evento", `ProductAutocomplete`, quantidade e unidade como no `AddItemForm`, botão "Adicionar" em verde `--add`, chips removíveis); no `EventForm`, descrição da exclusão: `` `Excluir o evento "${title}"?` `` + (`pendingCountText(pendentes)` quando houver). Na página da Rotina, `getEventShoppingItems(supabase, weekEvents.map(e => e.id))` e fontes (mesmo trio de leituras da Task 8: categorias, itens atuais, histórico) — tudo dentro do `Promise.all` existente, sem round-trip novo.
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(eventos): seção Itens / Compras necessárias e aviso ao excluir`

### Task B1.5: Remover item vinculado na edição do evento

**Files:**
- Create: `src/features/events/actions-items.ts`, `src/features/events/actions-items.test.ts`
- Modify: `src/features/events/components/event-items-field.tsx` (botão "Remover" nos itens `linked`), `src/features/events/components/event-items-field.test.tsx`
- Modify: `src/features/events/components/event-form.tsx` (passar `removeAction`/`canRemove`), `src/features/tasks/components/task-list.tsx` e `src/app/(app)/rotina/page.tsx` (`canRemoveEventItems` = `bypass || can_manage_shopping`)

**Interfaces:**
- Consumes: `getMemberPermissions`; tabela `shopping_items` com `event_id` (B1.1); `EventItemsField` (B1.4).
- Produces:
  - `removeEventItem(_: FormState, fd: FormData): Promise<FormState>` (server action; campo `id` = id do item) — apaga `shopping_items` com `id`, `home_id` da casa atual, `event_id is not null` e `is_purchased = false`; zero linhas apagadas → `{ status: "error", message: "Item não encontrado ou já comprado." }`; sem permissão de Compras → `{ status: "error", message: "Sem permissão para Compras." }`; sucesso → `{ status: "success", message: "Item removido da lista de compras." }` e `revalidatePath("/compras")`, `/rotina`.
  - `removeEventItemSchema = z.object({ id: z.string().uuid() })` em `src/features/events/schemas.ts`.

- [ ] **Step 1: Write the failing tests** — `actions-items.test.ts`: `removeEventItemSchema.safeParse({ id: "x" }).success === false` e UUID válido passa. `event-items-field.test.tsx`: item `linked` pendente mostra "Remover Leite"; clicar abre confirmação "Remover da lista de compras?" e confirmar chama `removeAction` com `FormData` contendo o `id`; item `linked` comprado (`is_purchased: true`) não tem botão e mostra "Comprado"; com `canRemove={false}` o botão fica desabilitado e a dica "Sem permissão para Compras" aparece; depois do sucesso o item some da lista.
- [ ] **Step 2: Run** `npx vitest run src/features/events` — Expected: FAIL.
- [ ] **Step 3: Implement** a action (a RLS de `shopping_items` é só `is_home_member`: a checagem de `can_manage_shopping` é da aplicação, na action) e o botão com `ConfirmDialog` (`destructive`), removendo o item da lista local ao sucesso.
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(eventos): remover item vinculado na edição do evento`

---

# B2 — Membros unificado

### Task B2.1: Lógica de convites (histórico e status efetivo)

**Files:**
- Create: `src/features/members/invite-status.ts`, `src/features/members/invite-status.test.ts`
- Modify: `src/features/members/queries.ts` (`getInviteHistory`; `PendingInvite` mantido)

**Interfaces:**
- Produces:
  - `type InviteStatus = "pending" | "accepted" | "revoked" | "expired"`
  - `type InviteRecord = { id: string; invited_email: string; role: "admin" | "member"; status: InviteStatus; expires_at: string; created_at: string }`
  - `effectiveInviteStatus(invite: Pick<InviteRecord, "status" | "expires_at">, now?: Date): InviteStatus` — `pending` com `expires_at <= now` → `"expired"`
  - `splitInvites(all: InviteRecord[], now?: Date): { pending: InviteRecord[]; history: InviteRecord[] }` — `pending` = efetivamente pendentes; `history` = o resto, mais recentes primeiro, máx. 20
  - `getInviteHistory(supabase: SupabaseClient<Database>, limit = 20): Promise<InviteRecord[]>` (status `accepted`/`revoked`/`expired`)
  - `INVITE_STATUS_LABEL: Record<InviteStatus, string>` → `Pendente | Aceito | Revogado | Expirado`

- [ ] **Step 1: Write the failing tests**:
```ts
const now = new Date("2026-11-23T12:00:00Z");
it("pendente vencido vira expirado", () =>
  expect(effectiveInviteStatus({ status: "pending", expires_at: "2026-11-23T11:59:59Z" }, now)).toBe("expired"));
it("pendente no prazo continua pendente", () =>
  expect(effectiveInviteStatus({ status: "pending", expires_at: "2026-11-24T00:00:00Z" }, now)).toBe("pending"));
it("aceito e revogado não mudam com a data", () => {
  expect(effectiveInviteStatus({ status: "accepted", expires_at: "2020-01-01T00:00:00Z" }, now)).toBe("accepted");
  expect(effectiveInviteStatus({ status: "revoked", expires_at: "2020-01-01T00:00:00Z" }, now)).toBe("revoked");
});
it("splitInvites separa vencidos para o histórico, ordena e limita a 20", () => {
  // 1 pendente no prazo, 1 pendente vencido, 1 aceito, 1 revogado → pending.length 1; history.length 3; mais recente primeiro
});
```
- [ ] **Step 2: Run** `npx vitest run src/features/members` — Expected: FAIL.
- [ ] **Step 3: Implement** (puro; `getInviteHistory` com `.in("status", [...])`, `.order("created_at", { ascending: false })`, `.limit`).
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(membros): status efetivo e histórico de convites`

---

### Task B2.2: `CollapsibleSection` compartilhado

**Files:**
- Create: `src/components/ui/collapsible-section.tsx`, `src/components/ui/collapsible-section.test.tsx`
- Modify: `src/features/tasks/components/task-list.tsx` (remover o `Collapsible` local, importar o novo com as mesmas props)

**Interfaces:**
- Produces: `<CollapsibleSection storageKey: string; defaultOpen: boolean; title: string; meta?: string; icon?: React.ReactNode; tone?: "warn"; card?: boolean; muted?: boolean; forceOpen?: boolean; children />` — igual ao `Collapsible` atual (`task-list.tsx`, comentário "Seção recolhível com `<details>` nativo"), mais `forceOpen` (abre mesmo com preferência salva "fechado", usado por `?secao=`).

- [ ] **Step 1: Write the failing test**: renderiza `<details>`; `defaultOpen` controla o estado inicial; preferência `"1"`/`"0"` no `localStorage[storageKey]` vence o padrão após montar; `forceOpen` vence a preferência salva; alternar grava `"1"`/`"0"`.
- [ ] **Step 2: Run** `npx vitest run src/components/ui` — Expected: FAIL.
- [ ] **Step 3: Implement** movendo o código existente (sem mudar o visual) e trocando os usos na Rotina; `npx vitest run src/features/tasks` deve continuar verde.
- [ ] **Step 4: Run** `npx vitest run` — Expected: PASS.
- [ ] **Step 5: Commit** `refactor(ui): CollapsibleSection compartilhado`

---

### Task B2.3: Página unificada de Membros + redirects

**Files:**
- Modify: `src/app/(app)/casa/membros/page.tsx`
- Modify: `src/app/(app)/casa/membros/convidar/page.tsx`, `src/app/(app)/casa/membros/convites/page.tsx` (viram `redirect`)
- Create: `src/features/members/components/members-sections.tsx`, `src/features/members/components/members-sections.test.tsx`
- Modify: `src/features/members/components/members-table.tsx`, `src/features/members/components/invites-list.tsx` (cartões abaixo de `sm`), `src/features/members/actions.ts` (`revalidatePath("/casa/membros")` apenas)
- Modify: `src/app/(app)/casa/page.tsx:149` (link "Convidar")

**Interfaces:**
- Consumes: `CollapsibleSection` (B2.2); `splitInvites`, `INVITE_STATUS_LABEL`, `InviteRecord` (B2.1); `InviteForm`, `MembersTable`, `InvitesList` (existentes).
- Produces: `<MembersSections members: HomeMember[]; currentUserId: string; currentUserRole: "owner" | "admin" | "member"; pending: InviteRecord[]; history: InviteRecord[]; openSection: "moradores" | "convites" | "historico" | null; showInviteForm: boolean; inviteMemberAction; revokeInviteAction />`; função pura `resolveSection(raw: string | undefined, isAdminOrOwner: boolean): "moradores" | "convites" | "historico"`.

- [ ] **Step 1: Write the failing tests** — `resolveSection("convites", false)` → `"moradores"`; `resolveSection("historico", true)` → `"historico"`; `resolveSection(undefined, true)` → `"moradores"`; `resolveSection("xyz", true)` → `"moradores"`. `members-sections.test.tsx` (mocks das actions): admin vê três seções com contadores "Convites pendentes · 2" e "Histórico de convites · 3"; membro comum vê só "Moradores" e nenhum texto de convite; `showInviteForm` renderiza o campo "E-mail do convidado" dentro da seção Convites; histórico mostra "Expirado" para o pendente vencido e "Revogado".
- [ ] **Step 2: Run** `npx vitest run src/features/members` — Expected: FAIL.
- [ ] **Step 3: Implement** — página lê `searchParams` (`secao`, `novo`), busca membros, convites (uma consulta `home_invites` sem filtro de status + `splitInvites`; só para admin/dono) e monta `MembersSections` (Moradores `defaultOpen`, demais fechadas; `forceOpen` na seção pedida por `?secao=`; `novo=1` abre o formulário). Cabeçalho: `PageHeader` com "Voltar" (`/casa`) e botão "Convidar membro" que leva a `?secao=convites&novo=1` (link, sem estado). As duas páginas antigas só chamam `redirect` com as URLs da Global Constraints. Abaixo de `sm`, `MembersTable` e `InvitesList` renderizam cartões (nome/e-mail, papel, ações) em vez de `<table>`.
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit` — Expected: PASS; conferir no `npm run dev` a 360 px e em desktop.
- [ ] **Step 5: Commit** `feat(membros): página única com seções de moradores, convites e histórico`

---

### Task B2.4: Testes e2e de Membros

**Files:**
- Modify: `tests/e2e/membros.spec.ts`

**Interfaces:** nenhuma.

- [ ] **Step 1: Ler** `tests/e2e/membros.spec.ts` e `tests/e2e/helpers/` e anotar cada caminho que usa `/casa/membros/convidar` ou `/casa/membros/convites` (a memória do projeto avisa que e2e antigos podem estar desatualizados; consertar só os de Membros).
- [ ] **Step 2: Atualizar/escrever** os cenários: abrir `/casa/membros`, ver a seção Moradores aberta; clicar "Convidar membro" → formulário aparece na seção Convites; criar convite → aparece em "Convites pendentes · 1"; revogar → some dos pendentes e aparece em "Histórico de convites" como "Revogado"; acessar `/casa/membros/convites` redireciona para `?secao=convites`; "Voltar" leva a `/casa`.
- [ ] **Step 3: Run** `npx playwright test tests/e2e/membros.spec.ts` — Expected: PASS (precisa de Supabase local e dev server; se indisponível, registrar como não executado).
- [ ] **Step 4: Commit** `test(e2e): membros com página unificada`

---

## Rastreabilidade

| Requisito | Task |
|---|---|
| Itens vinculados ao evento, missão Ocasiões, rótulo "Vinculado a" | B1.1, B1.2, B1.3 |
| Seção "Itens / Compras necessárias" no formulário | B1.4 |
| Excluir evento apaga pendentes, mantém comprados | B1.1 (gatilho), B1.4 (aviso) |
| Remover item vinculado na edição (apaga também de Compras) | B1.5 |
| Migration retrocompatível (`p_event_id default null`) | B1.1 |
| Moradores + Convites + Histórico numa tela, seções retráteis | B2.1–B2.3 |
| Histórico inclui revogados | B2.1 |
| Redirects e "Voltar" → `/casa` | B2.3 |
