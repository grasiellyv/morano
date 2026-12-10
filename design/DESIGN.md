# Morano — Design handoff (mobile)

Referência visual: pasta `reference/*.dc.html` (marcação e estilos exatos de cada tela). Este arquivo é a fonte de verdade para tokens, componentes e comportamento. Implemente na stack atual do projeto, sem trocar de framework. **Não remover nenhuma funcionalidade existente**: rotina, compras, manutenção, casa/moradores, ajustes, notificações.

## Princípios (o app existe para aliviar carga mental)
- Sensação: calma, clara, leve. Paleta névoa — neutros de papel/tinta (`--paper`, `--surface`, `--wash`, `--ink`) com pastéis de apoio (`--fog-*`) e um punhado de acentos saturados (`--magenta`, `--orange`, `--lilac`, `--mint`, `--gold`). Verde só em dois papéis: "concluído" (`--done-*`) e ações de adicionar/criar (`--add`, hoje = `var(--magenta)`, não um 6º acento dedicado).
- Ícones: só lucide-react (ou SVG próprio no mesmo grid 24px, cantos/terminais redondos). Traço único `--icon-stroke: 1.75`, aplicado via CSS a todo `svg.lucide` — ver "Ícones" abaixo para o que mudou e o que não mudou nesta frente. Sem emoji na interface — categorias de compras guardam a chave do ícone (ver `src/features/shopping/category-icon.tsx`).
- Hierarquia por escala e peso: no máximo um texto grande e fino por tela; o resto pequeno e quieto.
- Estado ativo por luminosidade (escuro sobre claro / claro sobre escuro), não por cor saturada.
- Linguagem de cuidado: "Faltam 4 coisas leves para hoje", nunca "4 pendentes".
- Sem gamificação punitiva: sem contador de sequência, sem marcar dia perdido.
- Sem fotos de ambientes. Avatares de moradores: foto do morador, com iniciais como fallback.

## Tipografia
Quatro fontes locais, carregadas via `next/font` em `src/app/layout.tsx` e expostas como `--font-ui`/`--font-display`/`--font-serif`/`--font-mono`:
- **Figtree** (`--font-ui`) — UI e corpo: itens, legendas, badges, botões, inputs, navegação. É a fonte de `--font-sans` (`src/app/globals.css:46`).
- **Bricolage Grotesque** (`--font-display`) — títulos e números de destaque. É a fonte de `--font-title`/`--font-heading` (`src/app/globals.css:47-48`) e do wordmark (`Logo`, `src/components/brand/logo.tsx:27`).
- **Instrument Serif** (`--font-serif`) — serifa de apoio, carregada mas sem classe utilitária própria ainda em `design-system.css`.
- **DM Mono** (`--font-mono`, via Google Fonts) — números tabulares (`.mono`, `.num`).

Escala tipográfica (classes utilitárias de `src/styles/design-system.css`, todas com `font-family: var(--font-display)` exceto `.t`/`.body`/`.small`/`.tiny`/`.eyebrow`, que não fixam `font-family` e herdam `--font-sans` do `body`):
| Classe | Tamanho / peso | Detalhe |
|---|---|---|
| `.display` | peso 600, *sem* tamanho fixo na classe | line-height .96, letter-spacing -3.5%; quem usa define o tamanho por contexto (ainda não aplicada em nenhuma tela real) |
| `.h1` | 30px / 600 | line-height 1.02, letter-spacing -3.5% |
| `.h2` | 23px / 600 | line-height 1.08, letter-spacing -3% |
| `.h3` | 17px / 600 | line-height 1.16, letter-spacing -2.2% |
| `.t` | 14.5px / 600 | line-height 1.28, letter-spacing -1.2% — título de linha/item |
| `.body` | 14px / 400 | line-height 1.52, cor `--ink-2` |
| `.small` | 12.5px / 400 | line-height 1.45, cor `--ink-2` |
| `.tiny` | 11px / 500 | line-height 1.4, cor `--ink-3` |
| `.eyebrow` | 11.5px / 650 | cor `--ink-3`, letter-spacing -0.8%; **só a primeira letra** fica maiúscula (`::first-letter`), não é all-caps |

