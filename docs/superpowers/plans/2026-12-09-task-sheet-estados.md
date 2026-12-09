# Task-sheet + Estados Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar a task-sheet (ponto único de ações rápidas de uma tarefa, no Início e na Rotina) e os estados de interface (vazio, erro, 404, toast) no design system novo, quitando 3 pendências da Frente 0, sem migration.

**Architecture:** A folha é um componente cliente autocontido (`TaskSheet`, com `trigger`) montado sobre o `Sheet` da Frente 0; as ações reaproveitam as server actions existentes, mais 2 novas (`undoSkipOccurrence`, `unarchiveTask`) e 1 mudança de semântica (`archiveTask` sempre arquiva). O toast continua sendo o Sonner, re-estilizado por CSS, com um helper `toastUndo`. Os estados viram `EmptyState`/`ErrorState`/`NotFoundState` com arte WebP do pacote de design.

**Tech Stack:** Next.js 16.4 (App Router; ler `node_modules/next/dist/docs/` antes de mexer em `error.tsx`/`not-found.tsx`/`next/image`), React 19, Radix (Dialog/AlertDialog), Sonner 2, Supabase (RLS), Vitest + Testing Library, lucide-react.

**Spec:** `docs/superpowers/specs/2026-12-09-task-sheet-estados-design.md` (ler junto; este plano só fixa o que o spec deixa em aberto).

## Global Constraints

