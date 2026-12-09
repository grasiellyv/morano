# Task-sheet + Estados — desenho (Etapa 1 do bloco de consistência do rebrand)

## Intenção e por quê
Primeira metade do bloco de consistência do rebrand MORANO. Criar os componentes
transversais (folha de tarefa e estados de interface: vazio, erro, 404, toast) no
design system novo **antes** de Eventos/Onboarding (Etapa 2) e antes de retomar
a branch `manutencao-completa`, para que as telas seguintes já nasçam na base
visual nova e não precisem ser refeitas.

A fonte visual é o pacote de design em `design.versao final/` (pasta local, não
versionada): `task-sheet.jsx`, `screens-states.jsx`, `src/styles/app.css`.
Nota: o `task-sheet.jsx` é um protótipo com store fake em memória — é referência
visual e de interação, não código a portar.

## Objetivos
1. **Task-sheet** como ponto único de ações rápidas de uma tarefa, no Início e na
   Rotina, substituindo o menu ⋯ de `task-occurrence-row.tsx`.
2. **Estados** no design system novo: `EmptyState` (com arte), `ErrorState`,
   `error.tsx`, `not-found.tsx` e toast.
3. **"Desfazer" real** de 4,6s para Pular e Descontinuar.
4. **Quitar as 3 pendências da Frente 0** que esta frente toca: `.toast`
   `position:absolute` sem uso; `.sheet`/`.ov` (z-70/72) acima do `AlertDialog`
   (z-50); `Sheet` sem título acessível.
5. Corrigir **2 vazamentos de tarefas arquivadas** (ver "Servidor").

## Não-objetivos / anti-objetivos
- **Sem migration** e sem soft-delete. Misturar migração de interface com
  alteração de banco foi descartado explicitamente.
- **Excluir não tem Desfazer** (usa confirmação). Se um dia houver soft-delete,
  é outra frente.
- **Fora, cada um em frente própria:** contador "N× ao dia" (repetição
  intradiária), modo offline (St4 do mockup), cartão "sugestões para começar" /
  "Usar rotina sugerida" da Rotina vazia (anotado no roadmap para entrar com o
  redesign de Onboarding), troca de múltiplas casas.
- **Sem estado "dados antigos esmaecidos" no erro** (St3 do mockup): exigiria
  buscar dados no cliente; o erro de rota do Next substitui o conteúdo.
- Anti-objetivo: perder funcionalidade ao remover o menu ⋯ (ver "Task-sheet").

## Abordagens consideradas (e escolhidas)
- **Escopo da interação do mockup:** (1) só visual, (2) visual + Desfazer real,
  (3) fidelidade total incl. N× e offline. **Escolhido: 2 enxuta, sem migration.**
- **Descontinuar:** hoje `archiveTask` apaga a tarefa de vez quando não há
  histórico (e só arquiva quando há) — irreversível. Opções: (1) separar
  Descontinuar (sempre arquiva) de Excluir (`deleteTask`), com `unarchiveTask`;
  (2) manter e só oferecer Desfazer quando há histórico; (3) sem Desfazer.
  **Escolhido: 1.**
- **Onde mora a folha:** (1) substitui o menu ⋯ em Início e Rotina, página de
  detalhe continua; (2) só no Início; (3) substitui também a página.
  **Escolhido: 1.**
- **Toast:** (1) re-estilizar o Sonner (já usado em ~10 arquivos, tem botão de
  ação e duração); (2) provider próprio. **Escolhido: 1.**
- **Arte dos estados vazios:** (1) ícones de marca do pacote por contexto +
  mascotes nas telas cheias, comprimidos para WebP; (2) só `Tile` com lucide;
  (3) SVGs novos. **Escolhido: 1.**
- **Erro:** (1) `ErrorState` reutilizável + `error.tsx` + `not-found` em `(app)`;
  (2) idem com um `error.tsx` por área. **Escolhido: 1.**
- **Rotina vazia:** (1) só visual com CTA "Criar tarefa"; (2) sugestões como
  atalhos; (3) "Usar rotina sugerida" em lote. **Escolhido: 1.**

## Constraints
- Next.js 16 com breaking changes: o `AGENTS.md` manda ler
  `node_modules/next/dist/docs/` antes de escrever código (convenções de
  `error.tsx`, `not-found.tsx`, `next/image`).
