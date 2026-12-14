# Ajustes de UI/UX e Melhorias — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Corrigir os bugs/ajustes visuais da auditoria de interface e preparar, com arquitetura aprovada antes do código, as duas funcionalidades novas (vínculo Evento ↔ Compras e tela unificada de Membros).

**Architecture:** Parte A são tasks diretas (TDD, uma entrega testável por task), cada uma isolada em sua tela. Parte B traz **propostas de arquitetura** para os dois itens novos; nenhuma linha de código da Parte B é escrita antes da aprovação, e as tasks B são detalhadas só depois disso. O autocomplete da Parte A (Task 7) é construído como peça reutilizável porque a Parte B1 depende dele.

**Tech Stack:** Next.js 16.4 (App Router, server actions), React 19.3, Supabase (Postgres + RLS + RPC), Tailwind 4, `radix-ui`, `lucide-react`, Vitest + Testing Library (jsdom).

**Spec:** "MORANO — Especificação de Ajustes e Melhorias (UI/UX & Funcionalidades)" (PDF anexado na conversa de 2026-11-23; não está no repositório). Valores relevantes copiados em Global Constraints.

**Branch:** criar `feat/ajustes-ui-especificacao` a partir de `main` (depois do merge de `fix/cursor-texto-interface`). As mudanças não commitadas em `casa/page.tsx` e `occurrence-detail.tsx` são só fim de linha (CRLF) — não misturar nos commits deste plano.

## Global Constraints

- Saudação: `5 ≤ h < 12 → "Bom dia"`, `12 ≤ h < 18 → "Boa tarde"`, senão `"Boa noite"`; formato `"<Saudação>, <PrimeiroNome>"`; sem nome → `"Olá"`.
- Horários exibidos no módulo Rotina: máscara `HH:mm` (`22:00:00` → `22:00`).
- Placeholder da busca em Compras: `"Buscar na lista…"` (o projeto usa reticências tipográficas `…` em todos os placeholders; manter o padrão).
- Autocomplete: dropdown a partir do **2º caractere**, **debounce 300 ms**, fontes = catálogo + itens históricos da casa; selecionar preenche **categoria e unidade padrão**.
- Botão `+ Adicionar produto` imediatamente abaixo da busca e antes das categorias.
- Botão "Voltar" das telas de convite → raiz "Minha Casa" = rota **`/casa`** (a spec cita `/minha-casa`, que não existe no app).
- Ícones só `lucide-react`, traço `1.75`, sem emoji; ações de adicionar usam o verde `--add` (`bg-add`, `variant="add"`).
- Textos de interface em pt-BR.
- Testes: `npx vitest run <arquivo>`; antes de cada commit também `npm run typecheck` e `npm run lint`.

## Review Focus

1. **Acentos e caixa no autocomplete** — digitar `acucar` deve sugerir `Açúcar`; `LEI` deve sugerir `Leite`. → teste em Task 7.
2. **Evento de vários dias que atravessa a semana** — um evento de sexta a terça aparece em sex/sáb/dom da semana 1 e em seg/ter da semana 2, nunca fora dela. → teste em Task 6.
3. **Notificação nova depois de já ter aberto a central** — o ponto do sino volta a aparecer quando surge um item que não estava na última abertura, e some quando os itens vistos são resolvidos. → teste em Task 5.
4. **Fuso da casa ≠ fuso do servidor** — às 13:00 UTC a saudação em São Paulo é "Bom dia", não "Boa tarde". → teste em Task 1.
5. **Evento sem horário** — o chip não mostra horário nenhum (nem `null`, nem `--:--`). → teste em Task 2.

---

# PARTE A — Tasks diretas

### Task 1: Saudação dinâmica no card "Resumo da casa"

**Files:**
- Modify: `src/lib/day-period/index.ts`
- Modify: `src/app/(app)/inicio/page.tsx:79-83` (HERO_THEME.label), `:176-177` (firstName), `:330` (texto)
- Test: `src/lib/day-period/day-period.test.ts`

**Interfaces:**
- Produces: `GREETING_LABEL: Record<HeroPeriod, string>`; `greetingFor(period: HeroPeriod, fullName: string | null | undefined): string`

- [ ] **Step 1: Write the failing test** (append to `day-period.test.ts`)