- **Sem migration.** Nenhum arquivo novo em `supabase/migrations/`.
- Excluir **não** tem Desfazer. Desfazer de 4600 ms (rótulo `desfazer`) só em Pular e Descontinuar.
- Fora de escopo: contador N× ao dia, modo offline, cartão "sugestões para começar", soft-delete, troca de casas.
- Estilo: classes/tokens da Frente 0 (`src/styles/design-system.css`, importado com `layer(components)`); a linha secundária de ações da folha usa os botões/chips da Frente 0 (`Button` `variant="outline" size="sm"` / `.pill`), sem estilo avulso.
- Cor de toast: fundo `--ink`, texto branco, raio 16, padding 12/14, 12.5px/550; ícone em quadradinho 22×22 raio 8 fundo `rgba(255,255,255,.17)`.
- `.sheet` em md+: `max-width: 480px` centralizado. `AlertDialog` fica acima de `.ov`/`.sheet` (z 70/72).
- Textos em português; commits no padrão `tipo(escopo): descrição`, terminando com a linha `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Ambiente: se executar em worktree, copiar `.env.local` e usar porta própria (o dev server da `main` ocupa a 3000); Supabase local via `npx supabase start`. E2E não roda neste ambiente — só atualizar os specs.
- Suíte base: 667 testes passando antes de começar; `npx tsc --noEmit` limpo.

## Review Focus

1. **Desfazer Pular após o estado mudar** (concluída/adiada nesse meio-tempo): não pode sobrescrever — deve falhar com mensagem, nunca "success". (Task 3)
2. **Descontinuar tarefa sem histórico** e desfazer: a tarefa volta `active` e suas ocorrências pendentes reaparecem; nunca é apagada. (Task 3)
3. **Membro sem `can_manage_tasks`** abre a folha: Descontinuar/Excluir não existem no DOM. (Task 8)
4. **Ocorrência já concluída**: sem Pular/Adiar/Eu pego; checklist só leitura. (Task 8/9)
5. **Clicar "desfazer" duas vezes** não dispara duas reversões; título longo/sem checklist/sem cômodo/sem instruções não quebra a folha. (Task 2/8)

---

### Task 1: Fundações — z-index, título do Sheet, largura em desktop

**Files:**
- Modify: `src/components/ui/sheet.tsx`, `src/components/ui/alert-dialog.tsx` (classes `z-50` do overlay e do content), `src/styles/design-system.css` (`.sheet`; remover `.toast` absoluto)
- Modify: todo uso existente de `SheetContent` (`grep -rn "SheetContent" src`)
- Test: `src/components/ui/sheet.test.tsx`

**Interfaces:**
- Produces: `SheetTitle`, `SheetDescription` exportados de `@/components/ui/sheet` (wrappers de `DialogPrimitive.Title`/`Description`, `data-slot="sheet-title"`/`"sheet-description"`). Toda `SheetContent` passa a conter um `SheetTitle`.

- [ ] **Step 1: Test** — em `sheet.test.tsx`: renderizar `Sheet open` com `SheetContent` + `<SheetTitle>Minha folha</SheetTitle>` e afirmar `screen.getByRole("dialog", { name: "Minha folha" })`; e um teste que lê as classes do overlay/content do `AlertDialog` renderizado aberto e afirma que contêm `z-[90]` (não `z-50`).
- [ ] **Step 2:** Rodar `npx vitest run src/components/ui/sheet.test.tsx` — falha (export inexistente).
- [ ] **Step 3:** Implementar `SheetTitle`/`SheetDescription`; trocar `z-50`→`z-[90]` no overlay e content do `AlertDialog`; em `design-system.css` acrescentar `@media (min-width:768px){.sheet{max-width:480px;margin-inline:auto}}` (sem `transform`, para não conflitar com `sheetUp`) e apagar a regra `.toast{…}` absoluta. Migrar cada `SheetContent` existente para ter `SheetTitle` (usar `className="sr-only"` quando o design não exibe título).
- [ ] **Step 4:** `npx vitest run` (suíte toda) e `npx tsc --noEmit` — verdes.
- [ ] **Step 5:** Commit `refactor(ui): Sheet com título acessível, AlertDialog acima do Sheet, sheet limitado em desktop`.

---

### Task 2: Toast — Sonner re-estilizado e `toastUndo`

**Files:**
- Modify: `src/components/ui/sonner.tsx`, `src/styles/design-system.css`, `src/app/layout.tsx:69`
- Create: `src/components/feedback/toast-undo.tsx`
- Test: `src/components/feedback/toast-undo.test.tsx`

**Interfaces:**
- Produces: `toastUndo(message: string, opts: { icon?: "pause" | "archive" | "refresh" | "check"; onUndo: () => void | Promise<void> }): string | number` em `@/components/feedback/toast-undo`. Chama `toast(message, { duration: 4600, icon: <span className="mtoast-ico">…lucide…</span>, action: { label: "desfazer", onClick } })`. `onClick` dispara `onUndo` no máximo uma vez por toast.

- [ ] **Step 1: Test** — com `vi.mock("sonner")`: `toastUndo("x", { onUndo })` chama `toast` com `duration: 4600` e `action.label === "desfazer"`; invocar `action.onClick()` duas vezes chama `onUndo` **uma** vez; `icon` padrão `check`.
- [ ] **Step 2:** Rodar o teste — falha.
- [ ] **Step 3:** Implementar `toastUndo`. Em `sonner.tsx`, passar `toastOptions={{ unstyled: true, classNames: { toast: "mtoast", icon: "mtoast-icon", actionButton: "mtoast-undo", title: "mtoast-title", error: "mtoast-error" } }}` e substituir os `icons` por quadradinhos `.mtoast-ico` com os mesmos lucide. CSS em `design-system.css`: `.mtoast` (spec acima), `.mtoast-ico`, `.mtoast-undo` (uppercase 10.5px/800, cor `#C9F5CE`, fundo `rgba(255,255,255,.13)`, altura 26, raio 999). `layout.tsx`: `<Toaster position="bottom-center" offset={{ bottom: 92 }} mobileOffset={{ bottom: 92 }} theme="light" />`.
- [ ] **Step 4:** Rodar teste + suíte (mocks de `sonner` existentes continuam válidos) — verdes.
- [ ] **Step 5:** Verificação visual: no dev server, disparar um `toast.error` real (ex.: concluir sem rede) e um `toastUndo` temporário; conferir fundo escuro, ícone quadrado, botão "desfazer", posição acima da TabBar. Remover o temporário.
- [ ] **Step 6:** Commit `feat(toast): Sonner no visual do design system + toastUndo (desfazer 4,6s)`.

