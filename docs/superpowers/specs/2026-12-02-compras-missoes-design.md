# Compras com missões — design

## Intenção e porquê

Hoje, em Compras, a única camada de organização é a **categoria do produto**
(Alimentos, Limpeza…). O handoff em `design.versao final/README.md` propõe uma
segunda camada, **missão de compra** — por que a pessoa está comprando aquilo
— como eixo principal de agrupamento, com a categoria passando a secundária.
Quatro missões: **Abastecimento**, **Do mês**, **Semanal**, **Ocasião**.

Esta é a segunda frente do rebrand (depois da Frente 0 — fundação visual,
já mesclada em `main`). Reaproveita os tokens, `Pill`, `Card`, `Tile` e `Av`
que a Frente 0 criou.

## O que existe hoje (ponto de partida real)

- `mission` já existe em `shopping_items` e `shopping_lists`, com 3 valores:
  `abastecimento | reposicao | ocasioes` ([schemas.ts](../../../src/features/shopping/schemas.ts),
  migration `20261123000004_shopping_v3.sql`).
- `/compras` ([page.tsx](../../../src/app/(app)/compras/page.tsx)) é **uma página
  só**: cabeçalho → resumo/progresso → chips de filtro por missão → chips de
  filtro por categoria → itens pendentes **agrupados por categoria** → listas
  nomeadas (`NamedListsSection`) → itens comprados. Não há abas dentro de
  Compras.
- `/compras/modo` é uma rota própria (tela cheia, fundo claro hoje — não
  escuro), itens agrupados por categoria também.
- `AddItemForm` já tem um seletor de missão (radio simples, 3 valores, opcional,
  "Nenhuma" permitida).
- `ListLinkFields`, usado na criação/edição de lista nomeada, **já tem** um
  `<select>` de missão (opcional). O handoff assumia que esse campo não existia
  — já existe, só precisa de nova pele e dos 4 valores novos.
- `src/features/tasks/components/shopping-shortcut.tsx` grava `mission:
  "reposicao"` ao criar um item a partir de uma tarefa — ou seja, "reposição"
  hoje significa precisamente "repõe o que está acabando em casa", que é a
  definição do **novo** "Abastecimento".
- `src/features/events/save-items.ts` grava `mission: "ocasioes"` para itens
  gerados por evento — equivalente direto ao novo "Ocasião".
- Categoria continua sendo um campo real e editável
  (`shopping_categories` + `ManageCategoriesDialog`) — não é removida, só
  deixa de ser o agrupamento visual principal.

## Objetivos

- Toda tela de Compras passa a agrupar por missão em vez de categoria.
- Item e lista nomeada ganham a missão como decisão primária na captura.
- Dados existentes migram para a nova taxonomia sem perder informação nem
  sumir de filtro algum.

## Não-objetivos (fora desta frente)

- Abas **Eventos** e **Caderno** do segmented control do handoff — não têm
  equivalente hoje; ficam para uma frente futura que as desenhe de verdade.
- Qualquer mudança na barra de navegação inferior do app (`BottomNav`) ou na
  troca para o novo `TabBar` da Frente 0 — decisão já tomada de adiar para a
  frente de Casa.
- Persistência do filtro de missão entre sessões.
- Seletor de missão no fluxo de evento (continua caindo em "Ocasião" por
  convenção).

## Anti-objetivos

- Não esconder nenhum item **que já existir** sem missão por causa da
  migração. `mission: null` (de dados antigos, ou de item sem categoria
  também) sempre aparece em algum grupo visível (ver backfill). Isto é sobre
  dados em trânsito — itens novos, criados depois desta frente, sempre têm
  missão (ver ruling 4).
- Não remover nem esconder a categoria — ela continua existindo como campo
  editável e como filtro secundário na tela Mercado (ver ruling 8).

## Restrições

- Reaproveitar os tokens/primitivos da Frente 0 (`Pill`, `Card`, `Tile`,
  tokens de cor/raio/espaço) em vez de introduzir CSS paralela.
- Ícones só lucide-react, traço 1.75, sem emoji (regra do design system).
- O teste de contraste automatizado em `src/app/tokens.contrast.test.ts` é a
  régua para qualquer opacidade de texto nova.

## Abordagens consideradas

**A — mínima:** manter a página única de hoje, só troca o agrupamento de
categoria para missão e migra o schema. Mais rápido, mas não entrega a
separação Listas/Mercado que o handoff especifica com alta fidelidade, e
mantém a página sobrecarregada (filtros de missão + categoria + itens +
listas nomeadas + comprados, tudo empilhado).

**B — como no handoff (escolhida):** acrescenta um segmented control no topo
de `/compras` com 2 segmentos ativos — **Listas** e **Mercado** — dentro da
mesma rota (sem rota nova, sem mudança na navegação inferior):
- **Listas** = o que hoje é `NamedListsSection`, promovido a conteúdo
  principal do segmento, com `MissionFilter` e cards de lista mostrando a
  missão.
