# Etapa 2b — Redesign de Eventos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refazer `EventChip`, `EventForm` e `EventItemsField` no design system novo, sem mudar dados, props públicas nem comportamento.

**Architecture:** Só apresentação. Classes novas (`ev-*`) entram em `src/styles/design-system.css` como regras simples sob um único cabeçalho de comentário (sem novo `@layer` aninhado — o arquivo já é importado com `layer(components)`). Os componentes mantêm hooks, ids, `name`s, ordem de campos e textos; troca-se o markup/`className` e, no tipo, os cartões com SVG por pílulas.

**Tech Stack:** Next.js 16.4.6 (ler `node_modules/next/dist/docs/` antes de código específico de Next), React 19, Vitest + Testing Library, Playwright (só verificação), Tailwind (utilitários que vencem `@layer components`).

**Spec:** `docs/superpowers/specs/2026-12-09-eventos-redesign-design.md`

## Global Constraints

- Sem migrations; **não alterar** `src/features/events/schemas.ts`, actions, queries nem as props públicas de `EventForm`, `EventItemsField`, `EventChip`.
- Contrato de acessibilidade (testes de unidade) intocável. `EventForm`: label "Nome" (`#event-title`, `name="title"`), "Data de início" (`#event-start-date`), "Data de fim" + "(opcional)" (`#event-end-date`), "Hora de início" (`#event-start-time`), "Hora de fim" (`#event-end-time`), "Descrição" (`/Descrição/`, `#event-description`), botões de tipo com `aria-pressed` e o campo oculto `event_type`, formulário `id="event-main-form"` com submit externo via `form="event-main-form"`, botões "Criar evento"/"Salvando…"/"Salvar"/"Excluir" (confirmação "Excluir evento" → "Excluir"), travamento de duplo envio (`submittingRef`). `EventItemsField`: título "Itens / Compras necessárias", "Já na lista", "Comprado", aria-labels "Produto do evento", "Quantidade do item", "Unidade do item", "Adicionar item", "Remover <nome>", "Remover <nome> da lista de compras", link "Ver na lista de compras" → `/compras`, "Sem permissão para Compras.", "No máximo 20 itens por evento.", Enter adiciona sem enviar o formulário. `EventChip`: rótulo do tipo, título, hora `HH:MM`, selo "Evento" só com `showKindTag`.
- Os 4 valores de tipo do formulário continuam `aniversario` ("Aniversário"), `jantar` ("Festa"), `visita` ("Compromisso"), `outros` ("Outros"), com o mesmo `normalizeType`.
- CSS novo só em `design-system.css`, regras simples; cores via tokens (`--ink`, `--ink-2`, `--line`, `--wash`, `--surface`, `--destructive`, `--fog-*`), sem hex novo. Texto secundário em `--ink-2`; erros em `--destructive`.
- Armadilha conhecida: `Label`, `Input` e `Button` (shadcn) trazem utilitários Tailwind (`text-sm`, `font-medium`, `leading-none`, alturas…) que vencem `@layer components`. Ao usá-los com classes do sistema, sobrescrever por `className` (twMerge) e cobrir com teste de `className`; ou usar elemento nativo + classe do sistema. `.card` é sem camada: evitar como base de overrides.
- Foco visível em todo controle novo; alvos de toque ≥ 44px; texto longo quebra até 320px (`min-width:0; overflow-wrap:anywhere`).
- Textos em pt-BR; commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Fonte do visual: `design.versao final/screens-evento.jsx` (`EventoSetupScreen`: NOME, TIPO, DATA/HORA em par; `EventsList`/`EventoDetalheScreen` só como referência de tons). Pasta local na raiz do repositório principal; se o worktree não a tiver, copiar de lá, sem commitar.
- Fora do plano (spec): detalhe, lista de eventos, tarefas provisórias, quantidade por pessoa, "quem organiza", e o contêiner das folhas "Novo/Editar compromisso" em `task-list.tsx` (só entra se, na Task 4, o formulário destoar lá dentro).

## Review Focus