```ts
describe("greetingFor", () => {
  it.each([
    ["morning", "Bom dia, Gustavo"],
    ["afternoon", "Boa tarde, Gustavo"],
    ["night", "Boa noite, Gustavo"],
  ] as const)("%s → %s", (p, expected) => expect(greetingFor(p, "Gustavo Lima")).toBe(expected));

  it("sem nome usa Olá", () => {
    expect(greetingFor("afternoon", null)).toBe("Olá");
    expect(greetingFor("night", "   ")).toBe("Olá");
  });

  it("usa o fuso da casa", () => {
    const now = new Date("2026-11-23T13:00:00Z");
    expect(greetingFor(getHeroPeriod("America/Sao_Paulo", now), "Ana")).toBe("Bom dia, Ana");
  });
});
```

- [ ] **Step 2: Run** `npx vitest run src/lib/day-period` — Expected: FAIL, `greetingFor is not exported`.
- [ ] **Step 3: Implement** `GREETING_LABEL` e `greetingFor` em `src/lib/day-period/index.ts` (primeiro nome = primeiro token após `trim().split(/\s+/)`). Em `inicio/page.tsx`: `HERO_THEME[*].label` passa a ler `GREETING_LABEL[period]`; trocar `Olá, {firstName}` por `{greetingFor(period, fullName)}`; o `firstName` com fallback `"você"` sai se não tiver outro uso. O ícone continua `theme.Icon` (mesmo período → coerente).
- [ ] **Step 4: Run** `npx vitest run src/lib/day-period` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(inicio): saudação dinâmica por período no fuso da casa`

---

### Task 2: Horários em HH:mm no módulo Rotina

**Files:**
- Modify: `src/features/events/components/event-chip.tsx:55-57`
- Modify: `src/features/tasks/components/calendar-view.tsx:226-228`
- Modify: `src/features/events/components/event-form.tsx:270,292` (defaultValue dos `<input type="time">`)
- Test: `src/features/events/components/event-chip.test.tsx` (novo)

**Interfaces:**
- Consumes: `formatTime(t: string | null | undefined): string | null` de `src/features/tasks/rotina-format.ts` (já existe).

- [ ] **Step 1: Write the failing test**

```tsx
const base = { id: "e1", home_id: "h1", title: "Teste", event_type: "visita", start_date: "2026-11-23",
  end_date: null, start_time: "22:00:00", end_time: null, description: null, created_at: "" } as const;