- **Mercado** = a lista de itens pendentes/comprados de hoje, agrupada por
  missão em vez de categoria, com o mesmo `MissionFilter`.
- `/compras/modo` continua sendo sua própria rota; só troca o agrupamento
  para missão.

Motivo: o handoff pede fidelidade alta e as duas telas têm propósitos
realmente diferentes (gerenciar listas vs. conferir itens de uma compra em
andamento) — vale separá-las agora, antes que a página única fique ainda mais
cheia.

## Decisões tomadas (rulings — revise ao ler)

1. **Backfill de `mission`** (ver tabela abaixo) — migração renomeia/remapeia
   os 3 valores antigos para os 4 novos; nenhum item antigo some de filtro.
2. **Etiqueta de missão (`.mm-tag`) no modo mercado**: aparece só quando o
   filtro ativo é "Tudo" (comportamento pretendido do handoff, não o do
   protótipo).
3. **Persistência do filtro**: não persiste nesta frente (reseta ao trocar de
   segmento/aba, como hoje).
4. **Missão na criação de lista**: já existe (`ListLinkFields`); só muda de
   `<select>` para pills no novo visual e passa a oferecer os 4 valores
   novos. Continua opcional — "sem missão" é um grupo visível, não um erro.
5. **Missão no evento**: continua convencionada como "Ocasião", sem seletor.
6. **Contraste da etiqueta** `rgba(255,255,255,.4)` do handoff: o builder
   calcula a opacidade mínima que passa no teste de contraste automatizado
   contra o fundo `#111017` do modo mercado (o handoff já sugere `.52` como
   piso).
7. **Barra de abas inferior (Ponto 5 do handoff)**: fora de escopo. Hoje o
   `TabBar` da Frente 0 (ainda não ligado) já usa `.tab-item{flex:1}` igual
   para todos os itens — não reproduz o bug específico do protótipo
   (`flex:1 0 auto` só no item ativo). Não há nada para corrigir agora.
8. **Chips de categoria em Mercado**: o handoff (§2) não lista uma linha de
   filtro por categoria nessa tela — só `MissionFilter`. Mas o anti-objetivo
   de não esconder a categoria pede que ela continue filtrável. Call: manter
   a linha de chips de categoria que já existe hoje (`shopping-list.tsx`,
   linhas 292-320), como filtro secundário **abaixo** do `MissionFilter`. O
   handoff lista o que é novo, não uma lista exaustiva do que remover — manter
   uma funcionalidade existente e testada custa pouco e evita regressão. Me
   corrija se preferir seguir o handoff à risca aqui.
9. **Missão obrigatória na criação de item**: o handoff é explícito (linha 230
   e 265 — "missão é obrigatória e o default é Abastecimento"; no modelo de
   dados, `mission: MissionId // novo, obrigatório`), o que eu tinha
   subestimado ao escrever a primeira versão deste doc. A partir desta
   frente, `addItemSchema.mission` passa a obrigatório com default
   `"abastecimento"` (hoje é opcional, "Nenhuma" permitida) — a pill de
   Abastecimento já vem pré-selecionada no sheet. Isso não conflita com o
   anti-objetivo de não esconder item sem missão: aquele é sobre dados
   antigos em migração, este é sobre item novo daqui pra frente. Listas
   nomeadas continuam com missão opcional (ruling 4) — a obrigatoriedade é só
   no item.
10. **Modo mercado ganha o subsistema de filtro completo**, não só a troca de
    agrupamento — ver "Escopo por tela" abaixo, corrigido.

### Backfill de `mission` (3 valores antigos → 4 novos)

| Valor antigo | Valor novo | Por quê |
|---|---|---|
| `reposicao` | `abastecimento` | `shopping-shortcut.tsx` já usa "reposição" como "repõe o que está acabando em casa" — é a definição exata do novo Abastecimento. |
| `ocasioes` | `ocasiao` | Equivalência direta; `save-items.ts` (eventos) já usa esse valor. |
| `abastecimento` (antigo, opção genérica/padrão) | `mes` | Era o valor genérico de "compra grande"; mais próximo de "Do mês" do que de qualquer outro. |
| — | `semana` | Nasce vazia; não há valor antigo equivalente — é uma missão nova de verdade. |
| `null` | `null` | Continua null; aparece no grupo "sem missão" dentro de "Tudo", nunca escondido. |

## Modelo de dados

- Migration: trocar o `CHECK` de `shopping_items.mission` e
  `shopping_lists.mission` para
  `abastecimento | mes | semana | ocasiao`, e então rodar o backfill da
  tabela acima nas duas tabelas (`UPDATE ... SET mission = CASE ... END`)
  **antes** de aplicar o novo `CHECK`, para não violar a constraint em
  trânsito.