1. Teclado e leitor de tela nas pílulas de tipo: cada uma é `<button type="button">` com `aria-pressed`, operável por Enter/Espaço, grupo nomeado "Tipo", sem submeter o formulário.
2. Envio duplo e estado pendente: o formulário continua travando o segundo envio (teste existente) e o botão mostra "Salvando…" desabilitado; "Excluir" não fica clicável durante o envio.
3. Erros de campo (`title`, `start_date`, `end_date`, horas, descrição, `items`) e a mensagem geral continuam visíveis, em `--destructive`, ligados ao campo por `aria-describedby`/`aria-invalid` (acrescentar onde faltava) e `role="alert"` para o erro de itens.
4. Telas ≈320px e zoom 200%: os pares data/hora empilham sem estourar (inputs `date`/`time` nativos têm largura intrínseca: `min-width:0`), a linha de adição de itens quebra, nomes longos de item/evento quebram.
5. Exclusão com itens vinculados: o texto do diálogo (contagem de pendentes) e o modo sem permissão de Compras (botão "Remover … da lista de compras" desabilitado + "Sem permissão para Compras.") seguem iguais.

---

### Task 1: Tons por tipo e `EventChip`

**Files:**
- Modify: `src/features/events/components/event-chip.tsx`, `src/features/events/components/event-chip.test.tsx`, `src/styles/design-system.css`

**Interfaces:**
- Produces: classes `.ev-chip`, `.ev-chip-compact`, `.ev-chip-tag`, `.ev-chip-kind`, `.ev-chip-title`, `.ev-chip-time` e tons `.ev-tone-rose`, `.ev-tone-butter`, `.ev-tone-sky`, `.ev-tone-peach`, `.ev-tone-wash` (fundo `--fog-*`/`--wash`, texto no mesmo tom escuro das pílulas `.pill-*` já existentes). Mapa tipo→tom: `aniversario`→rose, `jantar`/`visita`→butter, `viagem`/`consulta_medica`→sky, `manutencao`→peach, `feriado`/`outros`→wash. `EventChip` mantém props `{ event, compact?, showKindTag? }` e o mesmo texto renderizado.

- [ ] **Step 1: Write the failing tests** em `event-chip.test.tsx` (mantendo os 3 existentes): para `event_type` `aniversario` o contêiner tem `ev-tone-rose`; `visita` → `ev-tone-butter`; `consulta_medica` → `ev-tone-sky`; `outros` → `ev-tone-wash`; `compact` renderiza `.ev-chip-compact` com `title="Aniversário: <título>"`; nenhum elemento do chip tem atributo `style` com cor (`expect(container.querySelector("[style]")).toBeNull()`).
- [ ] **Step 2: Run** `npx vitest run src/features/events/components/event-chip.test.tsx` → FAIL nos novos.
- [ ] **Step 3: Implement** o mapa tipo→tom e trocar `style` com hex por classes; o chip completo mantém a ordem rótulo → título → hora (hora à direita, `margin-left:auto`), `truncate` no compacto, `min-width:0; overflow-wrap:anywhere` no título. Adicionar as regras em `design-system.css` sob um cabeçalho `/* Eventos (Etapa 2b) */` ao final do arquivo, fora de qualquer `@layer`.
- [ ] **Step 4: Run** o teste → PASS; `npx tsc --noEmit` limpo; `npx vitest run src/features/tasks` (o `task-list` usa o chip) verde.
- [ ] **Step 5: Commit** `feat(eventos): chip do evento com tons do design system`.

### Task 2: `EventForm`

**Files:**
- Modify: `src/features/events/components/event-form.tsx`, `src/features/events/components/event-form.test.tsx`, `src/styles/design-system.css`

**Interfaces:**
- Consumes: classes de Task 1 não são usadas aqui; usa `.field`, `.field-label`, `.field-input`, `.field-error`, `.btn`, `.btn-dark`, `.btn-destructive`, `.btn-sm` existentes.
- Produces: `.ev-form`, `.ev-types`, `.ev-type` (+ `[aria-pressed="true"]`), `.ev-pair` (grid 2 colunas, `gap:8px`, empilha ≤ 360px), `.ev-foot` (rodapé com `justify-content:space-between`). Props e comportamento de `EventForm` inalterados.