---

### Task 3: Servidor — `unarchiveTask`, `undoSkipOccurrence`, `archiveTask` sempre arquiva

**Files:**
- Modify: `src/features/tasks/actions.ts` (`archiveTask` ~l.561), `src/features/tasks/components/archive-task-button.tsx` (texto)
- Test: `src/features/tasks/task-sheet-actions.test.ts` (novo; copiar o esqueleto de mocks de `undo-skip-occurrence.test.ts`)

**Interfaces:**
- Produces (todas `(_: FormState, fd: FormData) => Promise<FormState>`):
  - `unarchiveTask` — lê `fd.id`; mesma checagem de permissão de `archiveTask` (`getMemberPermissions`, `bypass || can_manage_tasks`); `update tasks set status='active' where id and status='archived'`; mesmas `revalidatePath` de `archiveTask`; sucesso `{ status:"success", message:"Tarefa reativada." }`.
  - `undoSkipOccurrence` — lê `fd.occurrence_id` (+ `no_refresh`); autoriza com `supabase.rpc("task_occurrence_access", { p_occurrence_id })` (mesmas mensagens de `skipOccurrence` para `forbidden`/`forbidden_room`/`not_found`); exige `status === "skipped"` do retorno; `update task_occurrences set status='pending' where id and status='skipped'` e confirma 1 linha afetada; senão erro `"Não foi possível desfazer. A tarefa mudou."`. Revalida como `skipOccurrence`.
  - `archiveTask` — **sempre** `update status='archived'` (sem ramo de delete); mensagem de sucesso `"Tarefa descontinuada."`.
- Consumes: `deleteTask` existente (inalterada) para Excluir.

- [ ] **Step 1: Tests** (arquivo novo) — `archiveTask` com histórico **e** sem histórico chama `update` com `{status:"archived"}` e nunca `delete`; `unarchiveTask` sem permissão devolve erro e não faz `update`; com permissão faz `update({status:"active"})` filtrando `status='archived'`; `undoSkipOccurrence`: sucesso quando `task_occurrence_access` devolve `{result:"ok", status:"skipped"}` e o update afeta 1 linha; `status:"completed"` → erro sem `update`; update afetando 0 linhas → erro "A tarefa mudou"; `forbidden` → "Sem permissão para pular tarefas.".
- [ ] **Step 2:** `npx vitest run src/features/tasks/task-sheet-actions.test.ts` — falha.
- [ ] **Step 3:** Implementar as três mudanças. Atualizar o texto do `ArchiveTaskButton` (hoje diz que sem histórico "são excluídas permanentemente"): "Tem certeza? A tarefa sai da rotina; o histórico fica guardado." e o botão "Descontinuar tarefa". Nenhuma outra tela chama o ramo de delete antigo — confirmar com `grep -rn archiveTask src`.
- [ ] **Step 4:** Rodar o arquivo novo + `actions.test.ts` + suíte — verdes (ajustar testes antigos que dependiam do delete-sem-histórico).
- [ ] **Step 5:** Commit `feat(tasks): unarchiveTask, undoSkipOccurrence e archiveTask sempre arquiva`.

---

### Task 4: Vazamentos de tarefas arquivadas (notificações e calendário)

**Files:**
- Modify: `src/features/notifications/queries.ts` (~l.83, `backfillDueTodayNotifications`), `src/features/tasks/queries.ts` (~l.212, contagem mensal do calendário)
- Test: `src/features/notifications/queries.test.ts` e `src/features/tasks/queries-calendar.test.ts` (criar se não existirem; seguir o padrão de mock de supabase dos testes vizinhos, ex. `queries-rotations.test.ts`)

**Interfaces:** nenhuma assinatura muda.