`h1`/`h2` do HTML nativo herdam `--font-title` (Bricolage Grotesque) globalmente (`src/app/globals.css:216-219`); o resto do texto herda `--font-sans` (Figtree) pelo `body` (`src/app/globals.css:221-222`).

## Cores
Paleta bruta (névoa), definida em `:root` em `src/app/globals.css:61-90`:

| Token | Valor |
|---|---|
| `--fog-lilac` / `--fog-rose` / `--fog-peach` / `--fog-butter` / `--fog-mint` / `--fog-sky` | #E6DFF6 / #F8DFDB / #FCE6CE / #FAF0C6 / #DAEEDD / #DDE6F5 |
| `--paper` / `--paper-2` | #FBF9F6 / #F4F1EC |
| `--surface` | #FFFFFF |
| `--wash` | #F6F3EE |
| `--ink` / `--ink-2` / `--ink-3` | #17131C / #5C5566 / #9A93A4 |
| `--line` / `--line-soft` | rgba(23,19,28,.09) / rgba(23,19,28,.055) |
| `--magenta` / `--orange` / `--lilac` / `--mint` / `--gold` | #D62B8F / #F0601F / #8B6FD4 / #3F8A5B / #B98A19 |

Essa é a única paleta ativa — **o app não tem modo escuro** (`src/app/globals.css:6`: a variante `dark` fica presa a uma classe que nunca é aplicada).

Os tokens antigos (nomes legados `--background`, `--card`, `--muted`, `--primary`, `--destructive`, `--border`, `--input`, `--ring`, `--add`, etc.) continuam existindo com os mesmos **nomes** mas foram remapeados (big-bang, Tarefa 2 da Frente 0) para resolver a partir da paleta acima — toda tela que já usava esses tokens re-temeou automaticamente, sem edição tela a tela. Valores atuais (`src/app/globals.css:103-158`):
| Token legado | Resolve para |
|---|---|
| `--background` / `--card` / `--popover` | `var(--paper)` / `var(--surface)` / `var(--surface)` |
| `--foreground` / `--card-foreground` / `--popover-foreground` | `var(--ink)` |
| `--primary` | `var(--ink)` (texto `#FFFFFF`) |
| `--secondary` / `--muted` / `--accent` | `var(--wash)` |
| `--muted-foreground` | `var(--ink-2)` |
| `--border` | `var(--line)` |
| `--destructive` | **`#8A4A18`** (valor literal, não `var(--orange)` — `var(--orange)` falha o teste de contraste `src/app/tokens.contrast.test.ts`, ~3.12:1 sobre `--paper`; `#8A4A18` mede ~6.37:1) |
| `--input` / `--ring` | **`var(--ink-2)`** (não `var(--ink-3)` — `--ink-3` mede ~2.8:1 sobre `--paper`/`--muted`, abaixo do mínimo 3:1 do WCAG 1.4.11; `--ink-2` mede ~6.6:1) |
| `--radius` | `18px` (igual a `--r-m`) |
| `--add` / `--add-hover` / `--add-ink` | `var(--magenta)` (sem tom de hover próprio — `.btn-pink` só encolhe em `:active`) |
| `--add-foreground` | `#FFFFFF` |

Tokens que **não** foram tocados por essa remapeação, por pertencerem a telas específicas fora do escopo desta frente: `--shadow`, `--glow`, `--warn-bg`/`--warn-ink`/`--warn-icon`, `--nav-item`, `--nav-active`/`--nav-active-ink`, todos os `--hero-*` (inclui os três tons por período do dia), `--done-*`, e a paleta da tela de boas-vindas (`--lavender-*`, `--pink-*`, `--peach-*`, `--orange-*` da boas-vindas — não confundir com o novo acento `--orange`, `--yellow-300`, `--green-*`). Exceção pontual: `--nav-bg` mudou de um branco-creme (`rgba(255,250,244,.88)`) para o branco translúcido da nova paleta (`rgba(255,255,255,.94)`).

Contraste: texto >= 4.5:1.