- Tokens e classes da Frente 0 (`src/styles/design-system.css`, importado com
  `layer(components)`), componentes `Sheet`, `Tile`, `Pill`, `Button`.
- Tamanhos de toque do rebrand ficam abaixo de 44px por decisão da Frente 0.
- Ilustração: estilo aprovado (flat com grão, traço fino) — aqui só usamos os
  assets prontos do pacote, sem desenhar nada novo.
- E2E não executável neste ambiente (sem browser); validar visualmente no
  dev server (Supabase local via `npx supabase start`, viewport 390×844).

## O desenho

### A. Fundações (pendências da Frente 0)
- **z-index:** `AlertDialog` (overlay e content, hoje z-50) passa a ficar acima de
  `.ov`/`.sheet` (70/72), para um diálogo aberto a partir de uma folha aparecer
  por cima. Toasts do Sonner ficam acima de tudo (o default do Sonner já é
  altíssimo; só conferir).
- **`Sheet` acessível:** exportar `SheetTitle` e `SheetDescription` (wrappers do
  `DialogPrimitive`), e todo uso de `SheetContent` passa a ter título
  (visualmente oculto com `sr-only` quando o design não mostra um). Usos
  existentes de `SheetContent` precisam ser migrados.
- **`.sheet` em desktop:** hoje é `left:0; right:0` e cruza a Sidebar fixa em
  md+. Limitar a largura (centralizada, ~`max-width:480px`) em md+.
  *(Decisão do desenhista, a conferir no navegador.)*
- **`.toast` absoluto** removido de `design-system.css` (o visual passa para o
  Sonner — ver B).

### B. Toast (Sonner re-estilizado)
- `src/components/ui/sonner.tsx`: tema novo via `classNames`/CSS — fundo
  `--ink`, texto branco, raio 16, padding 12/14, ícone em quadradinho
  (22×22, raio 8, fundo `rgba(255,255,255,.17)`), 12.5px/550, botão de ação
  "desfazer" no estilo do `.toast-undo` do mockup. Posição inferior, acima da
  TabBar no mobile (offset ≈ 92px).
- Helper novo `toastUndo(msg, { icon, onUndo })` em
  `src/components/feedback/` — duração fixa **4600ms**, `action.label =
  "desfazer"`. Os ~10 usos atuais de `toast.error`/`toast.success` herdam o
  visual novo sem alteração.
- Ícones do mockup por ação: `pause` (pular), `skip` (descontinuar), `x`
  (excluir), `check`/`refresh` (concluir/desfazer concluído) — mapear para o
  equivalente lucide.

### C. Estados
- **`EmptyState`** (`src/components/feedback/empty-state.tsx`) redesenhado: prop
  de arte (chave de contexto → imagem) e `size`; título (display), descrição,
  ação opcional; sem a caixa tracejada. Mantém a API atual
  (`icon?`, `title`, `description`, `action?`) como compatibilidade para os 3
  usos existentes (manutenção, notificações, compras-mercado), que ganham arte.
- **Arte:** ícones de `brand/` (cesta→Compras, ferramenta→Manutenção,
  pata→Animais, nuvem/sol→Notificações etc.) nos estados pequenos; mascotes
  (`mascote-01`, `mascote-mercado`) nos de tela cheia (Rotina vazia, erro, 404).
  Assets convertidos para **WebP ≈ 100 KB**, em `public/` (ex.
  `public/ilustracoes/`), servidos com `next/image`. Os originais continuam só
  na pasta de design (não versionada). Conversão é um passo único de build
  manual (não vira dependência/script do projeto).
- **`ErrorState`** novo e reutilizável: `Tile` pêssego com ícone `alert`, título
  ("Não conseguimos atualizar" como padrão, sobrescrevível), descrição, botão
  "Tentar novamente" (`Button`), e o `digest` do erro em DM Mono pequeno. Sem a
  lista esmaecida do mockup.
- **`src/app/(app)/error.tsx`** passa a usar `ErrorState`. Por ficar dentro do
  layout de `(app)`, a TabBar continua visível. Mantém `console.error` e o link
  para o início.