- [ ] **Step 1: Tests** — com cliente supabase simulado: a query de notificações seleciona `task:tasks!inner(title,status)` e aplica `.in("task.status", ["active","paused"])`; a query do calendário idem (`task:tasks!inner(status)`); ocorrência de tarefa arquivada não gera notificação nem conta ponto.
- [ ] **Step 2:** Rodar — falham.
- [ ] **Step 3:** Aplicar `!inner` + filtro `["active","paused"]` nas duas queries (mesmo critério dos filtros em JS de `queries.ts:106/140/179`). Revisar `getOccurrencesForWeek` e demais consumidores de `task_occurrences`: se algum consumidor sem filtro em JS puder exibir arquivada, corrigir igual; histórico (`getHistory`) mostra arquivadas de propósito e não muda.
- [ ] **Step 4:** Suíte verde.
- [ ] **Step 5:** Commit `fix(tasks): notificações e calendário ignoram tarefas arquivadas`.

---

### Task 5: Arte dos estados + `EmptyState` redesenhado

**Files:**
- Create: `public/ilustracoes/*.webp` (a partir de `design.versao final/brand/{cesta,ferramenta,pata,nuvem,sol,planta}.png` e `design.versao final/{mascote-01,mascote-mercado}.png`), `src/components/feedback/state-art.tsx`
- Modify: `src/components/feedback/empty-state.tsx`, `src/styles/design-system.css`, usos em `maintenance-list.tsx`, `notifications-list.tsx`, `compras-mercado.tsx`
- Test: `src/components/feedback/feedback.test.tsx` (estender)

**Interfaces:**
- Produces: `type StateArtKey = "compras" | "manutencao" | "animais" | "notificacoes" | "rotina" | "erro" | "nao-encontrado" | "mercado"`; `StateArt({ name, size }: { name: StateArtKey; size?: number }): JSX.Element` (usa `next/image`, `alt=""`, `aria-hidden`); `EmptyState({ art?: StateArtKey; icon?: LucideIcon; title: string; description: string; action?: ReactNode; size?: number; compact?: boolean })` — `icon` mantém compatibilidade; `compact` é a variante pequena (sem arte grande) que substitui o `EmptyCard`.
- Mapeamento: compras→cesta, manutencao→ferramenta, animais→pata, notificacoes→nuvem; `rotina`/`erro`/`nao-encontrado`→mascote-01; `mercado`→mascote-mercado.

- [ ] **Step 1: Test** — `EmptyState art="compras"` renderiza título, descrição, ação e uma `img` decorativa (sem nome acessível); sem `art` nem `icon` não renderiza imagem; `compact` não renderiza imagem; o teste antigo com `icon={Inbox}` segue passando.
- [ ] **Step 2:** Rodar — falha.
- [ ] **Step 3:** Converter os PNGs para WebP (~100 KB cada; mascotes 1,2 MB → ≈100 KB) com um passo manual único (`sharp` se já disponível em `node_modules`; senão `npx --yes sharp-cli`) — não adicionar dependência nem script ao projeto; salvar em `public/ilustracoes/` e conferir tamanhos (`ls -l`). Implementar `StateArt` e o novo `EmptyState` (sem a caixa tracejada; título com `.h2`/display, descrição `.small`). Aplicar `art` nos 3 usos existentes.
- [ ] **Step 4:** Teste + suíte verdes.
- [ ] **Step 5:** Verificação visual dos 3 usos no dev server (390×844): arte nítida, sem layout shift.
- [ ] **Step 6:** Commit `feat(estados): EmptyState com arte da marca (WebP) e variante compacta`.

---

### Task 6: `ErrorState`, `NotFoundState`, `error.tsx` e 404

**Files:**
- Create: `src/components/feedback/error-state.tsx`, `src/components/feedback/not-found-state.tsx`, `src/app/(app)/not-found.tsx`
- Modify: `src/app/(app)/error.tsx`, `src/app/not-found.tsx`, `src/app/(app)/rotina/tarefas/[id]/editar/not-found.tsx`
- Test: `src/components/feedback/feedback.test.tsx` (estender)

