# Etapa 2a — Redesign do Onboarding (design)

Data: 2026-12-09. Segunda etapa do bloco de consistência do rebrand MORANO,
primeiro dos dois ciclos da Etapa 2 (2a Onboarding → 2b Eventos). A Etapa 1
(task-sheet + Estados) já está na `main`.

## Intenção

A primeira impressão do app (boas-vindas, cadastro/entrada, os 4 passos de
configuração da casa) ainda está no visual antigo (gradiente bege, cartão de
vidro, formulários shadcn). Refazer essas telas no design system novo
("névoa"), seguindo o mockup `screens-onboarding.jsx`, **sem mudar dados nem
comportamento**.

## Metas

- `/` (boas-vindas) vira o *splash* do mockup: marca FogMark, título display
  com ponto magenta, texto de apoio, faixa de imagem de névoa e CTA "Começar".
- Telas de `(auth)` (entrar, cadastro, recuperar/redefinir senha, confirme)
  no visual novo, mesmos campos e mensagens.
- Onboarding (`/onboarding/*`): layout com *stepper* de 4 barras, e os 4 passos
  (residência, cômodos, rotina, revisão) reconstruídos com `.field`/`.input`,
  `.card`, `.btn-dark`, `.flat` etc.
- Usar as classes de `src/styles/design-system.css` e os componentes `Button`,
  `Input`, `Card`, `Pill`, `Tile` já existentes; só criar CSS novo se faltar.

## Não-metas / anti-metas

- **Sem migrations, sem mudança em schemas Zod, server actions
  (`saveResidencia`, `saveComodos`, `saveRotina`, `approveRoutine`) ou queries.**
- **Anti-meta: quebrar os e2e.** ~15 specs passam pelo onboarding via nomes
  acessíveis (ver "Contrato de acessibilidade").
- Fora: ritmo pessoal "leve/equilibrada" por morador, "criar casa × entrar com
  código" (convite continua em `/convite/[token]`), slides de Intro como rota
  própria, modo escuro, troca de múltiplas casas, cartão "Usar rotina sugerida"
  da Rotina vazia (roadmap da Etapa 1: entra junto do Onboarding *se* couber
  como tarefa pequena — decisão do plano, não obrigatório).

## Restrições

- Next.js 16.4.6: ler `node_modules/next/dist/docs/` antes de código específico
  de Next (AGENTS.md).
- CSS novo sempre em `design-system.css` dentro de `@layer components` (já
  importado com `layer(components)`); sem estilos inline novos de cor.
- Imagens como WebP em `public/ilustracoes/` (`next/image`), convertidas de
  `design.versao final/fog-onboarding.png` (pasta local, nunca commitada).
- Alvos de toque ≥ 44px nos botões principais do fluxo (regra de a11y do
  projeto; `.btn` do design system usa 46–52px nos tamanhos padrão).

## Contrato de acessibilidade (e2e)

Estes nomes/rótulos não podem mudar (usados em `tests/e2e/*` e
`helpers/cron-onboarding.ts`):

- Entrar: labels "E-mail", "Senha"; botão "Entrar". Cadastro: "Nome", "E-mail",
  "Senha", checkbox `/Li e aceito/`, botão "Criar conta". Recuperar: botão
  "Enviar link" e a mensagem "Se houver uma conta com esse e-mail, enviamos um
  link."; redefinir: "Nova senha" (exato), "Repita a nova senha", botão
  "Salvar nova senha". Botão "Sair" fora do escopo.
- Residência: labels "Nome da residência", "Tipo de imóvel", "Situação do
  imóvel", "Composição do lar", "Número de moradores" (inputs/selects nativos
  continuam), botão "Continuar".
- Cômodos: botões-chip com o nome do cômodo (ex. `Sala`, `exact`) e
  `aria-pressed`; botão "Continuar".
- Rotina: botões "Leve", "Equilibrada", "Detalhada" (nome acessível começa pelo
  rótulo) e botão "Ver sugestões".
- Revisão: botão "Aprovar rotina".
- URLs inalteradas: `/onboarding/{residencia,comodos,rotina,revisao}`,
  guard de passo por `onboarding_step`.

## Abordagens consideradas

1. Só trocar a pele (sem splash novo). Seguro, mas deixa `/` e `(auth)` velhos.
2. **Pele + estrutura sem dado novo (escolhida)**: splash, auth, stepper,
   passos refeitos; nenhuma tabela/action nova.
3. Incluir "criar casa × entrar com código": mexe em convite/auth, maior risco.