- [ ] **Step 1: Write the failing tests** (acrescentar aos existentes, que continuam passando): (a) o grupo "Tipo" (`getByRole("group", { name: "Tipo" })`) contém 4 botões "Aniversário", "Festa", "Compromisso", "Outros", cada um `type="button"` com `aria-pressed`; clicar em "Festa" faz `aria-pressed="true"` nele e o campo oculto `event_type` vale `jantar`; sem `initialValues` o padrão é "Outros"; modo edição com `event_type: "consulta_medica"` abre com "Compromisso" selecionado (via `normalizeType`); (b) os rótulos "Nome", "Data de início", "Data de fim", "Hora de início", "Hora de fim", "Descrição" continuam resolvendo com `getByLabelText`, e o `<label>` de "Nome" tem `field-label` e **não** contém `text-sm`/`font-medium`/`leading-none`; os inputs têm a classe `field-input`; (c) com `fieldErrors` (action devolve `{ title: "Título obrigatório" }`) o erro aparece com a classe `field-error` e o input fica com `aria-invalid="true"` e `aria-describedby` apontando para o id do erro; (d) o botão "Criar evento" tem `btn` e `btn-dark`; "Excluir" tem `btn-destructive`; o botão de submit continua com atributo `form="event-main-form"`.
- [ ] **Step 2: Run** `npx vitest run src/features/events/components/event-form.test.tsx` → FAIL nos novos.
- [ ] **Step 3: Implement** em `event-form.tsx`: remover `EVENT_TILES` com SVG/cores e `inputClass`; lista simples `EVENT_TYPES = [{value,label}]` na mesma ordem; markup do tipo como `<div role="group" aria-labelledby="event-type-label" className="ev-types">` com `<p id="event-type-label" className="field-label">Tipo</p>`; campos com `<div className="field">` + `<label className="field-label">` + `<input className="field-input">` (elementos nativos, para evitar a armadilha dos utilitários); "Data de início"+"Hora de início" e "Data de fim"+"Hora de fim" cada par em `<div className="ev-pair">`; ordem final: tipo, nome, par início, par fim, itens (se `canAddItems`), descrição — a posição da seção de itens antes da descrição é testada. Cada erro de campo com `id={`${campo}-erro`}`, classe `field-error`, e o input com `aria-invalid`/`aria-describedby`. Mensagem geral: `field-error` quando `status === "error"`, `tiny` caso contrário. Rodapé `.ev-foot` com `Button` só se os utilitários forem sobrescritos por `className`; caso contrário, `<button className="btn btn-dark">`/`btn-destructive` nativos — o `ConfirmDialog` mantém o `trigger` com o mesmo `disabled={pending || deletePending}`. Não mexer em `useActionState`, `submittingRef`, `useEffect`s, textos de `ConfirmDialog` nem na ordem/ids dos campos.
- [ ] **Step 4: CSS** `.ev-*` no mesmo cabeçalho da Task 1: pílulas com `min-height:44px`, `border:1px solid var(--line)`, selecionada `--ink`/branco, `:focus-visible` com contorno de 2px; `.ev-pair>*{min-width:0}`; `@media (max-width:360px){.ev-pair{grid-template-columns:1fr}}`; textarea sem redimensionar.
- [ ] **Step 5: Run** o teste → PASS; suíte completa `npx vitest run`; `npx tsc --noEmit`; `npx eslint` nos arquivos alterados.
- [ ] **Step 6: Commit** `feat(eventos): formulário de evento no design system novo`.

### Task 3: `EventItemsField`

**Files:**
- Modify: `src/features/events/components/event-items-field.tsx`, `src/features/events/components/event-items-field.test.tsx`, `src/styles/design-system.css`