**Interfaces:**
- Produces: `ErrorState({ title?: string; description?: string; digest?: string; onRetry: () => void; secondary?: ReactNode })` — `Tile tone="peach"` com ícone `AlertTriangle`, `StateArt name="erro"`, botão "Tentar novamente" (`Button`), `digest` em `.mono` pequeno (`ID: …`); título padrão `"Não conseguimos atualizar"`. `NotFoundState({ title?: string; description?: string; href?: string; cta?: string })` — padrão: título "Página não encontrada", cta "Ir para o início" → `/inicio`, `StateArt name="nao-encontrado"`.

- [ ] **Step 1: Test** — `ErrorState` mostra título padrão, botão que chama `onRetry` ao clicar, e `digest` só quando fornecido; `NotFoundState` renderiza link para `/inicio` por padrão (mockar `next/link` como nos outros testes).
- [ ] **Step 2:** Rodar — falha.
- [ ] **Step 3:** Ler `node_modules/next/dist/docs/` sobre `error.tsx`/`not-found.tsx`. Implementar os componentes; `(app)/error.tsx` usa `ErrorState` (mantém `useEffect` com `console.error` e o link "Ir para início" via `secondary`); `(app)/not-found.tsx` novo usa `NotFoundState` (fica dentro do layout → TabBar visível); `src/app/not-found.tsx` (raiz, deslogado) e o de `editar` passam a usar `NotFoundState`.
- [ ] **Step 4:** Testes + suíte verdes.
- [ ] **Step 5:** Verificação visual: forçar um `throw` temporário numa página para ver o erro com a TabBar; abrir uma URL inexistente logado (404 com TabBar) e deslogado (404 raiz). Remover o `throw`.
- [ ] **Step 6:** Commit `feat(estados): ErrorState, NotFoundState e páginas de erro/404 no design system`.

---

### Task 7: Rotina vazia + unificar `EmptyCard`

**Files:**
- Modify: `src/features/tasks/queries.ts` (nova `hasAnyTask`), `src/app/(app)/rotina/page.tsx` (Promise.all ~l.97), `src/features/tasks/components/task-list.tsx` (`EmptyCard` l.887 e usos l.507/617/636)
- Test: `src/features/tasks/queries-has-any-task.test.ts` e `src/features/tasks/components/task-list-empty.test.tsx`

**Interfaces:**
- Produces: `hasAnyTask(supabase: SupabaseClient, homeId: string): Promise<boolean>` (`tasks` com `status in ('active','paused')`, `limit(1)`); prop nova de `TaskList`: `hasTasks: boolean`.

- [ ] **Step 1: Tests** — `hasAnyTask` verdadeiro/falso conforme linhas; `TaskList` com `hasTasks={false}` e sem filtros mostra o estado de tela cheia (texto "A casa está em silêncio." e botão "Criar tarefa"); com `hasTasks={true}` e semana vazia mostra o `EmptyState compact` ("Nada planejado para esta semana."); com filtros ativos mostra "Nenhuma tarefa com esses filtros…".
- [ ] **Step 2:** Rodar — falham.
- [ ] **Step 3:** Implementar `hasAnyTask` e incluí-la no `Promise.all` existente de `rotina/page.tsx` (sem round-trip extra); passar `hasTasks`. Em `task-list.tsx`: estado de tela cheia = `EmptyState art="rotina"` com descrição "Nada programado para os próximos dias. Comece criando a primeira tarefa." e ação "Criar tarefa" que abre o fluxo de criação atual (mesmo handler do botão `+` do `RotinaHeader`/`initialCreate`); trocar os 4 `EmptyCard` por `EmptyState compact` e apagar `EmptyCard`.
- [ ] **Step 4:** Testes + suíte verdes.
- [ ] **Step 5:** Commit `feat(rotina): estado vazio com mascote e EmptyState unificado`.

---

### Task 8: `TaskSheet` — núcleo (cabeçalho, checklist, Pular/Descontinuar/Excluir)

**Files:**
- Create: `src/features/tasks/components/task-sheet.tsx`, `src/features/tasks/components/task-sheet-confirm.tsx`
- Modify: `src/styles/design-system.css` (portar `.acts` e `.bar`/`.bar i` de `design.versao final/src/styles/app.css:405-412`)
- Test: `src/features/tasks/components/task-sheet.test.tsx`