- **`not-found`:** novo `src/app/(app)/not-found.tsx` (mascote + "Ir para o
  início"; TabBar visível); o `src/app/not-found.tsx` raiz é restilizado para
  quem está deslogado. O `not-found` de `rotina/tarefas/[id]/editar` é revisado
  para usar o mesmo componente.
- **Rotina vazia:** estado de tela cheia com mascote, "A casa está em
  silêncio.", descrição curta e botão "Criar tarefa" → fluxo de criação atual.
  Sem cartão de sugestões.
- **Unificar `EmptyCard`** de `task-list.tsx` (4 usos: semana vazia, filtros
  sem resultado, dia vazio) no novo `EmptyState`, em variante compacta.

### D. Task-sheet
**Comportamento.** Tocar numa tarefa (linha do Início e da Rotina) abre a
`TaskSheet` como ponto único de ações rápidas; o menu ⋯ de
`task-occurrence-row.tsx` é **removido** e o arquivo enxuga (hoje 564 linhas).
A página `/rotina/ocorrencia/[id]` continua como destino de "Abrir tarefa
completa" (notas longas, atribuição, compras, histórico).

**Conteúdo da folha** (visual do mockup — `Tile` da categoria, eyebrow, título
`h2`, pills, subtarefas, ações, editar frequência, abrir completa):
- Cabeçalho: `Tile` + categoria + recorrência por extenso (`describeRecurrence`),
  botão fechar; título; pills (hoje/fechada hoje, quando, responsável).
- **Subtarefas = o checklist por ocorrência já existente** (`ChecklistList`,
  `occurrence_checklist_states`), com a barra de progresso. Adicionar/remover
  item continua usando `actions-checklist.ts`.
- **Ações rápidas (3 botões do mockup):** Pular · Descontinuar · Excluir.
  - **Pular:** executa direto (`skipOccurrence`), fecha a folha e mostra
    `toastUndo` ("saiu do dia. Volta amanhã, sem virar atraso."); o desfazer
    reverte a ocorrência (ver "Servidor").
  - **Descontinuar:** abre a confirmação em folha (`ConfirmSheet` do mockup,
    `Tile` lilás); ao confirmar, executa e mostra `toastUndo` ("descontinuada.
    O histórico fica guardado.") com `unarchiveTask`.
  - **Excluir:** confirmação em folha (`Tile` pêssego, botão laranja,
    texto sobre o que vai junto); **sem Desfazer**.
- **Editar frequência:** leva ao editor de recorrência existente
  (`ScheduleEditPanel` / `/rotina/tarefas/[id]/editar`), como o menu fazia.
- **Abrir tarefa completa:** `Link` para `/rotina/ocorrencia/[id]`.
- **Preservar o que o menu ⋯ fazia** (não está no mockup; *decisão minha*, para
  não perder funcionalidade): **Eu pego / Liberar para a casa**, **Adiar**,
  **Como fazer** (instruções, quando existem) e **Adicionar/Editar nota**
  entram na folha como linha secundária de ações compactas, abaixo das 3
  principais. O desenho exato dessa linha é do builder, seguindo `.acts`/`.btn`
  do design system.
- **Permissões:** Descontinuar e Excluir só aparecem com `can_manage_tasks`
  (ou bypass de dono/admin); sem permissão, a folha não renderiza esses botões.
  Pular/Adiar/Eu pego seguem as regras que já existem nas actions.
- **Fechamento/estados:** `Sheet` (Radix) com título acessível; ações em
  andamento desabilitam o botão (`isPending`); erro de action vira
  `toast.error` (padrão atual do app).

**Pontos de entrada.** Rotina: `TaskOccurrenceRow` (dentro de `task-list.tsx`)
abre a folha ao tocar na linha (o círculo de concluir continua concluindo, sem
abrir a folha). Início: as linhas hoje são `CompleteCircleButton` + `Link` para
`/rotina/ocorrencia/[id]` em `inicio/page.tsx`; o `Link` vira o gatilho da
folha. O builder precisa conferir se o formato de dados do Início (`o.task…`)
dá para a folha o que ela precisa (checklist, instruções, `routine`, permissões)
ou se a query do Início precisa selecionar mais colunas.

### E. Servidor (sem migration)
- **`unarchiveTask`** (nova, em `actions.ts`): mesma checagem de permissão de
  `archiveTask` (`can_manage_tasks`/bypass), `update tasks set status =
  'active'`, mesma lista de `revalidatePath`. O `extend-window` repõe as
  ocorrências futuras sozinho.
- **`archiveTask` muda de comportamento:** passa a **sempre** arquivar
  (`status='archived'`), mesmo sem histórico (hoje apaga). **Excluir** é
  `deleteTask` (já existe), com confirmação. A tela de edição de tarefa
  (`ArchiveTaskButton`) continua chamando `archiveTask`; o texto dela deve
  refletir que arquivar não apaga mais.
- **Desfazer Pular:** *correção pós-spec* — **não** existe suporte hoje:
  `undo_task_occurrence` só aceita ocorrência `completed` (e
  `undo-skip-occurrence.test.ts` só testa `undoComplete`). Sem migration, entra
  uma action nova `undoSkipOccurrence`: autoriza via a RPC
  `task_occurrence_access` (mesmas regras de `skipOccurrence`) e faz
  `update status='pending' where status='skipped'` (permitido pelo grant de
  coluna e pela RLS de `task_occurrences`); se a ocorrência mudou nesse meio
  tempo, falha com mensagem em vez de sobrescrever.
- **Vazamentos de arquivadas (já existem hoje para arquivadas com histórico):**
  1. `src/features/notifications/queries.ts` (~linha 83): as ocorrências
     pendentes de tarefa arquivada geram notificação de "atrasada". Filtrar por
     `tasks.status in ('active','paused')` (join `!inner`).
  2. `src/features/tasks/queries.ts` — contagem do calendário (~linha 212):
     contar só ocorrências de tarefas `active`/`paused` (join `!inner` +
     filtro), alinhado ao que os filtros em JS das demais queries já fazem.
  O builder revisa as demais queries de `task_occurrences` listadas na
  investigação (`getOccurrencesForWeek` etc.) — as listas de Rotina/Início já
  filtram em JS; histórico mostra arquivadas de propósito.

### F. Roadmap (anotar, não implementar)
Cartão "sugestões para começar"/"Usar rotina sugerida" da Rotina vazia → junto
com o redesign de Onboarding (usa `src/features/onboarding/catalog.ts`).
Contador N× ao dia, modo offline, soft-delete para Desfazer de Excluir.

## Testes e verificação
- Vitest, padrão dos testes existentes (`feedback.test.tsx`, etc.):
  `EmptyState`, `ErrorState`, `toastUndo`, `TaskSheet` (permissões escondem
  Descontinuar/Excluir; Pular dispara toast com desfazer; confirmação de
  Excluir sem desfazer), `unarchiveTask`, `archiveTask` (sempre arquiva) e
  `deleteTask`, queries corrigidas (notificações e calendário não contam
  arquivadas).
- Specs e2e que usam o menu ⋯ (buscar por "Mais opções") precisam ser
  atualizadas para a folha, mesmo sem poder rodá-las aqui.
- Verificação visual no navegador (390×844 e desktop): folha, empty states,
  erro (forçar um `throw`), 404, toast com desfazer, e `AlertDialog` aberto a
  partir de uma folha.
- Suíte completa (`npm test`), `tsc` limpo.

## O que fica a cargo do builder
- Layout exato da linha secundária (Eu pego / Adiar / Como fazer / Nota).
- Mapeamento final contexto→arte e nomes dos arquivos em `public/`.
- Mecânica de passar `canManage` até a folha (prop vinda do server, via
  `getMemberPermissions`).
- Estrutura interna da `TaskSheet` (views `task`/`edit`/confirmações) e
  divisão em arquivos.
- Ordem das tasks do plano (sugestão: fundações → toast → estados → servidor →
  folha → remoção do ⋯ e e2e).

## Calls minhas para conferir ao ler
1. Folha absorve Eu pego/Liberar, Adiar, Como fazer e Nota (o menu ⋯ tinha e
   o mockup não).
2. Descontinuar tem confirmação em folha (como no mockup) antes do Desfazer.
3. `.sheet` limitado a ~480px e centralizado em md+.
4. `AlertDialog` sobe de z-index (em vez de rebaixar `.ov`/`.sheet`).
5. Conversão de assets para WebP é passo manual único, sem nova dependência.
6. `ArchiveTaskButton` na edição de tarefa continua e passa a só arquivar.
