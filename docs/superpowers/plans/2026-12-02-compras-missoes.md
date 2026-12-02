# Compras com missões — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar o agrupamento de Compras de categoria para **missão de
compra** (Abastecimento, Do mês, Semanal, Ocasião) em todas as telas, com
migração segura dos dados existentes.

**Architecture:** `/compras` ganha um segmented control (`.seg`) com 2
segmentos — Listas e Mercado — dentro da mesma rota. `/compras/modo` ganha
seu próprio subsistema de filtro por missão. Quatro componentes novos
(`MissionFilter`, `MissionSummary`, `MissionHead`, `mission-ui.ts`) são
compartilhados pelas três telas. Reaproveita `Pill`/`Card`/`Tile` da Frente 0.

**Tech Stack:** Next.js App Router, React Server/Client Components, Zod,
Supabase/Postgres (migration + pgTAP), Vitest + Testing Library.

**Spec:** [docs/superpowers/specs/2026-12-02-compras-missoes-design.md](../specs/2026-12-02-compras-missoes-design.md)
— leia junto com [design.versao final/README.md](../../../design.versao%20final/README.md)
(o handoff original; o plano referencia seções/linhas dele para valores de
pixel em vez de repeti-los).

## Global Constraints

- Ícones só de `lucide-react`, `strokeWidth={1.75}`, sem emoji.
- Reaproveitar os primitivos da Frente 0 (`Pill`, `Card`, `Tile`, tokens de
  `globals.css`) em vez de CSS paralela onde já cobrirem o caso.
- Nenhum item **existente** pode sumir de todos os filtros por falta de
  missão (anti-objetivo do design doc) — `mission: null` sempre cai em
  "sem missão", visível em "Tudo".
- Item **novo**, criado depois desta frente, sempre tem missão
  (`addItemSchema.mission` com `.default("abastecimento")`, nunca
  `.optional()`).
- Qualquer opacidade de texto nova precisa passar em ≥4.5:1 (texto) contra o
  fundo real onde aparece — calcule, não assuma.
- Fora de escopo: abas Eventos/Caderno, qualquer mudança na navegação
  inferior do app, persistência do filtro entre sessões, seletor de missão
  no fluxo de evento, fundo escuro real do modo mercado (ver Task 10).

## Review Focus

1. **Item sem categoria E sem missão** (dado legado): some do agrupamento em
   Mercado se `groupByMission` não tiver um ramo "sem missão" — testar
   explicitamente, não só o caminho com missão preenchida.
2. **Troca de segmento no meio de um filtro ativo**: ir de Mercado (filtrado
   por "Semanal") para Listas e voltar não deve vazar o filtro de um
   segmento para o outro (são estados independentes, ruling 3 do design
   doc) — testar que o filtro reseta ao trocar de segmento.
3. **Lista nomeada com `mission: null` aplicada em Mercado**: os itens que
   entram via `apply_shopping_list` herdam a missão (ou ausência dela) da
   lista — confirmar que isso não quebra `groupByMission`.
4. **Contraste da `.mm-tag`** no fundo real do modo mercado (`#111017`), não
   num fundo claro por engano — é o erro mais fácil de cometer copiando o
   padrão de `tokens.contrast.test.ts`, que só resolve tokens em hex, não
   `rgba()` literal.
5. **Migração com dado incomum**: item com `mission` já fora dos 3 valores
   antigos conhecidos (`null`, ou um valor inválido que escapou da CHECK
   antiga por algum caminho) — o `CASE` do backfill tem um `else mission`
   que preserva o valor; se esse valor não estiver nos 4 novos, a nova
   CHECK falha ao aplicar. Testar que a migração não deixa nenhuma linha
   fora dos 4 valores antes de recriar a constraint.

---

## Task 1: Migração de banco — taxonomia de missão (4 valores) + backfill

**Files:**
- Create: `supabase/migrations/20261202000000_shopping_missions_v2.sql`
- Modify: `supabase/tests/06_event_shopping.test.sql` (linhas 51, 64, 98, 110, 113 — `'ocasioes'` → `'ocasiao'`)
- Modify: `supabase/tests/10_smart_lists.test.sql` (linhas 34, 40, 42, 71 — `'ocasioes'` → `'ocasiao'`)

**Interfaces:**
- Produces: colunas `shopping_items.mission` e `shopping_lists.mission`
  aceitando `'abastecimento' | 'mes' | 'semana' | 'ocasiao' | null` — toda
  task depois desta assume esses 4 valores.

- [ ] **Step 1: Escrever a migration**

Ordem obrigatória — backfill **antes** de trocar a CHECK, senão a conversão
viola a constraint antiga em trânsito:

```sql
update public.shopping_items set mission = case mission
  when 'reposicao' then 'abastecimento'
  when 'ocasioes' then 'ocasiao'
  when 'abastecimento' then 'mes'
  else mission
end
where mission is not null;

update public.shopping_lists set mission = case mission
  when 'reposicao' then 'abastecimento'
  when 'ocasioes' then 'ocasiao'
  when 'abastecimento' then 'mes'
  else mission
end
where mission is not null;

alter table public.shopping_items drop constraint if exists shopping_items_mission_check;
alter table public.shopping_items add constraint shopping_items_mission_check
  check (mission in ('abastecimento', 'mes', 'semana', 'ocasiao'));

alter table public.shopping_lists drop constraint if exists shopping_lists_mission_check;
alter table public.shopping_lists add constraint shopping_lists_mission_check
  check (mission in ('abastecimento', 'mes', 'semana', 'ocasiao'));
```