**Interfaces:**
- Produces:
  ```ts
  type TaskSheetProps = {
    occurrence: OccurrenceWithTask; today: string; userId?: string;
    canManage: boolean;                      // bypass || can_manage_tasks
    homeMembers?: Array<{ id: string; name: string | null }>;
    rotationInfo?: RotationInfo;
    onStatusChange?: (id: string, status: "completed" | "pending" | "skipped" | null) => void;
    trigger: React.ReactElement;             // vira <SheetTrigger asChild>
  };
  export function TaskSheet(props: TaskSheetProps): JSX.Element
  export function TaskSheetConfirm(p: { kind: "discontinue" | "delete"; title: string; subtaskCount: number; pending: boolean; onBack: () => void; onConfirm: () => void }): JSX.Element
  ```
- Consumes: `skipOccurrence`, `undoSkipOccurrence`, `archiveTask`, `unarchiveTask`, `deleteTask` (Tasks 3), `toastUndo` (Task 2), `SheetTitle` (Task 1), `ChecklistList`/`checklistProgress`, `FREQUENCY_SHORT`, `Tile`, `Pill`.
- Contrato de acessibilidade (os e2e da Task 10 dependem dele): `dialog` com nome = título da tarefa; botões `Pular`, `Descontinuar`, `Excluir`; link `Editar tarefa` → `/rotina/tarefas/{task.id}/editar`; link `Abrir tarefa completa` → `/rotina/ocorrencia/{occurrence.id}`; botão `Fechar`.

- [ ] **Step 1: Tests** (mockar `@/features/tasks/actions`, `@/components/feedback/toast-undo`, `next/link`; ocorrência pendente de exemplo como em `task-occurrence-row.test.tsx`):
  - abre ao clicar no `trigger` e mostra o título, a recorrência (`FREQUENCY_SHORT`) e as pills;
  - `canManage={false}` → `queryByRole("button",{name:"Descontinuar"})` e `"Excluir"` são `null`; `Pular` existe;
  - Pular: chama `skipOccurrence` (FormData com `occurrence_id`, `no_refresh=1`), chama `onStatusChange(id,"skipped")` e `toastUndo` com texto `“Lavar roupas” foi pulada. Não vira atraso.`; o `onUndo` capturado chama `undoSkipOccurrence` e `onStatusChange(id,"pending")`; se a action falhar → `toast.error` e `onStatusChange(id,null)`, sem `toastUndo`;
  - Descontinuar: abre `TaskSheetConfirm`; "voltar" retorna; confirmar chama `archiveTask` (`id`=task.id) e `toastUndo` `“Lavar roupas” descontinuada. O histórico fica guardado.` cujo `onUndo` chama `unarchiveTask`;
  - Excluir: confirm com `Tile` pêssego; confirmar chama `deleteTask`, **não** chama `toastUndo` (usa `toast.success`);
  - ocorrência `completed`: sem botão `Pular`; checklist `disabled`.
- [ ] **Step 2:** Rodar — falha.
- [ ] **Step 3:** Implementar. Estado interno `view: "task" | "discontinue" | "delete"` (volta a `task` ao fechar). Cabeçalho: `Tile tone="lilac"` + eyebrow (nome do cômodo se `occurrence.task.room`/`room_id` disponível via `rooms`, senão "tarefa") + `SheetTitle` com o título; pills: "hoje"/"atrasada desde dd/mm" (`formatShortDate`), responsável (`Você`/primeiro nome/`Compartilhada`, mesma regra do `TaskOccurrenceRow` atual). Checklist: `ChecklistList` + barra `.bar`; `editable` só se a regra de `actions-checklist.ts` permitir (ler a checagem de permissão de lá e usar `canManage` se exigir `can_manage_tasks`). Ações: linha `.acts` com 3 botões (ícones lucide `Pause`, `Archive`, `X`; Excluir com classe `danger`). Transições com `useTransition`; botões `disabled` enquanto pendentes. Copy de confirmação do mockup (`screens`/`task-sheet.jsx` `ConfirmSheet`): descontinuar — "sai da rotina de todos os moradores / o que já foi feito continua no histórico / dá para reativar quando quiser"; excluir — "as N subtarefas vão junto / o histórico dessa tarefa é apagado / se era recorrente, para de repetir".
- [ ] **Step 4:** Testes + suíte verdes.
- [ ] **Step 5:** Commit `feat(tasks): TaskSheet com checklist, pular, descontinuar e excluir`.

