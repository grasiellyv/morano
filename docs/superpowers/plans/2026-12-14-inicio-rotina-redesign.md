# Redesign Início (Flor) e Rotina (Pílulas) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/rotina` e `/inicio` com o visual das opções escolhidas, sem perder função, mais conclusão de várias tarefas de uma vez.

**Architecture:** As páginas (server) continuam buscando os mesmos dados; muda a apresentação. Lógica otimista, permissões e actions atuais são preservadas: a linha de tarefa é reestilizada, não reescrita. Única novidade de banco: uma função de conclusão em lote.

**Tech Stack:** Next.js (ler `node_modules/next/dist/docs/` antes de escrever código — ver AGENTS.md), React, Supabase (RLS, pgTAP), Tailwind + `src/styles/design-system.css`, Vitest + Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-14-inicio-rotina-redesign-design.md`

## Setup (antes da Task 1)

Trabalhar só em `.claude/worktrees/redesign-inicio-rotina` (branch `redesign-inicio-rotina`); outra sessão usa a pasta principal. Rodar `npm ci` aqui. Para o navegador, copiar `.env.local` da pasta principal (nunca commitar). A referência visual fica na pasta principal: `../../../design.versao final/` (abaixo: `REF/`), somente leitura.

## Global Constraints

- Uma única migration (Task 1). Produção só com aprovação explícita, e **antes** do deploy do código.
- Permissões atuais valem (ex.: `canManageTasks`, concluir restrito por cômodo).
- Acessibilidade preservada: `aria-label` atuais (`Concluir: …`, `Desfazer conclusão: …`, `Abrir tarefa: …`, `Criar tarefa ou compromisso`), `aria-expanded`, `aria-pressed`, `progressbar`.
- Títulos de seção "Concluídas" mantêm o texto exato (e2e).
- Textos em português; sem "Visitar outra casa", sem sugestão de receita.
- CSS novo vai em `src/styles/design-system.css` (camada `components`), com os tokens existentes (`--fog-*`, `--ink*`, `--paper`, `--surface`); dentro do app a largura é fluida, não os 402px do protótipo.
- Não editar os planos das outras ondas além do aviso já posto na Onda 1.

## Review Focus

1. Lote com tarefa já concluída por outro morador: não sobrescreve quem concluiu (Task 1).
2. Falha de rede ou recusa no meio do lote / do "pular todas": a tela volta ao estado real e avisa (Tasks 4 e 5).
3. Casa sem horários nas tarefas: tudo cai em "A qualquer hora", nada some (Task 2).
4. Muitas atrasadas e urgentes no Início: a contagem total fica visível mesmo recolhido (Task 6).
5. Dia passado ou futuro na Rotina: sem aviso de atrasadas; concluídas e puladas são as daquele dia (Task 4).

---

### Task 1: Conclusão em lote (banco + action)

**Files:**
- Create: `supabase/migrations/20261214000000_task_occurrences_bulk_complete.sql`, `supabase/tests/13_bulk_complete.test.sql`
- Modify: `src/features/tasks/actions.ts`, `src/types/database.ts`
- Test: `src/features/tasks/actions-bulk.test.ts`

**Interfaces — Produces:**
- SQL `public.complete_task_occurrences_bulk(p_occurrence_ids uuid[]) returns jsonb` → `{ completed: uuid[], skipped: uuid[] }`
- `completeOccurrencesBulk(ids: string[]): Promise<{ status: "success" | "error"; completed: string[]; skipped: string[]; message?: string }>`

- [ ] **Step 1: pgTAP** seguindo os fixtures de `09_complete_task_occurrence.test.sql`. Asserções: dono conclui 2 pendentes → as 2 em `completed`; id já concluído por M1 → em `skipped` e `completed_by` continua M1; membro restrito à sala com [sala, cozinha] → conclui só a da sala; usuário de fora → tudo em `skipped`, nada muda; array vazio → `{completed:[],skipped:[]}`; 101 ids → erro.
- [ ] **Step 2:** `npm run db:start` e `npm run db:test`. Esperado: FAIL (função não existe). Se o banco local não subir, parar e avisar.
- [ ] **Step 3: Migration** — partir do SQL da Task 1 da Onda 1, com duas correções: só atualiza quando `task_occurrence_access(v_id)` devolver `result = 'ok'` **e** `status = 'pending'`; levantar erro se `cardinality(p_occurrence_ids) > 100`. `security invoker`, `set search_path = ''`, revoke de `public, anon`, grant a `authenticated`.
- [ ] **Step 4:** `npm run db:reset && npm run db:test` (PASS), depois `npm run db:types`. Conferir que o diff de `database.ts` só acrescenta a função.
- [ ] **Step 5: Teste da action** (mock do supabase): `[]` → success sem chamar a RPC; resposta mista repassa `completed`/`skipped`; erro da RPC → `status:"error"`, `completed: []`.
- [ ] **Step 6: Implementar** `completeOccurrencesBulk`: `requireUser`, filtrar ids vazios/repetidos, chamar a RPC, `revalidateOccurrencePaths()`, `trackEvent(…, "occurrence_completed")` uma vez via `after`.
- [ ] **Step 7:** `npx vitest run src/features/tasks` e `npm run typecheck` (PASS). Commit `feat(rotina): funcao de conclusao em lote`.

### Task 2: Rotina — blocos por período e cartão em pílula

**Files:**
- Create: `src/components/illustrations/gouache.tsx`, `src/features/tasks/components/period-band.tsx`, `period-band.test.tsx`
- Modify: `task-list.tsx`, `task-occurrence-row.tsx`, `src/styles/design-system.css`

**Interfaces — Produces:**
- `Gouache({ name: "planta" | "sol" | "nuvem" | "lua"; size?: number; className?: string })` — SVG decorativo (`aria-hidden`), ids únicos por `useId`, portado de `REF/obj-v2.jsx` (`obj2Art`, `Grain`, `Leaf`).
- `PeriodBand({ period: DayPeriod; pending: number; onAdd(): void; onFocus?(): void; children })` — recolher persiste em `sessionStorage` (`rotina:banda:<period>`), lido só após montar.

- [ ] **Step 1: Testes** — os quatro períodos com título `PERIOD_LABEL[p]` como heading; sem tarefas mostra "nada pendente aqui"; botão de recolher alterna `aria-expanded` e esconde os filhos; recolhido mostra a contagem; `nova tarefa · manhã` chama `onAdd`.
- [ ] **Step 2:** `npx vitest run src/features/tasks/components/period-band.test.tsx` (FAIL).
- [ ] **Step 3: Implementar** `Gouache` e `PeriodBand`; portar de `REF/app.css`, `round.css`, `repeat.css` as classes `bandwrap`, `bandchev`, `bandfocus`, `band-add`, `focuschip`, `prow`, `ck`. Fundo/ilustração: manhã `--fog-butter`/sol, tarde `--fog-sky`/nuvem, noite `--fog-lilac`/lua, livre `--wash`/planta.
- [ ] **Step 4: Ligar na visão Dia** de `task-list.tsx`: renderizar sempre manhã, tarde e noite, e "A qualquer hora" só se tiver item; eventos dentro do bloco do horário; "ver só este período" (aparece com 2+ itens) recolhe os outros, com chip "mostrando 1 período · ver todos". "Nova tarefa" do bloco abre o `TaskForm` atual com `due_time` "08:00" / "14:00" / "19:00" / vazio (acrescentar `due_time` aos `initialValues` passados). Os estados vazios atuais continuam.
- [ ] **Step 5: Reestilizar `TaskOccurrenceRow`** como `prow` (check circular, título, meta, avatar do responsável, `n/m` do checklist, nota). Só marcação e classes: actions, otimismo, `TaskSheet` e `aria-*` ficam como estão.
- [ ] **Step 6:** `npx vitest run src/features/tasks` (PASS). Commit `feat(rotina): blocos por periodo e tarefa em pilula`.

### Task 3: Rotina — cabeçalho, Dia/Semana/Mês e tira da semana

**Files:**
- Modify: `rotina-chrome.tsx`, `task-list.tsx`, `src/app/(app)/rotina/page.tsx`, `src/app/(app)/rotina/calendario/page.tsx`
- Create: `src/features/tasks/components/day-strip.tsx`, `day-strip.test.tsx`

**Interfaces — Produces:**
- `RotinaHeader({ homeName: string; actions? })` (eyebrow = nome da casa, `h1` "Rotina")
- `RotinaTabs({ active, hrefs })` com rótulos `Dia` / `Semana` / `Mês`; remover `dayLabel`
- `DayStrip({ weekDates: string[]; selectedDate; currentDate; hrefForDay(d): string; prevHref; nextHref })`
- `TaskList` ganha a prop `homeName: string`

- [ ] **Step 1: Testes do `DayStrip`** — 7 links com nome acessível "Qua, 9"; o selecionado com `aria-current="date"`; links "Semana anterior" e "Próxima semana" apontando para `prevHref`/`nextHref`.
- [ ] **Step 2:** rodar (FAIL). **Step 3:** implementar com as classes `wk`/`wkd` e `seg` do `REF/`.
- [ ] **Step 4:** na visão Dia, a tira substitui as setas de dia; `prevHref`/`nextHref` = ±7 dias. Manter título do dia, "N de M feitas" e a barra de progresso; remover a seção recolhida "Visão da semana" do Dia (a aba Semana a cobre).
- [ ] **Step 5:** ações do cabeçalho, nesta ordem: link "Modo ausência" (`/perfil`), "Filtrar" (atual), criar (atual, com o menu). O botão de selecionar entra na Task 5. Passar `homeName` nas duas páginas.
- [ ] **Step 6:** `npx vitest run src/features/tasks` e `npm run typecheck` (PASS). Commit `feat(rotina): cabecalho e tira da semana`.

### Task 4: Rotina — atrasadas, puladas e concluídas

**Files:**
- Create: `src/features/tasks/components/backlog-card.tsx`, `skipped-section.tsx`, `backlog-card.test.tsx`
- Modify: `task-list.tsx`, `src/app/(app)/rotina/page.tsx`, `design-system.css`

**Interfaces — Produces:**
- `BacklogCard({ items: OccurrenceWithTask[]; onStatusChange })` — usa `completeOccurrence` e `skipOccurrence` com `no_refresh`
- `SkippedSection({ items: OccurrenceWithTask[]; onStatusChange })` — "retomar" chama `undoSkipOccurrence`
- `TaskList` ganha `skipped?: OccurrenceWithTask[]` (do dia selecionado; não entra no total nem na barra)

- [ ] **Step 1: Testes** — cabeçalho "2 tarefas atrasadas" (singular "1 tarefa atrasada"), recolhido por padrão (`aria-expanded="false"`); "pular todas" chama `skipOccurrence` uma vez por item, em sequência; se a 2ª falhar, para, a 1ª continua pulada, a 2ª e a 3ª voltam e aparece `toast.error`; sem itens não renderiza.
- [ ] **Step 2:** rodar (FAIL). **Step 3:** implementar (classes `backlog*`, `donegrp`, `doneitem`); substitui "Ficaram para trás".
- [ ] **Step 4:** em `page.tsx`, passar `skipped` = semana ativa filtrada por `selectedDate` e `status === "skipped"`; aplicar os overrides otimistas (retomar tira da seção, pular põe). Seção "Puladas hoje" (fora de hoje: "Puladas"). "Concluídas" continua recolhível, no estilo `donegrp`.
- [ ] **Step 5:** acrescentar em `task-list-empty.test.tsx` (ou teste novo de `TaskList`): com `selectedDate !== currentDate` não há aviso de atrasadas.
- [ ] **Step 6:** `npx vitest run src/features/tasks` (PASS). Commit `feat(rotina): atrasadas, puladas e concluidas`.

### Task 5: Rotina — selecionar várias

**Files:**
- Create: `src/features/tasks/components/batch-bar.tsx`, `batch-bar.test.tsx`
- Modify: `task-list.tsx`, `task-occurrence-row.tsx`, `design-system.css`

**Interfaces:**
- Consumes: `completeOccurrencesBulk(ids)` (Task 1)
- Produces: `TaskOccurrenceRow` ganha `selection?: { selected: boolean; toggle(): void }`; `BatchBar({ total: number; selected: number; pending: boolean; onToggleAll(); onConfirm(); onClose() })`

- [ ] **Step 1: Testes** — botões "todas"/"limpar", texto "2 marcadas", "concluir" desabilitado com 0; na linha em seleção o check tem `aria-label="Selecionar: <título>"` e `aria-pressed`, e **não** envia o formulário de concluir; ao confirmar, os ids ficam `completed` na hora; resposta com `skipped` desfaz só esses e avisa "N não puderam ser concluídas"; erro total desfaz todos.
- [ ] **Step 2:** rodar (FAIL). **Step 3:** implementar. Botão "Selecionar várias" no cabeçalho (só visão Dia, `aria-pressed`). Selecionáveis: pendentes visíveis do dia (filtros aplicados). Sair do modo ou mudar de dia limpa a seleção. Barra fixa acima da `BottomNav`.
- [ ] **Step 4:** `npx vitest run src/features/tasks` (PASS). Commit `feat(rotina): concluir varias de uma vez`.

### Task 6: Início

**Files:**
- Create: `src/features/home/attention.ts`, `attention.test.ts`, `home-hero.tsx`, `home-notices.tsx`, `next-tasks.tsx`
- Modify: `src/app/(app)/inicio/page.tsx`, `src/features/assistant/components/quick-command.tsx`, `design-system.css`

**Interfaces:**
- Consumes: `Gouache` (Task 2), dados que a página já busca, `getNotifications`
- Produces: `buildAttention(input: { overdue; shoppingPending; reorder; maintenance; today: string; assigneeName(id): string | null }): AttentionItem[]` (mesmas regras e textos de hoje, extraídos de `page.tsx`); `QuickCommand({ variant?: "bar" | "card" })`

- [ ] **Step 1: Testes de `buildAttention`** — ordem atrasadas → urgentes → reposições vencidas/de hoje → manutenção `pendente`; `em_andamento` fora; reposição futura fora; badges "Atrasada", "Urgente", "Hoje", "Pendente".
- [ ] **Step 2:** rodar (FAIL). **Step 3:** extrair a função (PASS) e commitar `refactor(inicio): extrai itens de atencao`.
- [ ] **Step 4: Montar a tela** conforme `HomeA` em `REF/home-options.jsx`, nesta ordem:
  - Topo: `AccountButton`, "Olá, {primeiro nome}" + nome da casa, `NotificationBell`.
  - Cartão (`hero-a`): título "Comece leve hoje." com pendentes; "Tudo feito por hoje." se há tarefas e nenhuma pendente; "Dia livre." sem tarefas. Linha "N tarefa(s) sua(s) até a noite" (pendentes de hoje com `assigned_to === userId`); avatares (3 + "+N") com link para `/casa` e nome acessível listando moradores; planta; barra de progresso atual.
  - "Avisos": `section` com `aria-label="Avisos"`; cabeçalho "avisos · N pedem atenção"; 3 itens de atenção visíveis e o resto em `ExpandableList`; se houver menos de 2 de atenção, completar até 2 com notificações; "ver todos" → `/notificacoes`.
  - Atalhos (`atl`): Manutenção `/manutencao`, Moradores `/casa`, Compras `/compras` (com a contagem pendente).
  - "Hoje" + "ver rotina": 2 cartões das próximas pendentes (ordem por horário), cada um abrindo a `TaskSheet` atual, com botão de concluir (`CompleteCircleButton`) e `n/m`; sem pendentes, uma linha "Nada pendente para hoje" com link para criar (`/rotina?novo=tarefa`).
  - `QuickCommand variant="card"`: título "O que está faltando em casa hoje?", mesmo envio, voz e confirmação; chip "café acabou" só preenche o campo.
- [ ] **Step 5:** portar `hero-a`, `avs*`, `atl*`, `ai-ask*`, `sec-head`, `sec-label` de `REF/`; ajustar `inicio/loading.tsx` só se o esqueleto destoar.
- [ ] **Step 6:** `npx vitest run`, `npm run typecheck`, `npm run lint` (PASS). Commit `feat(inicio): tela no desenho Flor`.

### Task 7: Conferência no navegador e e2e

**Files:**
- Modify: `tests/e2e/inicio-atencao.spec.ts`, `manutencao.spec.ts`, `manutencao-casa.spec.ts`, `rotina*.spec.ts`, `calendario.spec.ts` (só seletores que mudaram)

- [ ] **Step 1:** trocar `locator("section").filter({ hasText: "Precisa de atenção" })` por `getByRole("region", { name: "Avisos" })`; "Resumo da casa" por essa mesma região; revisar usos de rótulos "Hoje"/"Calendário" das abas.
- [ ] **Step 2:** `npm run test:e2e` contra o Supabase local. Registrar o que falhar e se já falhava na `main`.
- [ ] **Step 3:** `npm run dev`, abrir `/rotina` (Dia, Semana, Mês) e `/inicio` em 390px e desktop, comparar com `REF/opcoes-*.png`, capturar telas, corrigir desvios. Encerrar só o servidor iniciado aqui.
- [ ] **Step 4:** `npm run build` (PASS). Commit `test(e2e): seletores do novo inicio e rotina`.

**Depois do plano (com aprovação):** aplicar a migration em produção, então merge e push.