## Forma e espaçamento
Escala de raios, `src/app/globals.css:85-90`: `--r-xs: 10px` · `--r-s: 14px` · `--r-m: 18px` · `--r-l: 24px` · `--r-xl: 30px` · `--r-pill: 999px`.

Espaçamento e densidade, `src/app/globals.css:92-95`: `--dens: 1` (multiplicador), `--pad: calc(18px * var(--dens))`, `--gap: calc(16px * var(--dens))`, `--row: calc(58px * var(--dens))` (altura de linha padrão).

Easings compartilhados: `--ease: cubic-bezier(.22,.9,.2,1)` (padrão) e `--ease-spring: cubic-bezier(.2,1.3,.3,1)` (entradas com leve overshoot — sheets, modais).

Raios por componente, conforme usados em `src/styles/design-system.css`: cards/`.flat` `--r-l` (24px) · `.inset` `--r-m` (18px) · `.btn` 16px / `.btn-sm` 12px · `.ibtn` 12px / `.ibtn-plain` 11px · `.pill`/`.pill-*` `--r-pill` · avatares (`.av`) 11px, `.av-lg` 17px, `.av-sm` 9px, `.av-xs` 7px · `.input`/`.field-input` 15px · tiles (`.tile`) 12px, `.tile-sm` 10px, `.tile-lg` 15px · `.sheet` 30px no topo · `.modal` 26px · `.tab-ico` 13px (`.tabbar` em si não define `border-radius`).

Alvos de toque: o pacote de design antigo trazia a regra "alvos de toque >= 44px". Os tamanhos de interação do novo sistema — `.btn-sm` (38px de altura), `.ibtn` (36px) e `.ibtn-plain` (34px) — ficam abaixo desse piso; isso é uma característica deliberada e confirmada do design aprovado (lido diretamente do pacote), não um esquecimento desta frente, e não deve ser "corrigido" inflando esses componentes sem reabrir a decisão de design já aprovada. Todos continuam acima do mínimo AA do WCAG 2.5.8 (24px) — só não atingem o nível AAA (44px) que a regra antiga visava.

## Ícones
Regra única, inalterada nesta frente: todo ícone é lucide-react (ou SVG próprio no mesmo grid 24px, cantos/terminais redondos), traço único via `--icon-stroke: 1.75` aplicado por CSS a todo `svg.lucide` (`src/app/globals.css:160,182-184`) — **isso vale em qualquer lugar do app**, inclusive dentro do novo componente `Tile`. Não houve troca global para um "sistema de ícones com massa": o traço continua sempre 1.75, sempre traço-só na própria forma do ícone.

O que o `Tile` (`src/components/ui/tile.tsx`) de fato introduz é um **contêiner** atrás do ícone — a única peça "com massa" (preenchimento pastel + brilho diagonal via `::after`) que esta frente shippou: 7 tons (`t-lilac/-rose/-peach/-butter/-mint/-sky/-magenta`), cada um com fundo `--fog-*` (ou `#FBE3F1` para magenta) e cor de texto/ícone em tinta escura correspondente (ex.: `#4A3670` sobre `--fog-lilac`, `#8A4A18` sobre `--fog-peach`). O ícone colocado dentro de um `Tile` continua sendo um `svg.lucide` normal, com o mesmo traço 1.75 de qualquer ícone solto na tela — a diferença visual é só o cartão pastel por trás, não o traço do ícone.

