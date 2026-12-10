# Etapa 2b — Redesign de Eventos (design)

Data: 2026-12-09. Segundo e último ciclo da Etapa 2 do bloco de consistência
do rebrand MORANO (2a Onboarding já na `main`, merge `1f09517`).

## Intenção

O formulário de compromisso/evento e seus satélites ainda estão no visual
antigo (inputs shadcn, `text-sm`, quatro cartões de tipo com cores fixas).
Refazê-los no design system novo ("névoa"), na linha do mockup
`screens-evento.jsx`, **sem mudar dados nem comportamento**.

## O que o mockup desenha × o que o app tem

O mockup descreve um "evento" maior: cadastro em 2 etapas, lista sugerida com
quantidade por pessoa, tarefas provisórias com status, cartões numa lista de
eventos e tela de detalhe. O app tem **compromissos do calendário**: o
`EventForm` abre em folha dentro da Rotina (`task-list.tsx`, seções "Novo
compromisso" / "Editar compromisso"), o `EventChip` aparece na lista/semana, e
o `EventItemsField` (só para quem tem permissão de Compras) põe itens na lista
de compras. Não existe detalhe nem lista de eventos próprios. Esta etapa aplica
a linguagem visual do mockup ao que existe, sem criar telas novas.

## Metas

- `EventForm` no sistema novo: `.field` + `.input`, rótulos com a tipografia
  fechada no onboarding (11.5px/650, `--ink-2`), erros `.field-error`/
  `--destructive`.
- Tipo do compromisso como fileira de pílulas selecionáveis (`aria-pressed`),
  mantendo os 4 valores atuais do banco (`aniversario`, `jantar` "Festa",
  `visita` "Compromisso", `outros`) e o mapeamento de `normalizeType`.
- Data de início/fim e hora de início/fim em pares lado a lado (como DATA/HORA
  do mockup); em ≤ 360px empilham.
- Rodapé: "Criar evento"/"Salvar" em `btn-dark`, "Excluir" no padrão
  destrutivo do design system, alvos ≥ 44px, estados `pending`/disabled iguais
  aos de hoje.
- `EventItemsField`: mesma pele (seção com `.flat`/`.card`, chips de itens com
  `.pill`, linha de adição com `.field-input` e `.btn`), sem tocar na lógica.
- `EventChip`: troca as cores fixas por tokens/classes do sistema (tom por
  tipo), mantendo o rótulo, o título, a hora e o selo "Evento".

## Não-metas / anti-metas

- **Sem migrations, sem mudança em schemas Zod, actions, queries ou props
  públicas dos componentes.**
- **Fora (continuam no roadmap, exigem dado novo):** tela de detalhe, lista de
  eventos com cartões, tarefas provisórias, quantidade por pessoa, "quem
  organiza", lembrete configurável, etapa 2 de lista sugerida.
- Fora também: o contêiner das folhas "Novo/Editar compromisso" em
  `task-list.tsx` (pertence à Rotina; só entra se o `EventForm` ficar
  visivelmente destoante dentro dele — decisão do plano).
- Anti-meta: quebrar os testes. Os de unidade de `src/features/events/**` e o
  uso de `EventChip`/`EventForm` em `task-list` passam como estão (ou com
  ajuste mecânico de classe).

## Restrições

- Next.js 16.4.6: ler `node_modules/next/dist/docs/` antes de código específico
  de Next (AGENTS.md). Aqui é só apresentação.
- CSS novo sempre em `design-system.css` (já importado com `layer(components)`),
  como regras simples sob um único cabeçalho de comentário; **sem** novo
  `@layer` aninhado.
- Armadilha conhecida (Etapas 2a/Task 3): componentes compartilhados
  (`Label`, `Input`, `Button`) trazem utilitários Tailwind que vencem
  `@layer components`. Ao aplicar `.field-label`/`.field-input` por esses
  componentes, sobrescrever por `className` (twMerge) e cobrir com teste de
  `className`. Preferir elementos nativos + classe do sistema quando simples.
- Contraste: texto secundário usa `--ink-2`; `--ink-3` só para texto grande ou
  decorativo. Erros em `--destructive`. Sem cor nova fixa além do que o
  mockup/tokens já definem (as cores por tipo do `EventChip` viram tokens).
- Foco visível em todo controle novo; alvos de toque ≥ 44px; nomes longos
  quebram (`min-width:0; overflow-wrap:anywhere`) até 320px.

## Contrato de acessibilidade (testes)

Não podem mudar (usados nos testes de unidade e em `task-list`):

- `EventForm`: label "Nome" (input `title`), rótulos "Data de início", "Data
  de fim" (+ "(opcional)"), "Hora de início", "Hora de fim", "Descrição"
  (`/Descrição/`), grupo/botões de tipo com `aria-pressed`, botão "Criar
  evento" (ou "Salvando…" em `pending`), botão "Salvar" no modo edição, botão
  "Excluir" com diálogo de confirmação ("Excluir evento", confirmar "Excluir"),
  campo oculto `event_type`, ids `event-title`, `event-start-date` etc.,
  formulário `id="event-main-form"` com o submit via `form=`.
- `EventItemsField`: título "Itens / Compras necessárias", "Já na lista",
  "Comprado", `aria-label` "Produto do evento", "Quantidade do item", "Unidade
  do item", "Adicionar item", "Remover <nome>", "Remover <nome> da lista de
  compras", link "Ver na lista de compras" para `/compras`, mensagem "Sem
  permissão para Compras.", Enter adiciona sem enviar o formulário.
- `EventChip`: texto "<rótulo do tipo>", título, hora e selo "Evento" como hoje.
- O `eventos.spec` do Playwright já está desatualizado (usa "Título" e um
  `select` de "Tipo" que o formulário atual não tem). **O contrato é o código
  de hoje**; esse spec não é corrigido nesta etapa.

## Abordagens consideradas

1. Só trocar cores/tokens (sem mexer em estrutura). Seguro, mas o formulário
   continua com cara de shadcn.
2. **Pele + estrutura sem dado novo (escolhida)**: pílulas de tipo, pares de
   data/hora, rodapé e itens no sistema novo; nenhuma tela ou campo novo.
3. Construir detalhe + lista de eventos do mockup: exige tarefas provisórias,
   quantidade por pessoa e "quem organiza" (dado novo, migrations).

Escolha do usuário em 2026-12-09: opção 2 (mesmo recorte da 2a).

## Desenho por componente

**Tipo.** Fileira que quebra linha (`flex-wrap`), cada opção uma pílula com
alvo de toque de pelo menos 44px de altura: selecionada = `--ink` com texto branco,
demais = borda `--line`. Os ícones SVG atuais saem (o mockup não usa); o nome
acessível continua sendo o rótulo ("Aniversário", "Festa", "Compromisso",
"Outros").

**Campos.** Nome (largura total), depois dois pares: Data de início + Hora de
início; Data de fim + Hora de fim (opcionais). Entradas `type="date"`/`"time"`
nativas com `.field-input`. Descrição com `<textarea>` na mesma classe, sem
redimensionar. Erros por campo sob o campo, ligados por `aria-describedby`
quando ainda não estiverem.

**Itens.** `EventItemsField` vira um bloco `.flat` com cabeçalho, nota de apoio,
chips de itens adicionados, e a linha produto + quantidade + unidade +
"Adicionar" com altura 44–50px e quebra em telas estreitas.

**Chip.** Tom por tipo via classes `ev-tone-*` (ou variáveis CSS) em vez de
`style` com hex; o chip compacto do calendário mantém `truncate` e `title`.

## O que fica para o plano

Nomes exatos das classes novas, quais utilitários Tailwind precisam de
sobrescrita, a ordem das tasks (provável: 1 base de CSS + chip, 2 formulário,
3 itens, 4 verificação no navegador e nota em `design/DESIGN.md`) e a decisão
sobre o contêiner das folhas em `task-list.tsx`.
