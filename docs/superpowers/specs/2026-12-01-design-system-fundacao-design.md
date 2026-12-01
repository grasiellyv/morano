# Fundação do Novo Design System (Frente 0 do Rebrand)

## Intent and Why

O usuário produziu um protótipo de alta fidelidade numa ferramenta de design
com IA (Genspark) com uma identidade visual nova e decidiu fazer um rebrand
completo do MORANO — não um ajuste, substituição total de fontes, cores,
ícones e componentes base. Esta é a Frente 0 de um roadmap maior (rebrand
completo + ~5 funcionalidades novas identificadas no mesmo pacote de
design); todas as frentes seguintes dependem desta fundação existir primeiro.

## Goals

- Substituir os tokens de cor, tipografia, espaçamento e raio documentados em
  `design/DESIGN.md` pelos novos, extraídos de
  `design.versao final/src/styles/tokens.css` e `ds.jsx`.
- Trocar as 4 fontes (DM Sans → Figtree/Bricolage Grotesque/Instrument
  Serif/DM Mono), carregadas localmente (TTF/WOFF2 já presentes no pacote de
  design), não via Google Fonts.
- Reconstruir os componentes base genéricos e reutilizáveis em toda tela:
  Button, Input, Card, Pill, Tile, Av (avatar), Sheet/Modal/Toast, TabLoader.
- Reconstruir o shell global: `Wordmark` (marca = 3 círculos em tons de névoa
  com `mix-blend-mode: multiply`, não mais o ícone de casa atual) e a
  `TabBar`/nav principal.
- Migrar os ícones de traço-só (Lucide, stroke 1.75, sem preenchimento) para
  "com massa" (preenchimento pastel 16% + contorno tinta 1.7–1.95px) — ver
  Anti-goals sobre o que isso reverte.

## Non-goals (ficam para frentes seguintes)

- Nenhuma tela de produto específica é redesenhada aqui (Início, Rotina,
  Casa, Eventos, Compras, Onboarding, Estados, task-sheet) — cada uma é sua
  própria frente, usando esta fundação.
- Componentes específicos de uma área não entram aqui: `TaskRow`/`BandBlock`
  (Rotina), `AiEntry` (Assistente de IA), `FogArt` (banner, usado onde a
  tela que o usa definir), `Meter`/`Ring` (progresso — entram quando a tela
  que os usa for redesenhada).
- A biblioteca de ilustração "gouache" (`obj-v2.jsx` — plantas, nuvens, lua,
  cesta, pata, ferramenta, brilho) não é portada aqui; cada frente de tela
  traz os objetos que precisa, quando precisa.
- Nenhuma das ~5 funcionalidades novas (Receitas, Assistente de IA, Lembretes
  autônomos, troca de múltiplas casas, repetição intradiária) é construída
  aqui — são frentes de produto separadas, não design system.
- Início e Rotina não são decididos aqui — o pacote de design tem 10
  alternativas de Início e 3 de Rotina como painel de comparação, não uma
  versão final; o usuário escolhe uma direção numa frente própria antes de
  qualquer uma das duas ser especificada.

## Anti-goals / Mudanças que revertem decisões recentes — confirmado com o usuário

- **Ícones "com massa" substituem o padrão traço-só estabelecido há poucos
  dias** (memória do projeto: "ícones só lucide, traço 1.75, sem emoji",
  2026-11-23). O usuário escolheu rebrand completo cientes dessa reversão —
  registrado aqui, não é um erro.
- **Estilo de ilustração muda de "mãos cor de marca, flat com grão" para
  "gouache" com textura de papel** — mesma situação: reversão deliberada,
  não um descuido. (A biblioteca de ilustração em si não entra nesta frente
  — ver Non-goals — mas a MUDANÇA de direção estética é registrada aqui
  porque afeta qualquer decisão de estilo que as frentes seguintes tomem.)
- **A aba "Manutenção" sai da navegação principal — mas só quando a frente
  de Casa relocar a funcionalidade, não nesta frente.** A `TabBar` do novo
  design tem 5 abas (Início/Rotina/Compras/Casa/Perfil) — a nav atual tem
  (Início/Rotina/Compras/Manutenção/Casa) com Perfil fora da barra
  principal. O inventário das telas mostra "histórico de manutenção" dentro
  da tela de Casa redesenhada — leitura adotada: Manutenção deixa de ser
  aba de primeiro nível e migra para dentro de Casa.

  **Decisão de sequenciamento (revisão de builder):** esta frente constrói
  o componente `TabBar` novo, mas **não troca `PRIMARY_NAV`/o shell de
  navegação ativo do app ainda**. Trocar a nav agora, antes da frente de
  Casa existir, deixaria `/manutencao` (funcionalidade real, em produção)
  sem nenhum caminho de acesso — um buraco de navegação, não só uma
  mudança visual. A troca da nav ativa (de 5-abas-com-Manutenção para
  5-abas-com-Perfil) acontece junto com a frente de Casa, no mesmo commit
  que move o histórico de manutenção para dentro dela — nunca antes.