## Fundação do rebrand — o que já existe
Esta frente (Frente 0, "fundação do novo design system") entregou tokens, fontes e um conjunto de componentes novos, mas **não** religou nenhuma tela real a eles. Para quem for abrir a próxima frente:
- `TabBar` (`src/components/layout/tab-bar.tsx`) e a nova marca `Logo` (`src/components/brand/logo.tsx`, a "névoa" com três círculos translúcidos) existem como componentes. `Logo` **já está em uso** nas telas reais (`sidebar.tsx`, `(auth)/layout.tsx`, `(public)/layout.tsx`, `onboarding/layout.tsx`). `Logo` também é importado por `app-header.tsx` (`src/components/layout/app-header.tsx`), mas esse componente não é importado por nenhuma tela real — é código não religado/morto (débito anterior a esta frente, fora do escopo daqui), não um consumidor ao vivo equivalente aos demais. `TabBar`, porém, **não está ligada à navegação ao vivo** — a barra inferior real continua sendo `BottomNav` (`src/components/layout/bottom-nav.tsx`), que não referencia `TabBar`. `/manutencao` continua com sua própria aba dentro da navegação atual; isso é deliberado, não um esquecimento — a relocação fica para uma futura frente de Casa.
- `Sheet`, `Card`, `Pill`, `Tile`, `Av` (avatar) e `TabLoader` existem (`src/components/ui/{sheet,card,pill,tile,avatar,tab-loader}.tsx`) e são demonstrados em `/estilo`, mas nenhum é importado por nenhuma tela real ainda — hoje o único consumidor de cada um é a própria página de estilo.
- `Toast` e `Modal` (as classes `.toast`/`.modal` do pacote de design) **não foram reconstruídos como componentes React**: o `sonner` `Toaster` (`src/components/ui/sonner.tsx`) e o `AlertDialog` (`src/components/ui/alert-dialog.tsx`) existentes já se re-temeiam automaticamente a partir do remapeamento de tokens (Cores, acima) — não houve necessidade de portar `.toast`/`.modal` como componentes próprios nesta frente.
- Ações de "adicionar" usam `--magenta` (ver Cores) em vez de um 6º acento dedicado — não existe uma cor "verde de adicionar" nova; o antigo `--add` verde foi remapeado para magenta.

## Navegação (barra flutuante)
Pill fixa, 20px das laterais, 18px do fundo, altura 64. 5 destinos: Início, Rotina, Compras, Manutenção, Casa. Ativo = pill escura com ícone + rótulo; inativos = círculos 48 só com ícone (aria-label). Bolinhas de aviso: Compras (âmbar, "2 novos") e Manutenção (terracota, "1 vencida"). Conteúdo com padding-bottom ~140 para não ficar sob a barra.

## Telas