- `MISSIONS` em [schemas.ts](../../../src/features/shopping/schemas.ts) e o
  tipo em [queries-lists.ts](../../../src/features/shopping/queries-lists.ts)
  (`ShoppingList["mission"]`) mudam para os 4 valores novos.
- `MISSION_LABELS` ganha os rótulos novos: Abastecimento, Do mês, Semanal,
  Ocasião.
- Cada missão carrega tom de `Pill`, cor de ponto e ícone lucide (tabela do
  handoff, linha 318-323): Abastecimento → `butter`/`#D9A81C`/`Box`; Do mês →
  `peach`/`#DE7C38`/`Calendar`; Semanal → `mint`/`#3F8A5B`/ícone de cesta
  (`ShoppingBasket` ou equivalente disponível em lucide-react); Ocasião →
  `lilac`/`#8B6FD4`/`CalendarPlus`. Confirmar nome exato do ícone de cesta na
  versão instalada de `lucide-react` na implementação.

## Escopo por tela

### Segmented control (novo, `.seg`)

No topo de `/compras`, abaixo do cabeçalho: botões **Listas · Mercado**
(Eventos/Caderno fora de escopo — nem como desabilitado). Estado local
(`useState`), não vira parâmetro de rota.

### Segmento Listas

Promove `NamedListsSection` a conteúdo principal. Acrescenta, nesta ordem:
`MissionFilter` (chips com ponto + contador, usando `Pill`) → `MissionSummary`
(linha de resumo, texto muda com o filtro) → cards de lista (mostrando a
missão no subtítulo, como já fazem hoje via `MISSION_LABELS`) → listas
agrupadas por `MissionHead` quando o filtro é "Tudo".

### Segmento Mercado

O que hoje é a lista de itens pendentes/comprados da página única, mas:
`groupByCategory` → `groupByMission` (categoria passa a aparecer dentro da
segunda linha do item, como já ocorre hoje: `{qtd} · categoria`). Mantém o
`MissionFilter`, a linha de chips de categoria como filtro secundário
(ruling 8), busca, formulário de novo item e itens comprados como estão.
`HistoryRecover` (hoje entre os itens pendentes e `NamedListsSection` na
página única) muda de lugar para dentro deste segmento — é sobre
re-adicionar produtos já comprados antes, que é exatamente o que se faz
numa compra em andamento, não ao gerenciar listas.

### Modo mercado (`/compras/modo`)

Não é só troca de agrupamento — o handoff (§3) especifica um subsistema de
filtro próprio, independente do filtro da aba Mercado (o estado não
atravessa a navegação entre as duas telas):
- **Barra de missões** (`.mm-miss`): chips com ponto + contador, primeiro
  chip "tudo" com o total de pendentes. Estado local da tela.
- **Título dinâmico**: "Mercado do mês" quando o filtro é "tudo"; nome da
  missão quando filtrado.
- **Contador e barra de progresso recalculados** pelo escopo filtrado
  (`{concluídos}/{itens do escopo atual}`), não pelo total geral.
- **Etiqueta de missão no item** (`.mm-tag`) só aparece com filtro "tudo"
  (ruling 2).

Fundo escuro do handoff (`#111017`) fica para avaliação do builder: hoje a
tela usa `var(--background)` claro — decidir se este é o lugar de introduzir
o modo escuro ou se isso é uma frente própria. **Ponto para o builder
confirmar com o parceiro humano se achar que é grande demais para decidir
sozinho.**

### Sheet "Novo item"

`AddItemForm` já tem o campo de missão — troca de radio simples para pills
com ponto e a frase explicativa por missão (linhas 160-164 do handoff),
reordenando para antes de Categoria (hoje Categoria vem primeiro).

### Sheet "Nova lista" / editar lista

`ListLinkFields` já tem o `<select>` de missão — troca para pills no mesmo
padrão do item, mantendo opcional.

## O que fica a cargo do builder

- Nomes exatos de classe CSS novas (`.seg`, `.mchip`, `.mm-tag`, `.listcard`,
  `.shopi`, `MissionHead`) — seguir as medidas do handoff, mas são livres
  para reaproveitar `Pill`/`Card`/`Tile` da Frente 0 em vez de CSS do zero
  onde o primitivo já cobrir o caso.
- Nome exato do ícone de "Semanal" em lucide-react.
- Se o fundo escuro do modo mercado entra nesta frente ou fica para depois
  (ver nota acima).
- Testes: cobertura mínima esperada é a mesma already-established pattern do
  repo — um teste por componente novo, mais um teste de migração/backfill
  (dado um item com cada valor antigo, confirma o valor novo).