Escolha do usuário em 2026-12-09: opção 2, em dois ciclos (Onboarding antes de
Eventos).

## Desenho por tela

**`/` Splash.** Usa a composição de `SplashScreen`: FogMark (já existe `Logo`),
`h1.display` "A casa não precisa depender da memória de uma pessoa só" + ponto
magenta, parágrafo de apoio, faixa de imagem de névoa (~230px, `object-fit:
cover`) e o CTA "Começar" (link para `/cadastro`) sobreposto à base da imagem.
Mantém o link "Já tem uma conta? Entrar". Metadata/título da página mantidos.
Remove `BenefitsCarousel`, `HeroIllustration` e `welcome.css` se nada mais os
usar (verificar com grep).

**`(auth)`.** `AuthLayout`: fundo `--paper`, Logo no topo, sem cartão de vidro;
formulário direto na página com `.field`/`.input` e `.btn-dark.btn-block`
(`SubmitButton`/`Field` em `form-parts.tsx` passam a usar os componentes novos;
API pública igual). `AuthHeading` vira `h1` estilo `.h1` + `.small`. Mensagens
de erro/sucesso (`FormMessage`) em tons do design system. Indicador de força de
senha do mockup é **opcional** (só se for trivial com a regra de senha atual;
senão fica de fora e registra-se no ledger).

**`/onboarding` layout + stepper.** Layout em coluna única (max 480px no
desktop, igual ao `.sheet`), Logo discreto, `Stepper` de 4 barras
(feito = `--ink`, atual = `--orange`, futuro = `rgba(23,19,28,.1)`),
componente novo `OnboardingStepper` com `role="progressbar"` +
`aria-valuenow/max` e rótulo "Passo N de 4" visível para leitores de tela
(`sr-only`). Cada form deixa de repetir o texto "Passo N de 4" em cabeçalho
próprio e usa o stepper + `h1.h1` + `.small`.

**Residência.** Mesmos 5 campos; `.field` + `.input`; `select` nativo com
estilo `.input`. Botão "Continuar" fixo/rodapé como no mockup (`.btn-dark`).

**Cômodos.** `RoomSelector` com chips no estilo `.pill`/`.card` mantendo
`aria-pressed`; mesma lógica, mesmos eventos.

**Rotina.** Três cartões (`Leve`, `Equilibrada`, `Detalhada`) no estilo dos
cartões do mockup (título, descrição, seleção com borda `--ink` 1.5px e check),
sem a faixa de 7 barrinhas do mockup (essa representa o ritmo pessoal). Botão
"Ver sugestões".

**Revisão.** `TaskReviewList` com lista em `.card` com linhas separadas
(`--line-soft`), checkbox/`ck`, contagem "N de M" em `Pill`; botão "Aprovar
rotina". Mesmo payload para `approveRoutine`.

## Testes

- Unitários (Vitest + Testing Library): `OnboardingStepper` (aria, estados por
  passo), `Field`/`SubmitButton` sem regressão, `RotinaForm` (seleção por botão
  e hidden input), `RoomSelector` (`aria-pressed`), `TaskReviewList` (seleção,
  contagem). Testes existentes dos componentes alterados continuam passando ou
  são atualizados só onde o markup mudou.
- e2e: nenhum seletor existente muda (contrato acima). Rodar `auth`,
  `onboarding` e um spec que use `cron-onboarding`/"Ver sugestões" para validar,
  se o ambiente permitir (precisa de Supabase local + `.env.local`).
- Verificação visual no navegador (mobile ~390px e desktop) de `/`, `/entrar`,
  `/cadastro`, e do fluxo completo, antes de dar por pronto.

## Decisões minhas (para conferir)

- Intro (2 slides) **não vira rota**; o splash cobre a mensagem. Custo se
  errado: criar `/intro` depois (tela estática).
- `BenefitsCarousel`/`HeroIllustration`/`welcome.css` saem se ficarem órfãos.
- Rotina do onboarding mantém os 3 níveis atuais (o mockup mostra 2 e é outro
  conceito).
- Indicador de força de senha: opcional.

## Fica para o construtor

Detalhes de CSS (espaçamentos exatos seguem `screens-onboarding.jsx`), nomes
internos de componentes, ordem das tasks, e se a conversão da imagem de névoa
precisa de duas variantes de tamanho.

## Roadmap

2b Eventos (próximo ciclo): cards com progresso da lista ligada, criação em 2
passos e página de detalhe do evento, só com dados existentes.