## Constraints

- Next.js App Router, Tailwind (como hoje) — a migração de tokens deve
  continuar usando CSS custom properties + Tailwind, não introduzir um
  sistema de estilo novo (styled-components, CSS modules, etc).
- Fontes locais: os arquivos `.ttf`/`.woff2` já existem em
  `design.versao final/fonts/` — copiar para `public/fonts/` (ou onde as
  fontes atuais já vivem) e declarar via `@font-face`/`next/font/local`,
  nunca via `<link>` para Google Fonts.
- `design/DESIGN.md` é o documento vivo do design system deste projeto —
  esta frente o reescreve para refletir os novos tokens (não cria um
  segundo documento paralelo).
- Nenhum teste Vitest bate em Supabase real (não aplicável a esta frente —
  é puramente frontend/CSS, sem schema novo).
- Qualquer componente substituído mantém a mesma interface pública (props)
  sempre que razoável, para minimizar o diff nas ~15+ telas que já os usam
  — trocar a implementação visual, não o contrato, onde os dois objetivos
  não colidem.

## Approaches

**A — Big bang: trocar tokens globais de uma vez, todas as telas herdam
automaticamente** (escolhida para tokens/cores/fontes/espaçamento). Como
essas são custom properties CSS globais, toda tela que já usa `var(--bg)`,
`var(--card)`, `var(--ink)` etc. muda de cor/fonte automaticamente no
instante em que os valores das variáveis mudam — sem precisar tocar em cada
arquivo de tela. É o motivo de fazer esta frente primeiro: o "big bang" dos
tokens é de baixo risco (CSS puro) e destrava consistência visual imediata
em todo o app, mesmo antes de qualquer tela ser individualmente
redesenhada no NOVO layout.

**B — Big bang nos componentes também** (descartada): reescrever
Button/Input/Card etc. de uma vez quebraria qualquer tela que dependa de
props/comportamento específico não documentado nas ~15+ telas existentes,
sem o benefício automático que os tokens CSS têm. Risco alto, ganho não
proporcional nesta frente.

**C — Componentes base novos, coexistindo com os antigos, adotados tela por
tela** (escolhida para componentes): criar as novas versões de
Button/Input/Card/Pill/Tile/Av/Sheet/Modal/Toast/TabLoader como componentes
NOVOS (ex.: `src/components/ui/button.tsx` continua existindo; se precisar,
cria variante ou substitui com cuidado, tela por tela, nas frentes
seguintes). Esta frente entrega os componentes novos e aplica os genéricos
mais seguros (os que têm uso idêntico em toda tela, como Toast/Sheet/Modal,
que já são praticamente wrappers de biblioteca) — Button/Input/Card ficam
com a nova aparência via os tokens (cor/fonte/raio) sem precisar reescrever
a lógica interna, já que são majoritariamente estilo, não comportamento.

## Design Tokens (valores exatos, extraídos do pacote)

### Cores

```css
/* Névoa (fundos pastéis, nunca decoração — ver regra de 1 acento por dobra) */
--fog-lilac: #E6DFF6;
--fog-rose:  #F8DFDB;
--fog-peach: #FCE6CE;
--fog-butter:#FAF0C6;
--fog-mint:  #DAEEDD;
--fog-sky:   #DDE6F5;

/* Base */
--paper:   #FBF9F6;
--paper-2: #F4F1EC;
--surface: #FFFFFF;
--wash:    #F6F3EE;

/* Tinta (texto) */
--ink:   #17131C;
--ink-2: #5C5566;
--ink-3: #9A93A4;
--line:      rgba(23,19,28,.09);
--line-soft: rgba(23,19,28,.055);

/* Acentos semânticos — um só por dobra/tela, nunca vários competindo */
--magenta: #D62B8F; /* marca / ação primária — inclui ações de "adicionar" (ver decisão abaixo) */
--orange:  #F0601F; /* etapa / urgência */
--lilac:   #8B6FD4; /* assistente de IA */
--mint:    #3F8A5B; /* concluído */
--gold:    #B98A19; /* favoritos */
```

**Decisão (confirmada com o usuário):** o verde `--add` atual (botões de
adicionar item/tarefa/ocorrência) não tem equivalente nos 5 acentos novos —
`--mint` já é "concluído". Ações de adicionar passam a usar `--magenta`
(ação primária da tela) em vez de ganhar uma 6ª cor — mantém a regra de "um
acento por papel fixo" do sistema novo. O `Button` reconstruído nesta
frente usa `--magenta` onde o componente atual usa `variant="add"`.

### Tipografia