Se `drop constraint if exists` não encontrar esses nomes (nomeação
automática do Postgres pode variar), descubra o nome real com
`select conname from pg_constraint where conrelid = 'public.shopping_items'::regclass and contype = 'c';`
antes de aplicar, e ajuste o nome no `drop`.

- [ ] **Step 2: Atualizar os 2 arquivos pgTAP** trocando o literal `'ocasioes'` por `'ocasiao'` nas linhas indicadas (são os únicos dois arquivos de teste pgTAP com valor de missão antigo hardcoded — confirmado por grep em todo `supabase/tests/`).

- [ ] **Step 3: Rodar `npm run db:test`**

Expected: todos os testes pgTAP passam, incluindo `06_event_shopping` e
`10_smart_lists` com os valores novos.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/20261202000000_shopping_missions_v2.sql supabase/tests/06_event_shopping.test.sql supabase/tests/10_smart_lists.test.sql
git commit -m "feat(db): migra mission para 4 valores com backfill"
```

---

## Task 2: Fundação TS — taxonomia de missão, tipos e valores literais

**Files:**
- Modify: `src/features/shopping/schemas.ts`
- Create: `src/features/shopping/mission-ui.ts`
- Create: `src/features/shopping/mission-ui.test.ts`
- Modify: `src/features/shopping/queries-lists.ts:26`
- Modify: `src/features/events/save-items.ts:30`
- Modify: `src/features/events/save-items.test.ts:22`
- Modify: `src/features/shopping/actions-lists.test.ts` (linhas 61, 67 → `ocasiao`; linhas 132-133 → `semana`, para manter o teste de update distinto do de create)
- Modify: `src/features/shopping/schemas-lists.test.ts` (linhas 26-27 → `ocasiao`; linha 37 → `semana`)
- Modify: `src/features/tasks/components/shopping-shortcut.tsx:88`
- Modify: `src/features/tasks/components/shopping-shortcut.test.tsx:36`

**Interfaces:**
- Consumes: nada de tasks anteriores (depende só da Task 1 estar aplicada no
  banco local para os testes de integração não quebrarem, mas o código TS
  em si não depende disso).
- Produces: `MISSIONS`, `Mission`, `MISSION_LABELS` (de `schemas.ts`) e
  `MISSION_TONE`, `MISSION_DOT`, `MISSION_ICON`, `MISSION_HINT` (de
  `mission-ui.ts`) — toda task de UI depois desta importa daqui.

- [ ] **Step 1: Atualizar `schemas.ts`**

```ts
export const MISSIONS = ["abastecimento", "mes", "semana", "ocasiao"] as const;
export type Mission = typeof MISSIONS[number];
export const MISSION_LABELS: Record<Mission, string> = {
  abastecimento: "Abastecimento",
  mes: "Do mês",
  semana: "Semanal",
  ocasiao: "Ocasião",
};
```

Em `addItemSchema`, trocar `mission: z.enum(MISSIONS).optional()` por
`mission: z.enum(MISSIONS).default("abastecimento")` (mesmo padrão já usado
por `priority`/`unit` no mesmo schema — fica obrigatória na prática porque a
pill de Abastecimento vem pré-marcada no formulário, mas o schema não falha
se o campo vier ausente).

- [ ] **Step 2: Criar `mission-ui.ts`**

```ts
import { Box, Calendar, ShoppingBasket, CalendarPlus, type LucideIcon } from "lucide-react";
import type { Mission } from "@/features/shopping/schemas";
import type { PillTone } from "@/components/ui/pill";

export const MISSION_TONE: Record<Mission, PillTone> = {
  abastecimento: "butter", mes: "peach", semana: "mint", ocasiao: "lilac",
};
export const MISSION_DOT: Record<Mission, string> = {
  abastecimento: "#D9A81C", mes: "#DE7C38", semana: "#3F8A5B", ocasiao: "#8B6FD4",
};
export const MISSION_ICON: Record<Mission, LucideIcon> = {
  abastecimento: Box, mes: Calendar, semana: ShoppingBasket, ocasiao: CalendarPlus,
};
export const MISSION_HINT: Record<Mission, string> = {
  abastecimento: "repõe o que está acabando dentro de casa",
  mes: "a compra grande, uma vez por mês",
  semana: "o que não dura a semana: pão, fruta, leite",
  ocasiao: "evento ou visita — some quando acaba",
};
```

(Valores exatos do handoff, linhas 161-164 e 318-323.)

- [ ] **Step 3: Escrever `mission-ui.test.ts`**

```ts
import { MISSIONS } from "@/features/shopping/schemas";
import { MISSION_TONE, MISSION_DOT, MISSION_ICON, MISSION_HINT } from "@/features/shopping/mission-ui";