it("mostra o horário sem segundos", () => {
  render(<EventChip event={base} />);
  expect(screen.getByText("22:00")).toBeInTheDocument();
  expect(screen.queryByText("22:00:00")).toBeNull();
});
it("sem horário não mostra nada de hora", () => {
  const { container } = render(<EventChip event={{ ...base, start_time: null }} />);
  expect(container.textContent).not.toMatch(/\d{2}:\d{2}|null/);
});
```

- [ ] **Step 2: Run** `npx vitest run src/features/events` — Expected: FAIL no primeiro teste.
- [ ] **Step 3: Implement** — usar `formatTime(...)` nos três arquivos (no form: `formatTime(initialValues?.start_time) ?? ""`).
- [ ] **Step 4: Run** o teste — PASS. Depois `grep -rnE "\{(event|e)\.(start|end)_time\}" src` — Expected: nenhuma saída.
- [ ] **Step 5: Commit** `fix(rotina): exibir horários em HH:mm`

---

### Task 3: Compras — placeholder "Buscar na lista…" e botão de adicionar no topo

**Files:**
- Modify: `src/features/shopping/components/shopping-list.tsx:222-262` (busca) e `:303-337` (bloco "Add item")
- Test: `src/features/shopping/components/shopping-list.test.tsx` (novo)

**Interfaces:** nenhuma nova.

- [ ] **Step 1: Write the failing test** — mockar os módulos de server actions importados pela árvore (`vi.mock` de `@/features/shopping/actions`, `actions-categories`, `actions-lists`, `actions-share` com funções `vi.fn()`); renderizar `ShoppingList` com 1 categoria "Alimentação" e 1 item pendente "Leite".

```tsx
it("busca explica que filtra a lista", () => {
  renderList();
  expect(screen.getByPlaceholderText("Buscar na lista…")).toBeInTheDocument();
  expect(screen.getByRole("searchbox", { name: "Buscar na lista" })).toBeInTheDocument();
});
it("botão de adicionar vem logo depois da busca e antes das categorias", () => {
  renderList();
  const search = screen.getByRole("searchbox");
  const add = screen.getByRole("button", { name: /Adicionar produto/ });
  const category = screen.getByText("Alimentação");
  expect(search.compareDocumentPosition(add) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(add.compareDocumentPosition(category) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
```

- [ ] **Step 2: Run** `npx vitest run src/features/shopping/components/shopping-list.test.tsx` — Expected: FAIL (placeholder antigo).
- [ ] **Step 3: Implement** — placeholder `"Buscar na lista…"`, `aria-label="Buscar na lista"`; mover o `<div>` do bloco "Add item" (botão **e** formulário aberto) para logo abaixo da busca (com lista vazia, onde a busca não aparece, ele fica no mesmo ponto, acima das categorias). Nada muda na lógica.
- [ ] **Step 4: Run** o teste — PASS.
- [ ] **Step 5: Commit** `fix(compras): busca "Buscar na lista…" e adicionar produto no topo`

---

### Task 4: Membros — "Voltar" para Minha Casa e cabeçalho sem overflow

**Files:**
- Modify: `src/components/feedback/page-header.tsx`
- Modify: `src/app/(app)/casa/membros/convidar/page.tsx:34`, `src/app/(app)/casa/membros/convites/page.tsx:38` (`href="/casa"`)
- Modify: `src/app/(app)/casa/membros/page.tsx:36` (`flex gap-2` → `flex flex-wrap gap-2`)
- Test: `src/components/feedback/feedback.test.tsx`

**Interfaces:** `PageHeader` mantém a mesma assinatura.

- [ ] **Step 1: Write the failing test**

```tsx
it("PageHeader quebra linha em vez de vazar", () => {
  render(<PageHeader title="Membros" actions={<><button>A</button><button>B</button></>} />);
  const header = screen.getByRole("banner");
  expect(header.className).toMatch(/flex-wrap/);
  expect(screen.getByText("A").parentElement!.className).toMatch(/flex-wrap/);
});
```

- [ ] **Step 2: Run** `npx vitest run src/components/feedback` — FAIL.
- [ ] **Step 3: Implement** — header `flex flex-wrap items-center justify-between gap-x-3 gap-y-2`, título `min-w-0`, actions `flex flex-wrap items-center gap-2`; "Voltar" das duas telas de convite aponta para `/casa`. (A tela de permissões continua voltando para `/casa/membros`, que é a mãe dela.)
- [ ] **Step 4: Run** o teste — PASS. Verificar no `npm run dev` em 360 px de largura: botões do cabeçalho de `/casa/membros` quebram de linha, sem corte.
- [ ] **Step 5: Commit** `fix(membros): voltar para Minha Casa e cabeçalho responsivo`

> A Task B2 vai substituir `/convidar` e `/convites` por redirects; o conserto do `PageHeader` continua valendo para o app todo.

---

### Task 5: Sino de notificações abre a central

Decisão tomada (sem backend novo): **a central lista os mesmos itens de "Pede atenção" do Início** (tarefas atrasadas, cuidados vencendo, reposições). "Lida" = chaves vistas na última abertura, guardadas em `localStorage` por casa. Se você quiser notificações persistentes no banco (push, histórico, entre aparelhos), vira item novo de arquitetura.

**Files:**
- Create: `src/features/notifications/seen.ts`, `src/features/notifications/seen.test.ts`
- Create: `src/features/notifications/notification-bell.tsx`, `src/features/notifications/notification-bell.test.tsx`
- Modify: `src/app/(app)/inicio/page.tsx:288-303` (trocar o `<button>` pelo componente)

**Interfaces:**
- Produces:
  - `type NotificationItem = { key: string; href: string; title: string; meta: string; badge: string; tone: "warn" | "amber" | "neutral" }` (serializável; o `Icon` do `AttentionItem` não vai para o cliente)
  - `seenStorageKey(homeId: string): string` → `"morano:notificacoes:vistas:<homeId>"`
  - `unseenKeys(current: readonly string[], seen: readonly string[]): string[]`
  - `<NotificationBell homeId: string; items: NotificationItem[] />`

- [ ] **Step 1: Write the failing tests**

```ts
// seen.test.ts
it("só conta o que não estava na última abertura", () => {
  expect(unseenKeys(["a", "b", "c"], ["a", "b"])).toEqual(["c"]);
  expect(unseenKeys(["a"], ["a", "x"])).toEqual([]);
  expect(unseenKeys([], [])).toEqual([]);
});
```

```tsx
// notification-bell.test.tsx
const items = [{ key: "occ-1", href: "/rotina/ocorrencia/1", title: "Lavar roupas", meta: "ontem", badge: "Atrasada", tone: "warn" }];
it("abre a central, lista os itens e limpa o ponto", async () => {
  render(<NotificationBell homeId="h1" items={items} />);
  const bell = screen.getByRole("button", { name: /Notificações, 1 nova/ });
  await userEvent.click(bell);
  expect(screen.getByRole("dialog", { name: "Notificações" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Lavar roupas/ })).toHaveAttribute("href", "/rotina/ocorrencia/1");
  expect(JSON.parse(localStorage.getItem("morano:notificacoes:vistas:h1")!)).toEqual(["occ-1"]);
  expect(screen.getByRole("button", { name: "Notificações" })).toBeInTheDocument();
});
it("item novo depois da abertura volta a marcar", () => {
  localStorage.setItem("morano:notificacoes:vistas:h1", JSON.stringify(["occ-1"]));
  render(<NotificationBell homeId="h1" items={[...items, { ...items[0], key: "mnt-2", title: "Filtro" }]} />);
  expect(screen.getByRole("button", { name: /1 nova/ })).toBeInTheDocument();
});
it("sem itens mostra estado vazio", async () => {
  render(<NotificationBell homeId="h1" items={[]} />);
  await userEvent.click(screen.getByRole("button", { name: "Notificações" }));
  expect(screen.getByText("Nada pedindo atenção agora.")).toBeInTheDocument();
});
```

- [ ] **Step 2: Run** `npx vitest run src/features/notifications` — FAIL (módulos não existem).
- [ ] **Step 3: Implement** — `NotificationBell` (client) usa `Dialog` de `radix-ui`: abaixo de `md` é um painel ancorado embaixo (drawer, `inset-x-0 bottom-0 rounded-t-[20px]`); a partir de `md`, painel flutuante no canto superior direito (`w-[360px]`). Lê as chaves vistas em `useEffect` (evita divergência de hidratação: antes de montar, sem ponto). Ao abrir, grava `items.map(i => i.key)`. `aria-label` do botão: `"Notificações"` ou `"Notificações, N nova(s)"`. Linhas reaproveitam o visual de `AttentionRow` (tom/badge). No Início, passar `attention.map(({ Icon, ...rest }) => rest)` e `home.id`.
- [ ] **Step 4: Run** os testes — PASS.
- [ ] **Step 5: Commit** `feat(inicio): central de notificações no sino`

---

### Task 6: Eventos aparecem na aba "Semana"

**Files:**
- Modify: `src/features/tasks/rotina-format.ts` (mover `eventCovers` de `task-list.tsx:89` para cá e exportar; criar `groupEventsByDay`)
- Modify: `src/features/tasks/components/task-list.tsx:419-425` (nova seção entre `WeekOverview` e categorias)
- Modify: `src/features/events/components/event-chip.tsx` (prop `showKindTag?: boolean`)
- Test: `src/features/tasks/rotina-format.test.ts`

**Interfaces:**
- Produces:
  - `eventCovers(e: Pick<Event, "start_date" | "end_date">, date: string): boolean`
  - `groupEventsByDay<E extends Pick<Event, "start_date" | "end_date" | "start_time" | "title">>(events: E[], weekDates: string[]): Array<{ date: string; events: E[] }>` — só dias com evento, na ordem da semana; dentro do dia por `timeSortKey(start_time)` e depois título.
  - `EventChip` com `showKindTag` renderiza um selo `"Evento"` antes do tipo.

- [ ] **Step 1: Write the failing test**

```ts
const week = ["2026-11-23","2026-11-24","2026-11-25","2026-11-26","2026-11-27","2026-11-28","2026-11-29"];
const ev = (title: string, start_date: string, end_date: string | null = null, start_time: string | null = null) =>
  ({ title, start_date, end_date, start_time });

it("agrupa por dia, ordena por horário e ignora dias vazios", () => {
  const r = groupEventsByDay([ev("Jantar", "2026-11-25", null, "20:00:00"), ev("Visita", "2026-11-25", null, "09:00:00")], week);
  expect(r).toEqual([{ date: "2026-11-25", events: [expect.objectContaining({ title: "Visita" }), expect.objectContaining({ title: "Jantar" })] }]);
});
it("evento de vários dias aparece só nos dias desta semana", () => {
  const r = groupEventsByDay([ev("Viagem", "2026-11-27", "2026-12-01")], week);
  expect(r.map((d) => d.date)).toEqual(["2026-11-27", "2026-11-28", "2026-11-29"]);
});
it("evento que começou na semana anterior também aparece", () => {
  expect(groupEventsByDay([ev("Obra", "2026-11-20", "2026-11-24")], week).map((d) => d.date)).toEqual(["2026-11-23", "2026-11-24"]);
});
```

- [ ] **Step 2: Run** `npx vitest run src/features/tasks/rotina-format.test.ts` — FAIL.
- [ ] **Step 3: Implement** — na visão Semana, se `groupEventsByDay(events, weekDates).length > 0`, renderizar seção com título `"Eventos da semana"` (ícone `CalendarDays`), cada dia com `formatShortDate(date)` e os `EventChip showKindTag` envolvidos em `Link` para `buildHref({ view: "dia", date })`. Filtros de membro/cômodo não se aplicam a eventos. O estado vazio "Nada planejado para esta semana." só aparece se não houver tarefas **nem** eventos.
- [ ] **Step 4: Run** o teste — PASS; conferir no `npm run dev` em `/rotina?view=semana`.
- [ ] **Step 5: Commit** `feat(rotina): eventos na visão da semana`

---

### Task 7: Autocomplete de produtos (motor compartilhado) + correção da regressão em Compras

**Files:**
- Create: `src/features/shopping/suggest.ts`, `src/features/shopping/suggest.test.ts`
- Create: `src/lib/use-debounced-value.ts`, `src/lib/use-debounced-value.test.ts`
- Create: `src/features/shopping/components/product-autocomplete.tsx`, `src/features/shopping/components/product-autocomplete.test.tsx`
- Modify: `src/features/shopping/components/add-item-form.tsx` (usar o componente; `unit` vira estado controlado)
- Modify: `src/features/shopping/components/shopping-list.tsx:66-70,320-325` (montar as fontes com `lists`, `purchased` e `history`)

**Interfaces:**
- Produces:
  - `SUGGEST_MIN_CHARS = 2`, `SUGGEST_DEBOUNCE_MS = 300`
  - `type ShoppingUnit = Database["public"]["Enums"]["shopping_unit"]`
  - `type ProductSuggestion = { name: string; categoryId: string | null; unit: ShoppingUnit | null; source: "casa" | "catalogo" }`
  - `type HomeProduct = { name: string; category_id: string | null; unit?: string | null }`
  - `type SuggestionSources = { home: HomeProduct[]; categories: Array<{ id: string; default_slug: string | null }> }` (o catálogo `SHOPPING_CATALOG` é importado dentro do módulo)
  - `suggestProducts(query: string, sources: SuggestionSources, limit = 8): ProductSuggestion[]`
  - `useDebouncedValue<T>(value: T, delayMs: number): T`
  - `<ProductAutocomplete name: string; value: string; onValueChange(v: string): void; onSelect(s: ProductSuggestion): void; sources: SuggestionSources; placeholder: string; inputProps?: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "name"> />` — combobox ARIA (`role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`; ↑/↓/Enter/Esc).

- [ ] **Step 1: Reproduzir a regressão** — `npm run dev`, `/compras` → "Adicionar produto", digitar `le`, `acu`, `Lei`. Anotar o que falha (sem dropdown? dropdown sem acento? atrás de outro elemento?) e a causa encontrada; ela vai na mensagem do commit. Se a causa não for coberta pelos testes abaixo, adicionar um teste que a reproduza antes de seguir.

- [ ] **Step 2: Write the failing tests**

```ts
// suggest.test.ts
const categories = [{ id: "cat-ali", default_slug: "alimentacao" }];
const home = [{ name: "Leite", category_id: "cat-ali", unit: "l" }];

it("precisa de 2 caracteres", () => expect(suggestProducts("l", { home, categories })).toEqual([]));
it("ignora acento e caixa", () =>
  expect(suggestProducts("ACU", { home: [], categories }).map((s) => s.name)).toContain("Açúcar"));
it("item da casa vem primeiro, com unidade e categoria", () => {
  const [first] = suggestProducts("lei", { home, categories });
  expect(first).toEqual({ name: "Leite", categoryId: "cat-ali", unit: "l", source: "casa" });
});
it("não repete nome que já veio da casa", () =>
  expect(suggestProducts("leite", { home, categories }).filter((s) => s.name === "Leite")).toHaveLength(1));
it("começa-com antes de contém", () => {
  const names = suggestProducts("leite", { home: [], categories }).map((s) => s.name);
  expect(names.indexOf("Leite")).toBeLessThan(names.indexOf("Creme de leite"));
});
it("unidade inválida vira null", () =>
  expect(suggestProducts("xa", { home: [{ name: "Xampu", category_id: null, unit: "frasco" }], categories })[0]!.unit).toBeNull());
```

```ts
// use-debounced-value.test.ts — vi.useFakeTimers(); renderHook
it("só entrega o valor depois de 300 ms parado", () => {
  const { result, rerender } = renderHook(({ v }) => useDebouncedValue(v, 300), { initialProps: { v: "l" } });
  rerender({ v: "le" });
  act(() => vi.advanceTimersByTime(299));
  expect(result.current).toBe("l");
  act(() => vi.advanceTimersByTime(1));
  expect(result.current).toBe("le");
});
```

```tsx
// product-autocomplete.test.tsx — vi.useFakeTimers({ shouldAdvanceTime: true })
it("sugere após debounce e entrega unidade/categoria ao selecionar", async () => {
  const onSelect = vi.fn();
  render(<Harness onSelect={onSelect} sources={{ home, categories }} />); // Harness guarda value em useState
  await userEvent.type(screen.getByRole("combobox"), "le");
  expect(screen.queryByRole("option")).toBeNull();
  act(() => vi.advanceTimersByTime(300));
  await userEvent.click(screen.getByRole("option", { name: /Leite/ }));
  expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ name: "Leite", unit: "l", categoryId: "cat-ali" }));
});
```

- [ ] **Step 3: Run** `npx vitest run src/features/shopping src/lib/use-debounced-value.test.ts` — FAIL (módulos não existem).
- [ ] **Step 4: Implement** `suggest.ts` (normalizar com `normalizeName` de `dedupe.ts`; ordem: casa-começa-com, catálogo-começa-com, casa-contém, catálogo-contém; dedupe por nome normalizado; unidade só se for um valor do enum), o hook e o componente. Em `AddItemForm`: trocar o `<Input name="name">` + `<ul>` pelo `ProductAutocomplete`; `onSelect` faz `setCategoryId`, `setUnit` (se `unit`), e expande Detalhes como hoje. O `<select name="unit">` passa a `value={unit}`. Em `ShoppingList`, `sources.home` = itens das listas nomeadas + `purchased` + `history` (com `unit`).
- [ ] **Step 5: Run** os testes — PASS; repetir a reprodução do Step 1 no navegador.
- [ ] **Step 6: Commit** `fix(compras): restaurar autocomplete (debounce 300ms, acentos, unidade)` + causa da regressão no corpo.

---

### Task 8: Autocomplete no "Precisa de algum produto?" da tarefa

**Files:**
- Create: `src/features/tasks/components/shopping-shortcut.tsx` (extrair `ShoppingShortcut` de `occurrence-detail.tsx:317-…`)
- Create: `src/features/tasks/components/shopping-shortcut.test.tsx`
- Modify: `src/features/tasks/components/occurrence-detail.tsx` (importar o novo arquivo; nova prop `productSources`)
- Modify: `src/app/(app)/rotina/ocorrencia/[id]/page.tsx` (buscar fontes no mesmo `Promise.all`)

**Interfaces:**
- Consumes: `ProductAutocomplete`, `SuggestionSources`, `ProductSuggestion` (Task 7); `getCategories`, `getShoppingItems`, `getShoppingHistorySessions` + `historyProducts` (existentes).
- Produces: `<ShoppingShortcut taskTitle: string; roomId: string | null; sources: SuggestionSources />`; `OccurrenceDetailView` ganha `productSources: SuggestionSources`.

- [ ] **Step 1: Write the failing test** — mockar `@/features/shopping/actions` (`addItem: vi.fn().mockResolvedValue({ status: "success" })`).

```tsx
it("selecionar sugestão envia categoria e unidade", async () => {
  render(<ShoppingShortcut taskTitle="Organizar cozinha" roomId={null} sources={{ home, categories }} />);
  await userEvent.click(screen.getByRole("button", { name: "Adicionar à lista" })); // abre o form, como hoje
  await userEvent.type(screen.getByRole("combobox"), "le");
  act(() => vi.advanceTimersByTime(300));
  await userEvent.click(screen.getByRole("option", { name: /Leite/ }));
  const form = screen.getByRole("combobox").closest("form")!;
  const fd = new FormData(form);
  expect(fd.get("category_id")).toBe("cat-ali");
  expect(fd.get("unit")).toBe("l");
  expect(fd.get("notes")).toBe("Para: Organizar cozinha");
});
```

- [ ] **Step 2: Run** `npx vitest run src/features/tasks/components/shopping-shortcut.test.tsx` — FAIL.
- [ ] **Step 3: Implement** — extrair o componente sem mudar o visual; trocar o `<input name="name">` por `ProductAutocomplete` com placeholder `"Ex.: detergente"`; hidden inputs `category_id`/`unit` só quando houver valor selecionado (digitar de novo limpa). Na página, adicionar as três leituras ao `Promise.all` existente (sem round-trip sequencial novo).
- [ ] **Step 4: Run** o teste — PASS; conferir em `/rotina/ocorrencia/<id>`.
- [ ] **Step 5: Commit** `feat(rotina): autocomplete no atalho de compras da tarefa`

---

# PARTE B — Propostas de arquitetura (aprovar antes de codar)

## B1. Vínculo Evento ↔ Compras

**O que a spec pede:** seção "Itens / Compras necessárias" no formulário do evento; ao salvar, os itens entram na Lista de Compras com o rótulo do evento de origem ("Leite de Amêndoas — Vinculado a: Visita Teste").

**Opções**

| | Como vincula | Prós | Contras |
|---|---|---|---|
| **A (recomendada)** | Coluna `shopping_items.event_id uuid null references events(id) on delete set null` | Vínculo real: renomear o evento atualiza o rótulo; o evento lista seus itens; dá para filtrar Compras por evento depois | Uma migration + mudança de assinatura da RPC `add_shopping_item` |
| B | Texto em `notes` ("Para: Visita Teste"), como o atalho da tarefa já faz | Zero migration | Não é vínculo: renomear/excluir o evento não reflete; o evento não sabe quais itens tem |

**Proposta (opção A)**

- **Banco** (`supabase/migrations/20261124000000_shopping_event_link.sql`): coluna `event_id` + índice; recriar `add_shopping_item(..., p_event_id uuid default null)` mantendo grants e checagem `can_manage_shopping`. Na soma com item pendente já existente: `event_id = coalesce(event_id, p_event_id)` (não rouba o vínculo de outro evento). Teste pgTAP em `supabase/tests/04_shopping_attachments.test.sql` (insert com evento, merge, `on delete set null`).
- **Salvar evento:** o form manda `items` (JSON `[{ name, quantity, unit, category_id }]`, máx. 20). `createEvent`/`updateEvent` inserem/atualizam o evento com `.select("id").single()` e depois chamam `addShoppingItem` (caminho atômico já existente) para cada item, com `eventId`, `mission: "ocasioes"`. Sem transação única evento+itens de propósito: as permissões são diferentes (`can_manage_events` × `can_manage_shopping`). Se alguns itens falharem, o evento fica salvo e a mensagem diz "Evento salvo. 1 item não entrou na lista (sem permissão para Compras)."
- **UI do evento:** seção com `ProductAutocomplete` (Task 7) + chips removíveis dos itens a adicionar; no modo edição, lista os já vinculados (pendente/comprado) só para leitura, com link para `/compras`.
- **UI de Compras:** `getShoppingItems` passa a trazer `event:events(id, title)`; `ShoppingItemRow` mostra um selo com ícone `CalendarDays` e o título do evento (`aria-label="Vinculado a: Visita Teste"`).
- **Excluir evento:** os itens **pendentes** vinculados são apagados; os já comprados ficam no histórico e perdem o vínculo (`on delete set null`). Implementação: gatilho `before delete on events` chamando função `security definer` (escopo fixo `event_id = old.id and is_purchased = false`), porque quem pode gerenciar eventos pode não ter `can_manage_shopping` e a RLS de `shopping_items` bloquearia o delete. O diálogo de exclusão avisa: "Os N itens pendentes deste evento saem da lista de compras." pgTAP cobre: pendente apagado, comprado mantido com `event_id` nulo, membro sem permissão de Compras consegue excluir o evento.

**Decisões (aprovadas em 2026-11-23):** vínculo no banco (opção A) · excluir evento apaga os pendentes · missão "Ocasiões".

**Tasks provisórias (detalhar antes de executar):** B1.1 migration (coluna + RPC + gatilho de exclusão) + pgTAP · B1.2 `addShoppingItem`/`getShoppingItems` com `eventId` + selo no item · B1.3 seção de itens no `EventForm` + actions · B1.4 itens vinculados no modo edição.

## B2. Tela unificada de Membros

**Hoje:** três páginas (`/casa/membros`, `/casa/membros/convites`, `/casa/membros/convidar`), tabelas que vazam no celular, e não existe histórico de convites.

**Opções**

| | Formato | Prós | Contras |
|---|---|---|---|
| **A (recomendada)** | Uma página `/casa/membros` com abas internas **Moradores · Convites · Histórico**, sincronizadas com `?aba=` | Mesmo padrão das abas da Rotina (Hoje/Semana/Calendário); link direto para cada aba; pouca rolagem | Precisa de um controle de abas (reaproveitar o visual de `RotinaTabs`) |
| B | Uma página só, seções retráteis (accordion) | Tudo visível de uma vez | Com muitos convites vira uma rolagem longa; abre/fecha mais confuso no celular |

**Proposta (opção B — escolhida)**

- **Página única** `/casa/membros` com três seções retráteis: **Moradores** (aberta por padrão), **Convites pendentes** e **Histórico de convites** (fechada por padrão). Reaproveitar o padrão `Collapsible` da Rotina (`task-list.tsx:813`, estado lembrado em `localStorage`). Quem não é dono/admin vê só Moradores, sem as outras seções. `?secao=convites` abre e rola até a seção.
- **Redirects:** `/casa/membros/convidar` → `redirect("/casa/membros?secao=convites&novo=1")`; `/casa/membros/convites` → `redirect("/casa/membros?secao=convites")`. O link "Convidar" de `casa/page.tsx:149` aponta direto para a nova URL.
- **Cabeçalho:** `PageHeader` (já corrigido na Task 4) com "Voltar" → `/casa` e o botão primário "Convidar membro", que abre a seção Convites com o formulário de convite expandido no topo dela, sem trocar de página.
- **Dados:** nada de migration — a RLS `home_invites_select_admin` já deixa admin ler todos os status. Nova query `getInviteHistory(supabase, limit = 20)` (status `accepted`/`revoked`/`expired`, **revogados incluídos**), e função pura `effectiveInviteStatus(invite, now)` para mostrar como "Expirado" um `pending` vencido. Cabeçalho de cada seção mostra a contagem: "Convites pendentes · 2".
- **Celular:** abaixo de `sm`, tabelas viram lista de cartões (nome/e-mail, papel, ação), acabando com o corte lateral.
- **Actions:** `revalidatePath` passa a mirar só `/casa/membros`.

**Decisões (aprovadas em 2026-11-23):** seções retráteis (opção B) · histórico inclui revogados (sem "quem revogou" — não temos esse dado).

**Tasks provisórias (detalhar antes de executar):** B2.1 `getInviteHistory` + `effectiveInviteStatus` (testes) · B2.2 seções retráteis + página unificada + redirects · B2.3 formulário de convite inline + cartões no celular · B2.4 ajustar e2e `tests/e2e/membros.spec.ts`.

---

## Rastreabilidade (spec → task)

| Item da spec | Task |
|---|---|
| 1.1 Saudação dinâmica | 1 |
| 1.2 Clique do sino / central de notificações | 5 |
| 2.1 Eventos na aba Semana | 6 |
| 2.2 Vínculo Evento ↔ Compras | B1 |
| 2.3 HH:mm | 2 |
| 3.1 Autocomplete "Precisa de algum produto?" | 8 (motor na 7) |
| 4.1 Autocomplete em Compras (regressão) | 7 |
| 4.2 Placeholder "Buscar na lista…" | 3 |
| 4.3 Botão "+ Adicionar produto" no topo | 3 |
| 5.1a "Voltar" → Minha Casa | 4 (e B2 nos redirects) |
| 5.1b Unificação Membros/Convites/Histórico | B2 |
| 5.1c Overflow do cabeçalho | 4 |