4 famílias locais (sem Google Fonts):
- **Figtree** (400/500/600/650/700/750/800) → `--font-ui`, corpo e UI em geral.
- **Bricolage Grotesque** (400–800) → `--font-display`, títulos e a wordmark
  ("morano", peso 600, `letter-spacing: -.055em`).
- **Instrument Serif** (400) → `--font-serif` — uso exato a confirmar na
  frente que primeiro precisar dela (não apareceu um uso claro nos arquivos
  de orientação lidos; builder confirma ao encontrar o primeiro caso real).
- **DM Mono** (400) → `--font-mono`, só em números/códigos (ex.: valores
  monetários, códigos de convite).

Escala:
| Papel | Tamanho/peso |
|---|---|
| display | 34px / 600 |
| h1 | 30px / 600 |
| h2 | 23px / 600 |
| título de linha (t) | 14.5px / 600 |
| body | 14px / 1.52 (line-height) |
| tiny | 11px / 500 |
| eyebrow | 10px / 700, uppercase |

### Espaçamento e raio

```css
--r-xs: 10px;
--r-s:  14px;
--r-m:  18px;
--r-l:  24px;
--r-xl: 30px;
--r-pill: 999px;

--dens: 1; /* multiplicador de densidade */
--pad: calc(18px * var(--dens));
--gap: calc(16px * var(--dens));
--row: calc(58px * var(--dens));

--ease: cubic-bezier(.22,.9,.2,1);
--ease-spring: cubic-bezier(.2,1.3,.3,1);
```
Margem de tela: 20px. Espaçamento entre blocos empilhados: 14px.

### Ícones

Preenchimento pastel 16% (cor do fundo tonal do contexto, ex. `--fog-*` a
16% de opacidade) + contorno `--ink`, stroke 1.7–1.95px. Nunca ícone de
traço solto sem preenchimento (reversão deliberada — ver Anti-goals).

## Componentes a entregar nesta frente

| Componente | O que é | Observação |
|---|---|---|
| `Wordmark`/`FogMark` | Marca = 3 círculos em tons de névoa, `mix-blend-mode: multiply` | Substitui o ícone de casa atual |
| `TabBar` | Nav principal, 5 abas: Início/Rotina/Compras/Casa/Perfil | Remove Manutenção da nav (ver Anti-goals) |
| `Button` | **Correção (revisão de builder):** não existe como componente React em `ui.jsx` — `ui.jsx` só define `Wordmark, TabBar, TabLoader, Av, Pill, Tile, TaskRow, BandBlock, Sheet, Modal, Toast, AiEntry, FogArt, Meter, Ring`. Button/Input/Card são classes CSS puras em `app.css` (`.btn`, `.btn-dark/.btn-pink/.btn-ghost/.btn-line/.btn-sm/.btn-block`) aplicadas a `<button>` cru em `ds.jsx`/telas. Esta frente **recria** o componente React a partir dessas classes — não "adapta" um componente que não existe no pacote. | Reescreve estilo, mantém props do `Button` atual (`src/components/ui/button.tsx`) onde possível (Approach C) |
| `Input` | Mesma correção — classe `.input` em `app.css`, sem componente React de origem. | Recria a partir da classe CSS |
| `Card` | Mesma correção — classe `.card` em `app.css`, sem componente React de origem. | Recria a partir da classe CSS |
| `Pill` | Tom, dot, line, ícone | Já usado como badge em várias telas atuais |
| `Tile` | Ícone sobre fundo tonal, tamanhos sm/md/lg | Substitui o padrão atual de ícone+fundo em cards |
| `Av` | Avatar — 6 tons + estado vazio tracejado | Compara com `AVATAR_PALETTE` atual antes de decidir se é 1:1 ou precisa ajuste |
| `Sheet`/`Modal`/`Toast` | Wrappers de interação | Provavelmente já usa Radix por baixo, como hoje — comparar antes de reescrever do zero |
| `TabLoader` | Skeleton shimmer | Substitui qualquer spinner que exista hoje — "nunca spinner" é regra do novo design |

## Builder's Calls (What's Left to the Builder)

- Mapear cada prop do `Button`/`Input`/`Card` atuais (`src/components/ui/`)
  contra as classes `.btn*`/`.input`/`.card` de
  `design.versao final/app.css` (não `ui.jsx` — ver correção na tabela de
  componentes), decidindo caso a caso se a migração é "só trocar estilo" ou
  exige mudar a interface.
- Confirmar o primeiro uso real de Instrument Serif antes de declarar a
  fonte como "não usada" ou cortar o carregamento dela.
- Decidir a estratégia exata de carregamento de fonte local (`next/font/local`
  vs `@font-face` manual) — ambas funcionam neste projeto, critério é o
  builder.
- Avaliar se `Av`/`AVATAR_PALETTE` precisam de migração de dado (paletas
  diferentes) ou é só troca de constantes.
