# Onda 3 — Novos domínios (Versão Final) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementar os quatro domínios de `design.versao final/` sem
equivalente hoje: Caderno de receitas, Estoque/despensa, Lembretes, e
Colabore (feedback). Cada um é independente dos outros três.

**Architecture:** Receitas e Despensa são domínios de dados novos e
isolados (sem vínculo persistente obrigatório com Compras — "virar lista"
é uma ação que chama `add_shopping_item`, não uma FK). Lembretes reusa a
infraestrutura de notificação **em-app** já existente
(`src/features/notifications`) e o padrão de cron já em produção
(`vercel.json` + `src/app/api/cron/maintenance/route.ts`) — **não** push
nativo/Web Push para app fechado: confirmado que `push_subscriptions`
existe no schema mas não tem nenhum código de envio implementado hoje (é
schema não utilizado, não infraestrutura pronta); construir Web Push real
é esforço à parte, fora desta onda (consistente com o não-objetivo de
"alarme nativo" do desenho aprovado). Colabore é uma tabela simples sem
relação com o resto.

**Tech Stack:** Next.js App Router (server actions, Route Handlers para o
cron), Supabase (Postgres + RLS), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-14-versao-final-design.md`

## Global Constraints

- `home_id` sempre derivado de `profiles.current_home_id` no servidor.
- RLS protege toda tabela nova.
- "Virar lista de compras" (receita e despensa) sempre passa por
  `add_shopping_item` — nunca um insert direto em `shopping_items`.
- Cron novo segue exatamente o padrão de
  `src/app/api/cron/maintenance/route.ts`: `CRON_SECRET` via header
  `Authorization: Bearer`, rota desligada (503) sem a env var, comparação
  de hash em tempo constante, `createAdminClient()` para ignorar RLS (o
  cron roda sem usuário logado).
- Ícones só `lucide-react`, stroke 1.75, textos pt-BR.
- Migrations nunca editam migrations antigas; nome
  `YYYYMMDDHHMMSS_descricao.sql`.
- Antes de cada commit: `npx vitest run <arquivo>`, `npx tsc --noEmit`,
  `npx eslint` nos arquivos tocados.

## Review Focus

1. **Receita "só meu" (`home_id` null) aparecendo pra outro morador da
   mesma casa** — RLS tem que filtrar por `author_id = auth.uid()` quando
   `home_id` é null, não só por pertencimento à casa. → teste pgTAP na
   Task 1.
2. **Converter ingredientes em lista de compras duas vezes seguidas** (duplo
   clique) não pode duplicar os itens — `add_shopping_item` já é
   idempotente/soma por nome, então basta confiar nele; o teste confirma
   que a action não evita a chamada dupla por engano (idempotência vem do
   banco, não de um lock de UI).
3. **Despensa com quantidade abaixo do limite não gera item de compras
   sozinha** — "reabastecer" é sempre ação explícita do usuário, nunca
   automática; → teste na Task 2 confirmando que criar/editar um
   `pantry_item` abaixo do `low_threshold` não insere nada em
   `shopping_items`.
4. **Cron de lembretes rodando duas vezes seguidas pro mesmo lembrete
   vencido** (execução concorrente ou reentrada) não pode duplicar a
   notificação — idempotência via janela de tempo ou flag `notified_at` na
   própria linha de `reminders`. → teste na Task 3.
5. **Lembrete vinculado a uma tarefa que foi concluída antes do horário do
   lembrete** — o lembrete não devia disparar depois que a tarefa já foi
   feita (seria ruído). → teste na Task 3.

---

## Task 1: Caderno de receitas

**Files:**
- Create: `supabase/migrations/<ts>_recipes.sql`
- Modify: `src/types/database.ts` (regenerar)
- Create: `src/features/recipes/schemas.ts`
- Create: `src/features/recipes/queries.ts`
- Create: `src/features/recipes/actions.ts`
- Create: `src/features/recipes/components/`
- Create: `src/app/(app)/receitas/page.tsx`, `src/app/(app)/receitas/[id]/page.tsx`
- Test: `src/features/recipes/schemas.test.ts`,
  `src/features/recipes/queries.test.ts`,
  `src/features/recipes/actions.test.ts`,
  `supabase/tests/<n>_recipes.test.sql` (pgTAP, escopo de visibilidade)

**Interfaces:**
- Produces: tabela `recipes (id uuid pk, home_id uuid references
  homes(id) on delete cascade, author_id uuid not null references
  profiles(id) on delete cascade, event_id uuid references events(id) on
  delete set null, title text not null check (char_length(title) <= 200),
  photo_url text, favorite boolean not null default false, created_at
  timestamptz not null default now())` — `home_id` **nullable**: null =
  "só meu" (visível só pro `author_id`); preenchido = visível pra casa
  inteira. Tabelas `recipe_steps (id uuid pk, recipe_id uuid not null
  references recipes(id) on delete cascade, position int not null, text
  text not null check (char_length(text) <= 1000))`,
  `recipe_ingredients (id uuid pk, recipe_id uuid not null references
  recipes(id) on delete cascade, name text not null, quantity numeric,
  unit public.shopping_unit)`. Query `getRecipes(supabase, { homeId,
  userId }): Promise<RecipeSummary[]>` (casa + próprias, com `favorite`
  primeiro). Query `getRecipeDetail(supabase, recipeId):
  Promise<RecipeDetail | null>` (steps + ingredients). Actions
  `createRecipe`, `updateRecipe`, `deleteRecipe`, `toggleFavoriteRecipe`,
  `addRecipeIngredientsToShoppingList(recipeId: string, selectedIngredientIds:
  string[])` — chama `add_shopping_item` para cada ingrediente
  selecionado, sem vínculo persistente (sem FK nova em `shopping_items`
  para isso).

- [ ] **Step 1: Migration** — três tabelas + RLS. RLS de `recipes`: select/update/delete quando (`home_id is not null and` membro da casa) **ou** (`home_id is null and author_id = auth.uid()`); insert livre para qualquer usuário autenticado (author_id = auth.uid()). RLS de `recipe_steps`/`recipe_ingredients`: via join em `recipes` com a mesma regra.
- [ ] **Step 2: Rodar a migration local e regenerar tipos**
- [ ] **Step 3: pgTAP — receita "só meu" não aparece para outro morador da mesma casa; receita "da casa" aparece para todos os membros; dono da receita "só meu" sempre a vê.**
- [ ] **Step 4: Schemas (Zod) para criação/edição de receita** — título obrigatório, lista de ingredientes com nome+quantidade+unidade, lista de passos.
- [ ] **Step 5: Teste de `queries.ts`** — `getRecipes` retorna casa+próprias combinadas sem duplicar; `getRecipeDetail` traz steps ordenados por `position`.
- [ ] **Step 6: Implementar `queries.ts`**
- [ ] **Step 7: Teste de `addRecipeIngredientsToShoppingList`** — só os ingredientes selecionados viram item; chamar duas vezes seguidas não duplica quantidade além da soma esperada (idempotência vem de `add_shopping_item`, o teste só confirma que a action não tenta nenhuma proteção própria que atrapalhe a soma legítima).
- [ ] **Step 8: Implementar `actions.ts`**
- [ ] **Step 9: UI** — lista do caderno com busca/favoritos, formulário de criação (texto manual nesta onda; captura por foto/assistente fica fora de escopo — não há extração por IA neste plano), tela de detalhe com "modo cozinhar" (passos em sequência, tela grande) e botão "adicionar ingredientes à lista".
- [ ] **Step 10: Rodar os testes (Vitest + pgTAP)**
- [ ] **Step 11: Commit**

---

## Task 2: Estoque/despensa

**Files:**
- Create: `supabase/migrations/<ts>_pantry_items.sql`
- Modify: `src/types/database.ts` (regenerar)
- Create: `src/features/pantry/queries.ts`
- Create: `src/features/pantry/actions.ts`
- Create: `src/features/pantry/components/`
- Modify: `src/app/(app)/casa/page.tsx` (ou rota própria `/casa/despensa`
  — decisão do builder seguindo o padrão de hub já usado para Manutenção)
- Test: `src/features/pantry/queries.test.ts`,
  `src/features/pantry/actions.test.ts`

**Interfaces:**
- Produces: tabela `pantry_items (id uuid pk, home_id uuid not null
  references homes(id) on delete cascade, name text not null check
  (char_length(name) <= 200), quantity numeric not null default 0, unit
  public.shopping_unit not null, low_threshold numeric not null default
  0, created_at timestamptz not null default now())`. Query
  `getPantryItems(supabase, homeId): Promise<PantryItem[]>` com um campo
  calculado `state: 'ok' | 'low' | 'critical'` (`quantity > low_threshold`
  → ok; `0 < quantity <= low_threshold` → low; `quantity <= 0` →
  critical — valores exatos do limiar "critical" a cargo do builder, mas o
  cálculo não pode morar no banco, é derivado na query). Actions
  `addPantryItem`, `updatePantryItemQuantity`, `deletePantryItem`,
  `restockPantryItem(itemId: string)` — chama `add_shopping_item` com o
  nome/unidade do item (sem vínculo persistente, sem FK nova).

- [ ] **Step 1: Migration** — tabela + RLS (membro da casa lê/escreve, mesma regra de `pets`).
- [ ] **Step 2: Rodar a migration local e regenerar tipos**
- [ ] **Step 3: Teste de `getPantryItems`** — `state` calculado corretamente nos três casos (ok/low/critical), incluindo a borda `quantity === low_threshold`.
- [ ] **Step 4: Implementar `queries.ts`**
- [ ] **Step 5: Teste de `restockPantryItem`** — chama `add_shopping_item` com os dados certos; **não** atualiza a quantidade do próprio `pantry_item` (isso só muda quando o usuário repõe fisicamente e edita a quantidade manualmente depois — reabastecer é intenção de compra, não de estoque).
- [ ] **Step 6: Teste confirmando que `addPantryItem`/`updatePantryItemQuantity` abaixo do `low_threshold` NÃO insere nada em `shopping_items`** (Review Focus item 3).
- [ ] **Step 7: Implementar `actions.ts`**
- [ ] **Step 8: UI** — lista de itens agrupados por estado (crítico primeiro), botão "Comprar agora" nos itens `low`/`critical`.
- [ ] **Step 9: Rodar os testes**
- [ ] **Step 10: Commit**

---

## Task 3: Lembretes (notificação em-app + cron)

**Files:**
- Create: `supabase/migrations/<ts>_reminders.sql`
- Modify: `src/types/database.ts` (regenerar)
- Modify: `src/features/notifications/display.ts` — novo
  `NotificationType` `reminder_due`
- Create: `src/features/reminders/queries.ts`
- Create: `src/features/reminders/actions.ts`
- Create: `src/features/reminders/cron.ts`
- Create: `src/app/api/cron/reminders/route.ts`,
  `src/app/api/cron/reminders/route.test.ts`
- Modify: `vercel.json` — adicionar entrada de cron para
  `/api/cron/reminders`
- Create: `src/features/reminders/components/`
- Test: `src/features/reminders/queries.test.ts`,
  `src/features/reminders/actions.test.ts`,
  `src/features/reminders/cron.test.ts`

**Interfaces:**
- Produces: `alter type public.notification_type add value
  'reminder_due';` + tabela `reminders (id uuid pk, home_id uuid not null
  references homes(id) on delete cascade, user_id uuid not null
  references profiles(id) on delete cascade, title text not null check
  (char_length(title) <= 200), kind text not null check (kind in
  ('tarefa','compromisso','livre')), task_id uuid references
  tasks(id) on delete set null, due_at timestamptz not null, lead_minutes
  int not null default 0, notified_at timestamptz)`. Função/cron
  `runDueReminders(supabase: SupabaseClient<Database>): Promise<{ notified:
  number }>` — seleciona `reminders` onde `due_at - (lead_minutes || '
  minutes')::interval <= now()` e `notified_at is null`, pula quem tem
  `task_id` apontando para uma tarefa já concluída, chama
  `createNotification({ type: 'reminder_due', ... })` por lembrete, e
  marca `notified_at = now()` na mesma operação (idempotência: ver Review
  Focus item 4). `ACTION_TYPES` do assistente (onda 1, `src/features/assistant/schemas.ts`)
  ganha `CREATE_REMINDER` nesta task — é aqui que a dependência da Task 6
  da Onda 1 se resolve, não lá.

- [ ] **Step 1: Migration — enum de notificação + tabela `reminders`.**

```sql
alter type public.notification_type add value if not exists 'reminder_due';

create table public.reminders (
  id            uuid        primary key default gen_random_uuid(),
  home_id       uuid        not null references public.homes(id) on delete cascade,
  user_id       uuid        not null references public.profiles(id) on delete cascade,
  title         text        not null check (char_length(title) <= 200),
  kind          text        not null check (kind in ('tarefa','compromisso','livre')),
  task_id       uuid        references public.tasks(id) on delete set null,
  due_at        timestamptz not null,
  lead_minutes  int         not null default 0,
  notified_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index reminders_due_idx on public.reminders(due_at) where notified_at is null;
alter table public.reminders enable row level security;
-- policies: dono do lembrete (user_id = auth.uid()) lê/escreve o próprio;
-- sem acesso cruzado entre moradores (lembrete é pessoal, diferente de
-- tarefa/evento que são da casa).
```

  **Nota:** `alter type ... add value` não pode rodar dentro da mesma
  transação que usa o valor novo — se a migration precisar inserir/usar
  `'reminder_due'` na mesma migration, separar em duas migrations ou
  confirmar que o Supabase CLI já trata isso (comportamento do Postgres
  muda entre versões; o builder confirma ao rodar localmente).
- [ ] **Step 2: Rodar a migration local e regenerar tipos**
- [ ] **Step 3: Teste de `queries.ts`** — lista lembretes do usuário ordenados por `due_at`.
- [ ] **Step 4: Implementar `queries.ts`**
- [ ] **Step 5: Teste de `actions.ts`** — criar/editar/excluir lembrete; criar com `kind: 'tarefa'` exige `task_id`.
- [ ] **Step 6: Implementar `actions.ts`**
- [ ] **Step 7: Teste de `runDueReminders`** — lembrete vencido sem `notified_at` dispara e marca `notified_at`; rodar a função duas vezes seguidas só notifica uma vez (Review Focus item 4); lembrete com `task_id` de tarefa já `completed` não dispara (Review Focus item 5); lembrete futuro não dispara.
- [ ] **Step 8: Implementar `runDueReminders` em `cron.ts`**
- [ ] **Step 9: Rota do cron** — copiar `src/app/api/cron/maintenance/route.ts` (secret via header, `createAdminClient()`), chamando `runDueReminders`. Teste espelhando `route.test.ts` existente (401 sem secret certo, 503 sem `CRON_SECRET` configurado).
- [ ] **Step 10: `vercel.json`** — adicionar `{ "path": "/api/cron/reminders", "schedule": "*/5 * * * *" }` (a cada 5 min — lembrete com `lead_minutes` pequeno não pode esperar a janela diária da Manutenção).
- [ ] **Step 11: `CREATE_REMINDER` no assistente** — novo `ACTION_TYPE`, tratamento em `plan.ts`/`execute.ts` criando um `reminders` row a partir do texto reconhecido.
- [ ] **Step 12: UI** — tela de lembretes (criar/listar/editar), opção de vincular a uma tarefa existente.
- [ ] **Step 13: Rodar os testes**
- [ ] **Step 14: Commit**

---

## Task 4: Colabore (feedback)

**Files:**
- Create: `supabase/migrations/<ts>_feedback_submissions.sql`
- Modify: `src/types/database.ts` (regenerar)
- Create: `src/features/feedback/actions.ts`
- Create: `src/features/feedback/components/feedback-form.tsx`
- Modify: `src/app/(app)/perfil/page.tsx` (ou onde o design novo posiciona
  "Colabore" — confirmar lendo `screens-casas.jsx` de novo se precisar do
  texto exato antes de implementar a UI)
- Test: `src/features/feedback/actions.test.ts`

**Interfaces:**
- Produces: tabela `feedback_submissions (id uuid pk, home_id uuid
  references homes(id) on delete set null, user_id uuid not null
  references profiles(id) on delete cascade, message text not null check
  (char_length(message) between 1 and 2000), ticket_number bigint
  generated always as identity, status text not null default 'novo' check
  (status in ('novo','em_analise','resolvido')), created_at timestamptz
  not null default now())`. Action `submitFeedback(_: FormState, fd:
  FormData): Promise<FormState>` retornando o `ticket_number` gerado na
  mensagem de sucesso.

- [ ] **Step 1: Migration** — tabela + RLS (usuário só lê/escreve as próprias submissões; sem necessidade de um admin ler as de todo mundo nesta onda — isso seria uma fila/inbox interna, fora de escopo aqui).
- [ ] **Step 2: Rodar a migration local e regenerar tipos**
- [ ] **Step 3: Teste de `submitFeedback`** — mensagem vazia rejeitada pelo schema; sucesso retorna o número do ticket.
- [ ] **Step 4: Implementar `submitFeedback`**
- [ ] **Step 5: UI** — formulário simples (textarea + enviar), mensagem de sucesso mostrando "Ticket #N registrado".
- [ ] **Step 6: Rodar `npx vitest run src/features/feedback/actions.test.ts`**
- [ ] **Step 7: Commit**