---

### Task 9: `TaskSheet` — linha secundária (Eu pego/Liberar, Adiar, Como fazer, Nota, Editar)

**Files:**
- Create: `src/features/tasks/components/task-sheet-more.tsx`
- Modify: `src/features/tasks/components/task-sheet.tsx`
- Test: `src/features/tasks/components/task-sheet.test.tsx` (estender)

**Interfaces:**
- Produces: `TaskSheetMore(p: { occurrence: OccurrenceWithTask; today: string; userId?: string; isCompleted: boolean }): JSX.Element` — move para cá a lógica que hoje vive em `task-occurrence-row.tsx`: `claimOccurrence`/`unclaimOccurrence` (botões `Eu pego` quando `assigned_to === null`; `Liberar para a casa` quando `assigned_to === userId`), `Adiar` (revela `input type=date name="new_date" min={today}` + `postponeOccurrence`), `Como fazer`/`Ocultar instruções` (só se `task.instructions`), `Adicionar nota`/`Editar nota` (textarea `aria-label="Nota da ocorrência"`, `maxLength 2000`, `updateOccurrenceNotes`). Cada botão é `Button variant="outline" size="sm"` num contêiner `flex flex-wrap gap-2`. Ao final: `Editar tarefa` (link, `variant="outline"`) e `Abrir tarefa completa` (link ghost).

- [ ] **Step 1: Tests** — pendente e sem dono: aparece `Eu pego`, clicar chama `claimOccurrence`; `assigned_to===userId`: aparece `Liberar para a casa`; concluída: nenhum de `Eu pego`/`Adiar`/`Liberar`; sem `instructions`: não há `Como fazer`; `Adiar` revela o campo de data com `min` = `today` e envia `new_date`; nota: salvar chama `updateOccurrenceNotes` com `notes`; erro de ação aparece como texto `text-destructive`.
- [ ] **Step 2:** Rodar — falha.
- [ ] **Step 3:** Implementar copiando o comportamento dos handlers do row atual (mesmos `useActionState` e mensagens), sem alterar as actions. Montar em `TaskSheet` abaixo da linha `.acts`.
- [ ] **Step 4:** Testes + suíte verdes.
- [ ] **Step 5:** Commit `feat(tasks): ações secundárias na TaskSheet (eu pego, adiar, instruções, nota)`.

---

### Task 10: Ligar a folha ao Início e à Rotina, remover o menu ⋯, atualizar e2e

**Files:**
- Modify: `src/features/tasks/components/task-occurrence-row.tsx` (remover menu, `MenuItem`, formulários de adiar/nota/instruções/claim; título vira o gatilho), `src/features/tasks/components/task-occurrence-row.test.tsx`, `src/features/tasks/components/task-list.tsx` (nova prop `canManageTasks: boolean`; remover `onEdit`, `editingTaskId` e o bloco `TaskEditPanel` inline; remover `updateTaskAction` se ficar sem uso), `src/app/(app)/rotina/page.tsx` (passar `canManageTasks={perms.bypass || perms.can_manage_tasks}`), `src/app/(app)/inicio/page.tsx`
- Modify (e2e): `tests/e2e/{acoes-tarefa,historico,notas,rotina,rotina-otimista,task-edit,task-edit-page}.spec.ts`
- Modify: `design/DESIGN.md` (nota curta sobre folha/estados/toast)