### 1. Início (Main / Rolagem / Escuro)
Ordem vertical:
1. **Cabeçalho**: wordmark "Morano" à esquerda; sino (ponto terracota quando há notificação), ajustes (sliders), avatar do usuário (perfil).
2. **Card principal (hero, gradiente café + brilho âmbar)**: pill "Olá, {nome}" + botão seta (abre Rotina); headline "Faltam {n} coisas leves para hoje"; sub "{feitas} já feitas · {n} itens na lista"; anel de progresso 68px com "{feitas}/{total}" (traço âmbar #F2C48D, 7px); tira Seg–Dom: dias concluídos com check âmbar, hoje em destaque claro, futuros neutros.
3. **Para fazer hoje**: título, link "Ver rotina", botão "+" (nova tarefa). Card com as tarefas pendentes do dia (ver Linha de tarefa) e rodapé "{n} concluídas hoje" (expande).
4. **Grid 2 colunas**: Manutenção (fundo warn, "{n} vencida(s)", item mais atrasado + dias de atraso, rodapé "Última feita: ...") e Compras ("{n} itens", "{quem} adicionou {itens}", rodapé "{k} novos · há {t}"). Ambos levam à tela respectiva.
5. **Moradores (compacto)**: título + resumo de carga ("Ana: 3 tarefas · Lucas: 1 tarefa"), chip "{n} na casa"; avatares 44px sobrepostos (-12px, anel na cor do card), botão circular tracejado "+" (adicionar morador), botão escuro "Ver casa".

### 2. Rotina — Tarefas (Tarefas.dc.html)
Cabeçalho "Rotina" + botão filtro + botão "+" escuro. Alternador segmentado **Tarefas | Calendário**. Tira de 7 dias navegável (dia ativo escuro; dias concluídos com ponto âmbar; dias com evento mostram ponto da cor do tipo). Faixa "Próximo: {evento}" (fundo warn, leva ao Calendário). Filtros: Todas / Minhas / por morador (avatar + nome) + contador "x de y" + barra de progresso fina (âmbar). Listas: "Para fazer · n" e "Concluídas · n" (concluída = check preenchido, título riscado em mute).

### 3. Rotina — Calendário (Calendario.dc.html)
Mesmo cabeçalho/alternador. Card de mês (Seg–Dom, 6 linhas, setas de mês). Hoje = círculo escuro. Pontos sob o dia por tipo de evento (passados com opacidade .45; dias de outro mês com .55). Legenda: Aniversário, Festa, Compromisso. "Próximos compromissos" (linha: bloco de data DOM/22, título, hora · local, ícone do tipo em círculo tintado). Botão primário "Marcar compromisso" (abre a tela 4).

### 4. Novo compromisso (Novo-compromisso.dc.html)
Tela cheia, sem nav, botão fechar. Campos: Tipo (4 tiles: Aniversário, Festa, Compromisso, Outro; selecionado = fundo tintado + borda na cor do tipo), Nome, Data, Hora, Local (opcional), Quem participa (avatares com check + "Convidado"), switches "Repetir todo ano" (padrão ligado para Aniversário) e "Lembrete" (ex.: 1 dia antes, 9h). CTA fixo "Salvar compromisso".

## Componentes reutilizáveis
- **Linha de tarefa**: tile de ícone 36 (categoria: lixo, louça, plantas, sala, quarto, roupa...), título, meta com ícone de relógio ("até 19h · Área de serviço"), avatar 24 do responsável, botão circular 26 para concluir (borda 1.5 mute; concluído = preenchido ink com check).
- **Segmented**: container card2 raio 12, padding 3, altura 42; opção ativa = card com sombra.
- **Chip de filtro**: altura 32, raio 10; ativo = navActive/navActiveInk.
- **Botão primário**: fundo ink, texto card, raio 12, altura 44–48.
- **Switch**: 44×26, trilho navActive, bolinha navActiveInk, role="switch" + aria-checked.

## Dados e comportamento
- Tarefa: título, categoria (define ícone), local, prazo, responsável, status, data. Marcar conclui e move para "Concluídas"; o anel/progresso = concluídas/total do dia.
- Eventos NÃO contam no progresso de tarefas (decisão: evento não é carga de trabalho).
- Compromisso: tipo, nome, data, hora, local?, participantes[], repeteAnualmente, lembrete. Aniversário repete todo ano por padrão.
- Faixa "Próximo compromisso" = evento futuro mais próximo.
- Bug a corrigir no app atual: o card de topo mostrava "2 itens na lista" enquanto Compras mostrava "5 itens pendentes". Usar uma única fonte de verdade (número de itens pendentes da lista).
- Dados de exemplo nas telas (Dentista da Ana, Almoço em família, tarefas) são ilustrativos: usar dados reais.
- Acessibilidade: botões reais (`<button>`, `<a>`), aria-label em ícones isolados, labels nos campos.

## Prompt sugerido para o Claude Code
"Leia DESIGN.md e abra os arquivos em reference/ (são HTML estáticos; use-os como referência de marcação e estilo, não os copie cegamente). Implemente o novo design da tela Início primeiro, usando tokens de tema (claro/escuro) e a fonte DM Sans. Mantenha toda a lógica e funcionalidades existentes. Depois crie a tela Rotina com as visões Tarefas e Calendário e o formulário Novo compromisso. Mostre o que mudou a cada etapa."

## Ações de adicionar/criar
Todo botão que acrescenta algo (Adicionar, Criar, Nova lista, FAB "+") usa o token `--add` (#3B6B2A) com texto `--add-foreground` (#FFF) — contraste 6.3:1 (AA). Hover `--add-hover` (#305A22). Para link de texto verde, `--add-ink` (#2F5A21, 7.6:1 sobre card). No código: `<Button variant="add">`, `IconButton add`, ou classes `bg-add text-add-foreground hover:bg-add-hover`. Botões de "Salvar" em edição continuam escuros.

## Seção de detalhes expansível (formulários)
Campos opcionais ficam numa seção própria (card `bg-secondary/50`, borda): cabeçalho com ícone, título 14/600, resumo 12 mute do que já foi escolhido, e ação "Expandir/Minimizar" com chevron. Abre sozinha quando a pessoa começa a digitar o campo principal; se ela minimizar, não reabre até o próximo item. Escolhas únicas viram chips (`role="radio"`), selecionado = escuro sobre claro.

## Card "Olá" do Início (tom por período do dia)
O card escuro do topo muda de gradiente conforme a hora no fuso da casa (`getHeroPeriod` em `src/lib/day-period`): manhã 5h–12h `--hero-morning-*` (#6E4529→#4E321F, mais claro), tarde 12h–18h `--hero-afternoon-*` (#4B3527→#2B1E16, base), noite 18h–5h `--hero-night-*` (#2C2120→#140E0C, mais profundo). Texto creme #FBEFE3 ≥ 7.3:1 e creme 85% ≥ 5.8:1 em todos os tons. O ícone do chip "Olá" acompanha: sol / sol médio / lua. Conteúdo: "Olá, nome" + status da casa (Organizada / Pede atenção), "Resumo da casa" com 3 números (Tarefas, Compras, Cuidados — cada um é link) e barra de progresso do dia. A tira semanal e a frase "Faltam N coisas leves" saíram.

## Tela Casa (hub da residência)
Estrutura: título "Casa" + engrenagem (configurações) · nome da casa e "N moradores · tipo" (sem foto) · **Quem faz parte** (avatar com inicial, nome, papel, selo Ativo/Ausente; "+ Convidar morador" em verde só para proprietário/admin) · **Organização da casa**, grade 2×2 de atalhos: Moradores (contas e permissões), Animais (cuidados e necessidades), Produtos (itens recorrentes), Histórico (atividades da casa) · **Sobre a casa**: tipo/posse/composição, Editar dados, Cômodos e Tarefas da rotina. Subtelas (`/casa/animais`, `/casa/produtos`, `/casa/historico`) usam PageHeader com "Voltar", cartões `--card` com sombra, estados vazios com ícone e frase de cuidado.

## Conta × Casa (um lugar para cada coisa)
- **Minha conta** (`/perfil`) = tudo que é da PESSOA: nome, e-mail, modo ausência, senha, sair. Único ponto de entrada: o botão de avatar (inicial) no cabeçalho do Início e da Casa (`AccountButton`), e "Minha conta" no menu lateral do desktop. Não existe engrenagem; `/configuracoes` só redireciona para `/perfil`.
- **Casa** (aba) = tudo que é da CASA: dados da residência, moradores e permissões, cômodos, animais, produtos, histórico. Nada pessoal mora lá e nada da casa mora em "Minha conta" (sem links cruzados duplicados).
- Regra para novas telas: se vale só para mim → Minha conta; se vale para todos os moradores → Casa.

## Compras: lista compartilhada
Cabeçalho: eyebrow "COMPRAS · missão" + "Lista da casa" + compartilhar; "Atualizada há N min" + iniciais dos moradores. Link público `/lista/<token>`: só visualização, sem login, atualiza a cada 20 s, pode ser desativado (apaga o token). Itens nunca duplicam: adicionar um produto já pendente soma a quantidade (mesma unidade) ou avisa (unidade diferente), via função atômica `add_shopping_item`. "Recuperar do histórico" reaproveita itens de compras finalizadas.

## Folha da tarefa, estados e avisos
- **Folha da tarefa (`TaskSheet`)**: tocar no título de uma tarefa (Início e Rotina) abre a folha — o menu ⋯ da linha saiu. Na linha ficam só a bolinha de concluir, título/meta, o contador de subtarefas (também abre a folha) e a nota em itálico. Na folha: subtarefas, **Pular** (qualquer morador), **Descontinuar**/**Excluir** e **Editar tarefa** (só com `can_manage_tasks`), Eu pego/Liberar, Adiar, Como fazer, nota e "Abrir tarefa completa". No celular é folha inferior; no desktop fica centralizada (máx. 480px). Descontinuar/Excluir confirmam dentro da própria folha.
- **Avisos (`toastUndo`)**: ações reversíveis mostram aviso com "desfazer" (4,6 s) acima da barra de navegação — Pular ("não vira atraso") e Descontinuar ("o histórico fica guardado"). Excluir não tem desfazer: aviso simples.
- **Estados**: vazio, 404 e erro usam `EmptyState` com o mascote (ver `StateArt`); a casa sem nenhuma tarefa mostra o vazio de tela cheia com "Criar tarefa".

## Boas-vindas, entrada e onboarding (sistema novo)
- Splash (`/`), telas de `(auth)` e os 4 passos de `/onboarding/*` já usam o design system novo. Classes em `src/styles/design-system.css`: `ob-*` (página/coluna `.ob-page` de até 480px, `.ob-stepper` de 4 barras — feita `--ink`, atual `--orange`, futura neutra —, cartões `.ob-choice`, chips `.ob-chip` com `aria-pressed`, lista `.ob-room-*`, revisão `.ob-task-*`, rodapé `.ob-foot`), `splash-*` (névoa `public/ilustracoes/nevoa.webp` com o CTA sobreposto em -42px, como no mockup) e `auth-*` (`.auth-page`, `.auth-col`, `.auth-msg`, `.auth-link`), além de `.field-label` / `.field-error` nos formulários.
- Rótulo de campo: 11.5px/650 em `--ink-2`; erro de campo em `--destructive`. O mockup usa `--ink-3` e `--orange`, mas em texto pequeno os dois ficam abaixo de 4.5:1 (~2.8:1 e ~3.1:1).
- Lição: `design-system.css` entra no `globals.css` como `layer(components)`, e as utilidades do Tailwind (camada `utilities`) vencem qualquer regra dali. Quando um componente compartilhado de `src/components/ui` traz utilidades próprias (ex.: `Label` com `text-sm font-medium`), a classe do sistema sozinha não basta — repita o valor como utilidade no ponto de uso (`text-[11.5px] leading-[1.2] font-[650]`) ou use um elemento nativo. Conferir no navegador (estilo computado), não só a classe no teste.

## Eventos / compromissos (sistema novo, Etapa 2b)
- `EventChip`, `EventForm` e `EventItemsField` usam o design system novo. Classes `ev-*` no fim de `src/styles/design-system.css` (bloco `/* Eventos (Etapa 2b) */`): chip `.ev-chip` (+ `.ev-chip-compact`, `-tag`, `-kind`, `-title`, `-time`), formulário `.ev-form` (pílulas de tipo `.ev-type` com `aria-pressed`, 2 colunas até 480px e 4 acima; pares data/hora `.ev-pair`, empilhados até 360px; rodapé `.ev-foot`) e itens `.ev-items` / `.ev-linked-*` / `.ev-item` / `.ev-add*` / `.ev-rm` (alvos de 44px). Campos nativos com `.field` / `.field-label` / `.field-input` / `.field-error`; erro por campo com `id="<campo>-erro"`, `aria-invalid` e `aria-describedby`.
- Tom por tipo (`.ev-tone-*`, fundos `--fog-*`, texto igual ao das `.pill-*`): aniversário = rose; jantar/festa e visita = butter; viagem e consulta = sky; manutenção = peach; feriado e outros = wash (texto `--ink-2`). Sem `style` inline de cor e sem opacidade no texto.
- `.ev-form .tiny` sobrescreve só dentro do formulário a cor de `.tiny` para `--ink-2`: o "(opcional)" em `--ink-3` ficava abaixo de 4.5:1. O `.tiny` global não muda.
- Mesmo aviso da seção anterior: estas regras estão em `layer(components)` e perdem para qualquer utilitário Tailwind no mesmo elemento. Por isso os componentes de eventos não misturam utilitários com `ev-*`/`field-*`; se precisar de um ajuste, faça na classe do sistema.
- Ajustes vistos no navegador: entre 361 e 400px o par fica lado a lado e o `.field-input` do par usa padding de 10px (com 15px o "dd/mm/aaaa" nativo era cortado); `.ev-item` tem raio de 22px em vez de `--r-pill`, para nome longo em várias linhas não ser cortado nos cantos. O contêiner das folhas "Novo/Editar compromisso" em `task-list.tsx` continua `border-border bg-card` (combina com os cartões ao redor).