**Interfaces:**
- Produces: `.ev-items` (bloco `.flat`), `.ev-items-list`, `.ev-item` (chip do item adicionado), `.ev-linked`, `.ev-add` (linha produto + quantidade + unidade + botão, `flex-wrap`). Props de `EventItemsField` e a lógica (`mergeItem`, `addDraft`, Enter, remoção confirmada) inalteradas.

- [ ] **Step 1: Write the failing tests** (os 20+ existentes continuam passando): (a) a seção tem classe `flat` e o `h3` "Itens / Compras necessárias" está ligado por `aria-labelledby`; (b) o botão "Adicionar item" tem `btn` e altura de pelo menos 44px via classe (`ev-add-btn` ou `btn`); (c) o campo "Produto do evento", "Quantidade do item" e "Unidade do item" têm `field-input` e nenhum carrega `text-sm` (checar `className`); (d) os botões "Remover <nome>" e "Remover <nome> da lista de compras" têm alvo ≥ 44px por classe (`ev-rm`) e continuam com os mesmos `aria-label`; (e) o erro de quantidade e o erro de itens continuam em `role="alert"` com `field-error`.
- [ ] **Step 2: Run** `npx vitest run src/features/events/components/event-items-field.test.tsx` → FAIL nos novos.
- [ ] **Step 3: Implement**: trocar as classes Tailwind de cor/borda/raio por `.ev-*`; `Input` de quantidade, `ProductAutocomplete` (`inputProps.className`) e `select` recebem `field-input` com sobrescrita da altura/`text-sm`; botão "Adicionar" → `btn btn-line` com ícone `Plus` (aria-hidden); ícones `CalendarDays`/`X` mantidos; links usam `.link`. Sem mudar nomes acessíveis, o `<input type="hidden" name="items">` nem o `onKeyDown` do Enter. Textos longos quebram (`min-width:0; overflow-wrap:anywhere`).
- [ ] **Step 4: CSS** das classes novas no mesmo cabeçalho; alvos de remover 44×44 (ou área de toque equivalente via padding), `:focus-visible` com contorno.
- [ ] **Step 5: Run** teste do arquivo, `npx vitest run src/features/events`, `npx tsc --noEmit`, `npx eslint` nos alterados.
- [ ] **Step 6: Commit** `feat(eventos): campo de itens do evento no design system novo`.

### Task 4: Verificação final e documentação

**Files:**
- Modify: `design/DESIGN.md` (nota curta: eventos no sistema novo; classes `ev-*`; o aviso sobre utilitários Tailwind vs `@layer`); possíveis ajustes de CSS apontados pela verificação.

- [ ] **Step 1:** `npx tsc --noEmit` limpo; `npx vitest run` toda verde; `npx eslint` nos arquivos alterados sem erros novos.
- [ ] **Step 2: Navegador** (servidor próprio em porta livre ≠ 3000; `.env.local` aponta para o Supabase **local** `127.0.0.1:54321` — nunca usar remoto): na Rotina, criar um compromisso de cada tipo, editar, excluir (com e sem itens vinculados); com permissão de Compras, adicionar itens, remover um já vinculado. Conferir 320, 390 e 1280px e zoom 200%: sem rolagem horizontal; pares data/hora empilham ≤ 360px; foco visível; erro de título vazio; botão desabilitado ao enviar; contraste dos textos secundários; chips no calendário/semana. Registrar capturas fora do git.
- [ ] **Step 3:** Decidir sobre o contêiner das folhas "Novo/Editar compromisso" em `task-list.tsx`: se o formulário novo ficar visivelmente destoante dentro dele, fazer só a troca de `border-border bg-card` por classe do sistema, sem tocar na lógica; senão registrar que ficou como está.
- [ ] **Step 4:** Tentar `npx playwright test tests/e2e/eventos.spec.ts tests/e2e/eventos-compras.spec.ts` contra o Supabase local; falhas por rótulos já desatualizados (`"Título"`, `select` de "Tipo") são esperadas e só registradas; qualquer falha em tela alterada por esta etapa é corrigida.
- [ ] **Step 5:** Escrever a nota em `design/DESIGN.md` e commitar `docs(design): nota de eventos no design system novo`.