**Interfaces:**
- Consumes: `TaskSheet` (Tasks 8–9). O gatilho da linha é um `button` com `aria-label="Abrir tarefa: {título}"` contendo o título.
- Início: `inicio/page.tsx` ganha `getMemberPermissions(supabase, userId, home.id)` **dentro do `Promise.all` existente** (sem round-trip extra) e troca o `Link` de cada linha por `<TaskSheet occurrence={o} today={today} userId={userId} canManage={…} homeMembers={…} trigger={<button …/>}>`. Como `inicio/page.tsx` é server component, o gatilho é um `button` simples com o mesmo layout do `Link` atual.

- [ ] **Step 1: Tests** — atualizar `task-occurrence-row.test.tsx` (hoje clica em `Mais opções: …` na l.106): agora `Abrir tarefa: Lavar roupas` abre o `dialog` e `Pular` dentro dele chama `skipOccurrence`; não existe mais `Mais opções: …`; o círculo de concluir continua concluindo sem abrir a folha.
- [ ] **Step 2:** Rodar — falha.
- [ ] **Step 3:** Enxugar o row (preservar: círculo de concluir otimista, meta, badge de checklist que agora abre a folha, nota exibida em itálico); ligar `TaskSheet` no row (passando `onStatusChange`, `rotationInfo`, `homeMembers`, `canManage`); ligar no Início.
- [ ] **Step 4:** Atualizar os 7 specs e2e: onde clicavam `Mais opções`, clicar `Abrir tarefa: {título}` e usar os nomes do contrato da Task 8 (`Pular`, `Adiar`, `Eu pego`, `Adicionar nota`, `Editar tarefa`, `Abrir tarefa completa`); expectativas de "Pular" passam a checar o toast e a saída da lista. (Não executáveis aqui; revisar por leitura contra o contrato.)
- [ ] **Step 5:** `npx vitest run`, `npx tsc --noEmit`, `npm run lint` — verdes.
- [ ] **Step 6:** Verificação no navegador (Supabase local; criar conta em `/cadastro`, fazer onboarding): em 390×844 e desktop — abrir a folha pelo Início e pela Rotina; Pular → toast → desfazer; Descontinuar → desfazer; Excluir (sem desfazer); membro sem permissão (criar 2º usuário ou simular `canManage={false}`); `Adiar`/nota/instruções; `AlertDialog` aberto por cima de uma folha (ex.: ConfirmDialog em outra tela com `Sheet`, se existir) — se nenhum fluxo reproduz, registrar como não verificado. Anexar prints no relato.
- [ ] **Step 7:** Commit `feat(tasks): TaskSheet no Início e na Rotina, remove menu ⋯` (e outro `test(e2e): specs para a task-sheet` se preferir separar).

---

## Self-review (feito)

- **Cobertura do spec:** A (Task 1) · B (Task 2) · C (Tasks 5–7) · D (Tasks 8–10) · E (Tasks 3–4) · testes e e2e (Task 10) · roadmap (F) já está no spec, sem código.
- **Correção ao spec:** o spec supôs que o desfazer de Pular já existia; não existe (`undo_task_occurrence` só aceita `completed`, e `undo-skip-occurrence.test.ts` testa só `undoComplete`). Resolvido sem migration na Task 3 com `undoSkipOccurrence` (RPC `task_occurrence_access` para autorizar + `update` guardado por `status='skipped'`, permitido pelo grant de coluna/RLS de `task_occurrences`).
- **Decisões novas deste plano:** `hasAnyTask` para distinguir "casa sem tarefas" de "semana vazia"; recorrência da folha via `FREQUENCY_SHORT` (a query do Início só traz `frequency_type`); copy de Pular sem "volta amanhã" (inexato para recorrências não diárias); "Editar tarefa"/"Editar frequência" viram um link só para a página de edição e o editor inline do `task-list` é removido.
- **Consistência de nomes:** `toastUndo`, `StateArt`/`StateArtKey`, `TaskSheet`/`TaskSheetConfirm`/`TaskSheetMore`, `canManage` (folha) vs `canManageTasks` (TaskList) — ligados na Task 10.