describe("mission-ui", () => {
  it.each(MISSIONS)("%s tem tone, dot, icon e hint", (m) => {
    expect(MISSION_TONE[m]).toBeTruthy();
    expect(MISSION_DOT[m]).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(MISSION_ICON[m]).toBeTruthy();
    expect(MISSION_HINT[m]).toBeTruthy();
  });
});
```

- [ ] **Step 4: Rodar o teste novo e confirmar que passa**

Run: `npx vitest run src/features/shopping/mission-ui.test.ts`

- [ ] **Step 5: Atualizar os demais arquivos**

`queries-lists.ts:26`: trocar o union literal
`"abastecimento" | "reposicao" | "ocasioes" | null` por
`import type { Mission } from "@/features/shopping/schemas";` +
`mission: Mission | null;`.

`save-items.ts:30` e seu teste: `"ocasioes"` → `"ocasiao"`.

`shopping-shortcut.tsx:88` (`<input type="hidden" name="mission" value="reposicao" />`)
e seu teste: `"reposicao"` → `"abastecimento"` (é o mesmo conceito, só o
nome mudou — ver tabela de backfill no design doc).

`actions-lists.test.ts` e `schemas-lists.test.ts`: substituir os literais
antigos pelos valores indicados acima.

- [ ] **Step 6: Rodar a suíte completa afetada**

Run: `npx vitest run src/features/shopping src/features/events src/features/tasks/components/shopping-shortcut.test.tsx`
Expected: PASS. Rodar também `npm run typecheck` (a mudança em
`queries-lists.ts` pode revelar usos desatualizados em outros arquivos).

- [ ] **Step 7: Commit**

```bash
git add src/features/shopping/schemas.ts src/features/shopping/mission-ui.ts src/features/shopping/mission-ui.test.ts src/features/shopping/queries-lists.ts src/features/events/save-items.ts src/features/events/save-items.test.ts src/features/shopping/actions-lists.test.ts src/features/shopping/schemas-lists.test.ts src/features/tasks/components/shopping-shortcut.tsx src/features/tasks/components/shopping-shortcut.test.tsx
git commit -m "feat(shopping): taxonomia de missão com 4 valores"
```

---

## Task 3: `MissionFilter` e `MissionSummary`

**Files:**
- Create: `src/features/shopping/components/mission-filter.tsx`
- Create: `src/features/shopping/components/mission-filter.test.tsx`
- Create: `src/features/shopping/components/mission-summary.tsx`
- Create: `src/features/shopping/components/mission-summary.test.tsx`
- Modify: `src/styles/design-system.css` (adiciona `.mchip`, medidas no handoff linhas 67-74)

**Interfaces:**
- Consumes: `Mission`, `MISSIONS`, `MISSION_LABELS` (Task 2 `schemas.ts`);
  `MISSION_DOT`, `MISSION_HINT` (Task 2 `mission-ui.ts`); `Pill` (Frente 0).
- Produces:
  ```ts
  type MissionFilterProps = {
    counts: Record<Mission, number>; // contagem por missão, para o badge do chip
    totalCount: number;              // contagem do chip "Tudo"
    value: Mission | null;           // null = "Tudo"
    onChange: (value: Mission | null) => void;
  };
  export function MissionFilter(props: MissionFilterProps): JSX.Element

  type MissionSummaryProps = {
    value: Mission | null;
    allLabel: string;       // texto do estado "Tudo", composto pelo chamador
    countForValue: number;  // "N pend." à direita quando filtrado
  };
  export function MissionSummary(props: MissionSummaryProps): JSX.Element
  ```
  Usado pelas Tasks 8, 9 e 10.

- [ ] **Step 1: Teste de `MissionFilter`**

```tsx
it("mostra os 5 chips (Tudo + 4 missões) com contador e marca o ativo", () => {
  render(<MissionFilter counts={{ abastecimento: 2, mes: 0, semana: 1, ocasiao: 0 }} totalCount={3} value="semana" onChange={vi.fn()} />);
  expect(screen.getByRole("button", { name: /tudo/i })).toHaveTextContent("3");
  expect(screen.getByRole("button", { name: /semanal/i })).toHaveAttribute("data-on", "1");
});
it("chama onChange(null) ao clicar no chip já ativo (alternar)", async () => {
  const onChange = vi.fn();
  render(<MissionFilter counts={{ abastecimento: 1, mes: 0, semana: 0, ocasiao: 0 }} totalCount={1} value="abastecimento" onChange={onChange} />);
  await userEvent.click(screen.getByRole("button", { name: /abastecimento/i }));
  expect(onChange).toHaveBeenCalledWith(null);
});
```

Todas as 4 missões aparecem sempre, mesmo com contagem 0 (é uma enumeração
fixa — handoff linha 285) — não esconder como o código antigo fazia.

- [ ] **Step 2: Rodar e confirmar falha** (componente não existe ainda).

- [ ] **Step 3: Implementar `MissionFilter`**

Chip = `<Pill as="button">` não existe — `Pill` renderiza `<span>`; use um
`<button>` com as classes `.mchip` (nova, CSS abaixo) e `data-on` para o
estado ativo, com `<i className="dt" style={{ background: MISSION_DOT[m] }} />`
dentro quando não for o chip "Tudo" (handoff linha 71, 74). Ordem fixa:
Tudo → Abastecimento → Do mês → Semanal → Ocasião (handoff linha 75).
Adicionar `.mchip` em `design-system.css` com as medidas do handoff
(linhas 67-74): altura 34px, padding 0 12px, radius 999px, fundo
`var(--surface)`, borda `var(--line)`; `[data-on="1"]` → fundo `var(--ink)`,
texto branco.

- [ ] **Step 4: Rodar e confirmar que passa.**

- [ ] **Step 5: Teste de `MissionSummary`**

```tsx
it("estado Tudo mostra allLabel sem ponto", () => {
  render(<MissionSummary value={null} allLabel="4 missões · 10 itens pendentes" countForValue={10} />);
  expect(screen.getByText("4 missões · 10 itens pendentes")).toBeInTheDocument();
});
it("estado filtrado mostra o hint da missão e o contador à direita", () => {
  render(<MissionSummary value="abastecimento" allLabel="—" countForValue={3} />);
  expect(screen.getByText(/repõe o que está acabando dentro de casa/)).toBeInTheDocument();
  expect(screen.getByText("3 pend.")).toBeInTheDocument();
});
```

Nota: o handoff (linha 79-80) tem uma cláusula extra "· {when}" cujo valor só
é dado para Abastecimento — não inventar os outros 3; esta implementação usa
só o hint, sem a cláusula "{when}".

- [ ] **Step 6: Rodar, confirmar falha, implementar, confirmar que passa.**

- [ ] **Step 7: Commit**

```bash
git add src/features/shopping/components/mission-filter.tsx src/features/shopping/components/mission-filter.test.tsx src/features/shopping/components/mission-summary.tsx src/features/shopping/components/mission-summary.test.tsx src/styles/design-system.css
git commit -m "feat(shopping): componentes MissionFilter e MissionSummary"
```

---

## Task 4: `MissionHead`

**Files:**
- Create: `src/features/shopping/components/mission-head.tsx`
- Create: `src/features/shopping/components/mission-head.test.tsx`
- Modify: `src/styles/design-system.css` (nenhuma classe nova obrigatória — pode usar utilitários Tailwind existentes; se precisar de uma, nomeie `.mission-head`)

**Interfaces:**
- Consumes: `Mission`, `MISSION_LABELS` (Task 2); `MISSION_DOT` (Task 2).
- Produces:
  ```ts
  type MissionHeadProps = { mission: Mission; count: number };
  export function MissionHead({ mission, count }: MissionHeadProps): JSX.Element
  ```
  Usado pelas Tasks 8 e 9 como cabeçalho de cada grupo quando o filtro é
  "Tudo".

- [ ] **Step 1: Teste**

```tsx
it("mostra o rótulo da missão em maiúsculas e o contador", () => {
  render(<MissionHead mission="mes" count={5} />);
  expect(screen.getByText("Do mês")).toBeInTheDocument();
  expect(screen.getByText("5")).toBeInTheDocument();
});
```

- [ ] **Step 2: Rodar e confirmar falha.**

- [ ] **Step 3: Implementar** seguindo o handoff linhas 82-84: ponto 6×6 na
  cor da missão, rótulo uppercase 9.6px peso 800 `--ink-3`, fio `--line-soft`
  preenchendo o espaço (`flex:1`), contador mono à direita.

- [ ] **Step 4: Rodar e confirmar que passa.**

- [ ] **Step 5: Commit**

```bash
git add src/features/shopping/components/mission-head.tsx src/features/shopping/components/mission-head.test.tsx
git commit -m "feat(shopping): componente MissionHead"
```

---

## Task 5: Sheet "Novo item" — missão como pills obrigatórias

**Files:**
- Modify: `src/features/shopping/components/add-item-form.tsx`
- Modify: `src/features/shopping/components/add-item-form.test.tsx`

**Interfaces:**
- Consumes: `MISSIONS`, `MISSION_LABELS` (Task 2 `schemas.ts`);
  `MISSION_TONE`, `MISSION_HINT` (Task 2 `mission-ui.ts`); `Pill` (Frente 0).
- Produces: nenhuma mudança de props públicas de `AddItemForm` — continua
  `{ categories, rooms, sources, pendingItems, onSuccess }`.

- [ ] **Step 1: Atualizar/adicionar testes** em `add-item-form.test.tsx`
  cobrindo: (a) Abastecimento vem pré-selecionada por padrão; (b) clicar em
  outra pill troca a seleção e a frase de apoio abaixo; (c) o campo
  `mission` enviado no submit reflete a seleção.

```tsx
it("Abastecimento vem pré-selecionada e o form envia mission=abastecimento por padrão", () => {
  render(<AddItemForm categories={[]} rooms={[]} sources={{ categories: [], home: [] }} />);
  expect(screen.getByRole("radio", { name: /abastecimento/i })).toHaveAttribute("aria-checked", "true");
});
it("trocar para Do mês atualiza a frase de apoio", async () => {
  render(<AddItemForm categories={[]} rooms={[]} sources={{ categories: [], home: [] }} />);
  await userEvent.click(screen.getByRole("radio", { name: /do mês/i }));
  expect(screen.getByText(/a compra grande, uma vez por mês/)).toBeInTheDocument();
});
```

- [ ] **Step 2: Rodar e confirmar falha.**

- [ ] **Step 3: Implementar**

Trocar `const [mission, setMission] = useState<Mission | "">("")` por
`useState<Mission>("abastecimento")` (default). Trocar o bloco "Missão"
(linhas atuais 244-262) de `chipClass` simples para pills com tom
(`pill-{MISSION_TONE[m]}` quando ativa, `pill-line` quando inativa) + ponto
5px na cor da missão (handoff linha 159) + a frase `tiny` abaixo que muda
com `MISSION_HINT[mission]` (linha 160). Mover o bloco "Missão" para **antes**
do bloco "Categoria" (hoje a ordem é Categoria → Missão; handoff linha 165
pede o inverso). Remover a opção "Nenhuma" do grupo de missão (não existe
mais estado vazio aqui).

- [ ] **Step 4: Rodar e confirmar que passa.**

- [ ] **Step 5: Commit**

```bash
git add src/features/shopping/components/add-item-form.tsx src/features/shopping/components/add-item-form.test.tsx
git commit -m "feat(shopping): missão obrigatória e primeira no sheet de novo item"
```

---

## Task 6: `ListLinkFields` — missão como pills (opcional)

**Files:**
- Modify: `src/features/shopping/components/list-link-fields.tsx`
- Modify: `src/features/shopping/components/named-lists-section.test.tsx` (linhas 32, 78, 84, 94)
- Modify: `src/features/shopping/components/history-recover.test.tsx` (linhas 70, 77)

**Interfaces:**
- Consumes: `MISSIONS`, `MISSION_LABELS` (Task 2); `MISSION_TONE` (Task 2);
  `Pill` (Frente 0).
- Produces: mesma assinatura pública —
  `{ categories, defaultMission, defaultCategoryId, disabled }` — mas o
  campo deixa de ser `<select name="mission">` e passa a ser um grupo de
  pills com `role="radiogroup"` (mesmo padrão já usado em
  `add-item-form.tsx`), incluindo uma pill "Nenhuma" (continua opcional,
  ruling 4 do design doc). `named-lists-section.tsx` e `history-recover.tsx`
  não mudam — só o que `ListLinkFields` renderiza por dentro.

- [ ] **Step 1: Atualizar os testes existentes** nos dois arquivos
  consumidores: trocar `user.selectOptions(screen.getByLabelText("Missão ou
  ocasião"), "abastecimento")` por
  `user.click(screen.getByRole("radio", { name: "Abastecimento" }))`, e os
  valores antigos (`"ocasioes"`) pelos novos (`"ocasiao"`) onde usados.

- [ ] **Step 2: Rodar e confirmar que falham** (o componente ainda é um
  `<select>`).

- [ ] **Step 3: Implementar** — trocar o `<select name="mission">` por um
  `role="radiogroup"` de pills (mesmo padrão de `add-item-form.tsx`:
  `<input type="hidden" name="mission" value={...} />` + botões com
  `role="radio"` e `aria-checked`), incluindo "Nenhuma" como primeira opção.
  Manter o `<select name="category_id">` como está (fora de escopo).

- [ ] **Step 4: Rodar e confirmar que os dois arquivos de teste passam.**

- [ ] **Step 5: Commit**

```bash
git add src/features/shopping/components/list-link-fields.tsx src/features/shopping/components/named-lists-section.test.tsx src/features/shopping/components/history-recover.test.tsx
git commit -m "feat(shopping): ListLinkFields usa pills de missão"
```

---

## Task 7: Segmented control + shell de `/compras`

**Files:**
- Modify: `src/features/shopping/components/shopping-list.tsx` (reduzido a
  shell: cabeçalho, sheet de novo item, `.seg`, roteamento de segmento)
- Modify: `src/features/shopping/components/shopping-list.test.tsx`
  (reescrito para testar só o shell — ver Step 1)
- Create: `src/features/shopping/components/compras-listas.tsx` (stub —
  conteúdo real na Task 9)
- Create: `src/features/shopping/components/compras-mercado.tsx` (stub —
  conteúdo real na Task 8)
- Modify: `src/styles/design-system.css` (adiciona `.seg`, handoff linhas
  52-55)

**Interfaces:**
- Consumes: `Sheet`/`SheetTrigger`/`SheetContent` (Frente 0,
  `src/components/ui/sheet.tsx`); `AddItemForm` (Task 5).
- Produces:
  ```ts
  type ComprasListasProps = { lists: ShoppingList[]; categories: ShoppingCategory[] };
  export function ComprasListas(props: ComprasListasProps): JSX.Element

  type ComprasMercadoProps = {
    pending: ShoppingItem[];
    purchased: ShoppingItem[];
    categories: ShoppingCategory[];
    history: HistoryProduct[];
  };
  export function ComprasMercado(props: ComprasMercadoProps): JSX.Element
  ```
  A Task 9 implementa o corpo de `ComprasListas`; a Task 8 implementa o
  corpo de `ComprasMercado`. `shopping-list.tsx` (este shell) continua
  exportando `ShoppingList` com a MESMA assinatura pública de hoje (não
  muda `page.tsx`).

- [ ] **Step 1: Reescrever `shopping-list.test.tsx`** para testar só o
  shell: (a) renderiza o cabeçalho com o nome da casa e os botões de
  compartilhar/adicionar; (b) `.seg` mostra "Listas" e "Mercado", começa em
  "Listas"; (c) clicar em "Mercado" troca o conteúdo renderizado (usar um
  `data-testid` ou texto único de cada stub para diferenciar); (d) clicar no
  botão "+" do cabeçalho abre o sheet com `AddItemForm` dentro; (e) trocar
  de "Mercado" para "Listas" e de volta para "Mercado" **desmonta** o
  segmento anterior (renderização condicional, não `display:none`) — para
  que nenhum estado de filtro interno de um segmento sobreviva à troca
  (Review Focus item 2). Testar clicando em "stub-click" no stub de
  `ComprasMercado` (Step 3), confirmando `stub-clicks` vira "1", trocando
  para "Listas" e voltando para "Mercado", e confirmando que `stub-clicks`
  voltou a "0".

- [ ] **Step 2: Rodar e confirmar falha.**

- [ ] **Step 3: Criar os stubs** `compras-listas.tsx` e
  `compras-mercado.tsx` com as props acima. `ComprasListas` pode ser um
  corpo mínimo (ex.: `<div data-testid="compras-listas">Listas:
  {lists.length}</div>`). `ComprasMercado` precisa de um `useState` interno
  visível para o teste do Step 1(e) provar que a troca de segmento desmonta
  (não só esconde) o componente anterior — ex.:
  ```tsx
  export function ComprasMercado({ pending }: ComprasMercadoProps) {
    const [clicks, setClicks] = useState(0);
    return (
      <div data-testid="compras-mercado">
        Mercado: {pending.length}
        <button type="button" onClick={() => setClicks((c) => c + 1)}>stub-click</button>
        <span data-testid="stub-clicks">{clicks}</span>
      </div>
    );
  }
  ```
  Conteúdo real de ambos vem nas Tasks 8 e 9 — este `useState` de teste some
  quando a Task 8 substituir o corpo por implementação real.

- [ ] **Step 4: Reescrever `shopping-list.tsx`**

Mantém: cabeçalho (eyebrow/título/`ShareListButton`), o cálculo de `sources`
(hoje linhas 69-77, continua precisando de `lists`/`pending`/`purchased`/`history`
para o autocomplete), e adiciona:
- Botão "+" circular (`.ibtn`, handoff linha 50) como `SheetTrigger`;
  `SheetContent` com `<AddItemForm categories={categories} rooms={rooms}
  sources={sources} pendingItems={pending} onSuccess={() =>
  setSheetOpen(false)} />`.
- `.seg` com dois botões "Listas"/"Mercado" (`useState<"listas"|"mercado">("listas")`).
- Renderiza `<ComprasListas lists={lists} categories={categories} />` ou
  `<ComprasMercado pending={pending} purchased={purchased}
  categories={categories} history={history} />` conforme o segmento.

Remove deste arquivo: a barra de resumo/progresso antiga e o link "Modo
compra" (cada segmento reintroduz o que precisar — Mercado na Task 8,
Listas na Task 9), os filtros de missão/categoria antigos e o agrupamento
por categoria (migram para `ComprasMercado` na Task 8), `NamedListsSection`
(migra para `ComprasListas` na Task 9), a seção de comprados (migra para
`ComprasMercado`).

- [ ] **Step 5: Rodar e confirmar que o shell passa.**

- [ ] **Step 6: Commit**

```bash
git add src/features/shopping/components/shopping-list.tsx src/features/shopping/components/shopping-list.test.tsx src/features/shopping/components/compras-listas.tsx src/features/shopping/components/compras-mercado.tsx src/styles/design-system.css
git commit -m "feat(shopping): segmented control Listas/Mercado em /compras"
```

---

## Task 8: Segmento Mercado

**Files:**
- Modify: `src/features/shopping/components/compras-mercado.tsx` (substitui
  o stub da Task 7)
- Create: `src/features/shopping/components/compras-mercado.test.tsx`
- Modify: `src/features/shopping/components/shopping-item-row.tsx` (nenhuma
  mudança estrutural esperada — `item.mission` já é exibido; só confirmar
  que `MISSION_LABELS[item.mission]` continua funcionando com os 4 valores
  novos)

**Interfaces:**
- Consumes: `ComprasMercadoProps` (Task 7); `MissionFilter`, `MissionSummary`
  (Task 3); `MissionHead` (Task 4); `ShoppingItemRow` (existente);
  `HistoryRecover` (existente, movido para dentro deste componente).
- Produces: nada consumido por tasks posteriores.

- [ ] **Step 1: Escrever os testes principais**

```tsx
it("agrupa itens pendentes por missão, não por categoria", () => {
  const pending = [
    { ...baseItem, id: "1", name: "Arroz", mission: "abastecimento", category: null },
    { ...baseItem, id: "2", name: "Presente", mission: "ocasiao", category: null },
  ];
  render(<ComprasMercado pending={pending} purchased={[]} categories={[]} history={[]} />);
  expect(screen.getByText("ABASTECIMENTO")).toBeInTheDocument();
  expect(screen.getByText("OCASIÃO")).toBeInTheDocument();
});
it("item sem missão aparece num grupo 'sem missão' visível, nunca some", () => {
  const pending = [{ ...baseItem, id: "1", name: "Legado", mission: null, category: null }];
  render(<ComprasMercado pending={pending} purchased={[]} categories={[]} history={[]} />);
  expect(screen.getByText("Legado")).toBeInTheDocument();
});
it("chips de categoria continuam disponíveis como filtro secundário", () => {
  const categories = [{ id: "c1", name: "Limpeza", icon: "package", default_slug: null, sort_order: 0 }];
  const pending = [{ ...baseItem, id: "1", name: "Sabão", mission: "abastecimento", category: categories[0], category_id: "c1" }];
  render(<ComprasMercado pending={pending} purchased={[]} categories={categories} history={[]} />);
  expect(screen.getByRole("button", { name: "Limpeza" })).toBeInTheDocument();
});
```

- [ ] **Step 2: Rodar e confirmar falha.**

- [ ] **Step 3: Implementar**

Portar de `shopping-list.tsx` (versão pré-Task 7, ver histórico do git) a
busca, o toggle de formulário (removido — agora é o sheet do shell),
`groupByCategory` → renomear para `groupByMission` agrupando por
`item.mission ?? "sem_missao"` em vez de `item.category_id`, ordenando pela
ordem fixa de `MISSIONS` + o grupo "sem missão" por último; dentro de cada
grupo, renderizar `MissionHead` (só quando o filtro é "Tudo" — handoff usa
`MissionHead` como cabeçalho de grupo sempre que há mais de um grupo
visível) + `ShoppingItemRow`. Adicionar: `MissionFilter` (contagens por
missão) + `MissionSummary` (allLabel: `` `${missõesComItem} missões ·
${pending.length + purchased.length} itens pendentes` ``, ajustar
pluralização) acima da lista; manter a linha de chips de categoria existente
(hoje em `shopping-list.tsx` linhas 292-320) como filtro secundário,
combinando com o filtro de missão (E lógico, como o código atual já faz com
`filterMission`/`filterCategoryId`); mover `HistoryRecover` para dentro
deste componente, entre a lista de pendentes e a seção de comprados.
Adicionar a linha de pills `{n} pendentes` / `compartilhada com N` e o botão
"Abrir modo mercado" (`Link` para `/compras/modo`) — handoff linhas 102-103
(o botão compartilhado substitui o antigo "Modo compra").

- [ ] **Step 4: Rodar e confirmar que passa.**

- [ ] **Step 5: Commit**

```bash
git add src/features/shopping/components/compras-mercado.tsx src/features/shopping/components/compras-mercado.test.tsx
git commit -m "feat(shopping): segmento Mercado agrupado por missão"
```

---

## Task 9: Segmento Listas

**Files:**
- Modify: `src/features/shopping/components/compras-listas.tsx` (substitui
  o stub da Task 7)
- Create: `src/features/shopping/components/compras-listas.test.tsx`

**Interfaces:**
- Consumes: `ComprasListasProps` (Task 7); `MissionFilter`, `MissionSummary`
  (Task 3); `MissionHead` (Task 4); `NamedListsSection` (existente,
  conteúdo promovido).

- [ ] **Step 1: Escrever os testes principais**

```tsx
it("mostra o MissionFilter e as listas agrupadas por missão", () => {
  const lists = [
    { ...baseList, id: "1", name: "Churrasco", mission: "ocasiao" },
    { ...baseList, id: "2", name: "Mercado do mês", mission: "mes" },
  ];
  render(<ComprasListas lists={lists} categories={[]} />);
  expect(screen.getByText("Churrasco")).toBeInTheDocument();
  expect(screen.getByText("Mercado do mês")).toBeInTheDocument();
});
it("filtrar por uma missão esconde listas de outra missão", async () => {
  const lists = [
    { ...baseList, id: "1", name: "Churrasco", mission: "ocasiao" },
    { ...baseList, id: "2", name: "Mercado do mês", mission: "mes" },
  ];
  render(<ComprasListas lists={lists} categories={[]} />);
  await userEvent.click(screen.getByRole("button", { name: /ocasião/i }));
  expect(screen.getByText("Churrasco")).toBeInTheDocument();
  expect(screen.queryByText("Mercado do mês")).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Rodar e confirmar falha.**

- [ ] **Step 3: Implementar**

Promover `<NamedListsSection lists={lists} categories={categories} />` para
o conteúdo principal, adicionando acima: `MissionFilter` (contagem = número
de listas por missão, não itens) + `MissionSummary` (allLabel:
`` `${missõesComLista} missões · ${lists.length} listas · ${totalItensPendentes} itens pendentes` ``,
handoff linha 78) + agrupar as listas renderizadas por `MissionHead` quando
o filtro é "Tudo". `named-lists-section.tsx` não precisa de nenhuma mudança
aqui: seu badge de missão no card já usa `MISSION_LABELS`, atualizado na
Task 2. Rodapé: dois botões lado a lado — "Evento com lista" (`Link` para
`/rotina`, já que não existe rota dedicada de criação de evento hoje — ver
nota abaixo) e "Modo mercado" (`Link` para `/compras/modo`), handoff
linha 90.

**Nota de escopo:** `EventForm` hoje só existe embutido em
`src/features/tasks/components/task-list.tsx` (tela Rotina), sem rota
própria. Construir um link direto para abrir o formulário de evento a
partir de Compras é trabalho de roteamento fora do escopo desta frente — o
botão "Evento com lista" linka para `/rotina` por ora.

- [ ] **Step 4: Rodar e confirmar que passa.**

- [ ] **Step 5: Commit**

```bash
git add src/features/shopping/components/compras-listas.tsx src/features/shopping/components/compras-listas.test.tsx src/features/shopping/components/named-lists-section.tsx
git commit -m "feat(shopping): segmento Listas agrupado por missão"
```

---

## Task 10: Modo mercado — subsistema de filtro completo

**Files:**
- Modify: `src/features/shopping/components/shopping-mode.tsx`
- Create: `src/features/shopping/components/shopping-mode.test.tsx`
- Create: `src/features/shopping/mm-tag-contrast.test.ts`
- Modify: `src/styles/design-system.css` (adiciona `.mm-top`, `.mm-miss`,
  `.mm-mchip`, `.mm-item`, `.mm-tag` — handoff linhas 122-145)

**Interfaces:**
- Consumes: `MISSIONS`, `MISSION_LABELS` (Task 2); `MISSION_DOT` (Task 2).
- Produces: nada consumido por tasks posteriores (última tela do escopo).

- [ ] **Step 1: Escrever os testes principais**

```tsx
it("título é dinâmico: 'Mercado do mês' em Tudo, nome da missão quando filtrado", async () => {
  const pending = [{ ...baseItem, id: "1", name: "Arroz", mission: "abastecimento" }];
  render(<ShoppingMode pending={pending} purchased={[]} categories={[]} />);
  expect(screen.getByText("Mercado do mês")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /abastecimento/i }));
  expect(screen.getByText("Abastecimento")).toBeInTheDocument();
});
it("contador e progresso recalculam pelo escopo filtrado, não pelo total", async () => {
  const pending = [
    { ...baseItem, id: "1", name: "Arroz", mission: "abastecimento" },
    { ...baseItem, id: "2", name: "Presente", mission: "ocasiao" },
  ];
  const purchased = [{ ...baseItem, id: "3", name: "Feijão", mission: "abastecimento", is_purchased: true }];
  render(<ShoppingMode pending={pending} purchased={purchased} categories={[]} />);
  expect(screen.getByText("1 / 3")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /abastecimento/i }));
  expect(screen.getByText("1 / 2")).toBeInTheDocument();
});
it("etiqueta de missão no item só aparece com filtro Tudo", async () => {
  const pending = [{ ...baseItem, id: "1", name: "Arroz", mission: "abastecimento" }];
  render(<ShoppingMode pending={pending} purchased={[]} categories={[]} />);
  expect(screen.getByText("Abastecimento", { selector: ".mm-tag" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /abastecimento/i }));
  expect(screen.queryByText("Abastecimento", { selector: ".mm-tag" })).not.toBeInTheDocument();
});
```

- [ ] **Step 2: Rodar e confirmar falha.**

- [ ] **Step 3: Implementar**

Trocar `groupByCategory` por agrupamento simples por missão (sem
`MissionHead` aqui — a barra `.mm-miss` já cumpre esse papel, handoff linha
132-136: chips com ponto + contador, primeiro chip "tudo" com o total de
pendentes, `flex-wrap`). Estado local `filterMission: Mission | null`
(independente do filtro da aba Mercado — não recebido via props). Título:
`filterMission ? MISSION_LABELS[filterMission] : "Mercado do mês"`. Contador
e barra de progresso: recalcular sobre `scopedItems = filterMission ?
allItems.filter(i => i.mission === filterMission) : allItems` em vez de
`allItems`. Etiqueta `.mm-tag` por item: renderizar só quando
`filterMission === null` (ruling 2 do design doc).

- [ ] **Step 4: Rodar e confirmar que passa.**

- [ ] **Step 5: Escrever o teste de contraste da `.mm-tag`**

A etiqueta usa `rgba(255,255,255,.52)` sobre `#111017` (handoff sugere
`.52` como piso — linha 143 e ruling 6 do design doc). O harness existente
em `src/app/tokens.contrast.test.ts` só resolve tokens nomeados em hex, não
serve para um `rgba()` literal — escrever um teste à parte com a mesma
fórmula:

```ts
// src/features/shopping/mm-tag-contrast.test.ts
function luminance(r: number, g: number, b: number): number { /* mesma fórmula de tokens.contrast.test.ts */ }
function blendWhiteOverBg(alpha: number, bg: [number, number, number]): [number, number, number] { /* alpha*255 + (1-alpha)*bgChannel, por canal */ }

it("etiqueta .mm-tag (branco a .52 de opacidade) sobre #111017 tem contraste >= 4.5", () => {
  const bg: [number, number, number] = [0x11, 0x10, 0x17];
  const fg = blendWhiteOverBg(0.52, bg);
  const contrast = (luminance(...fg) + 0.05) / (luminance(...bg) + 0.05); // maior sobre menor
  expect(contrast).toBeGreaterThanOrEqual(4.5);
});
```

(Confirmado por cálculo manual durante o design: `.52` dá ~5.67:1 — o teste
deve confirmar isso, não um valor arbitrário.) Se o teste falhar por erro de
arredondamento na implementação, subir a opacidade até passar, nunca abaixar
de `.52`.

- [ ] **Step 6: Rodar e confirmar que passa.**

- [ ] **Step 7: Commit**

```bash
git add src/features/shopping/components/shopping-mode.tsx src/features/shopping/components/shopping-mode.test.tsx src/features/shopping/mm-tag-contrast.test.ts src/styles/design-system.css
git commit -m "feat(shopping): modo mercado com filtro por missão"
```

---

## Final check (depois da Task 10)

- [ ] `npx vitest run` — suíte inteira passa.
- [ ] `npm run typecheck`.
- [ ] `npm run db:test`.
- [ ] `grep -rn "reposicao\|ocasioes" src/ supabase/` — deve retornar vazio
  (nenhum valor antigo esquecido em código ou teste).
