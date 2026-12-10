# Etapa 2a — Redesign do Onboarding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refazer boas-vindas (`/`), telas de `(auth)` e os 4 passos de `/onboarding/*` no design system novo, sem mudar dados nem comportamento.

**Architecture:** Só camada de apresentação. Classes novas entram em `src/styles/design-system.css` (`@layer components`); um componente novo `OnboardingStepper`; os formulários existentes são reestilizados no lugar mantendo hooks, actions, nomes e rótulos. `Button`/`Input` já estão na aparência nova (Frente 0) e são reaproveitados.

**Tech Stack:** Next.js 16.4.6 (ler `node_modules/next/dist/docs/` antes de código específico de Next), React 19, react-hook-form + zod, Vitest + Testing Library, Playwright, `next/image` (WebP).

**Spec:** `docs/superpowers/specs/2026-12-09-onboarding-redesign-design.md`

## Global Constraints

- Sem migrations; **não alterar** schemas Zod, server actions (`saveResidencia`, `saveComodos`, `saveRotina`, `approveRoutine`, actions de auth) nem queries.
- Contrato de acessibilidade (e2e) intocável: labels "E-mail", "Senha", "Nome", "Nova senha" (exato), "Repita a nova senha", checkbox `/Li e aceito/`; botões "Entrar", "Criar conta", "Enviar link", "Salvar nova senha", "Continuar", "Ver sugestões", "Aprovar rotina", "Leve"/"Equilibrada"/"Detalhada"; labels "Nome da residência", "Tipo de imóvel", "Situação do imóvel", "Composição do lar", "Número de moradores" (inputs/selects nativos); chips de cômodo com nome do cômodo e `aria-pressed`; mensagem "Se houver uma conta com esse e-mail, enviamos um link."; URLs `/onboarding/{residencia,comodos,rotina,revisao}`.
- CSS novo apenas em `design-system.css` dentro de `@layer components`; cores via tokens (`--ink`, `--ink-3`, `--orange`, `--line`, `--wash`, `--paper`…), sem cores hardcoded novas.
- Imagem de névoa como WebP em `public/ilustracoes/` via `next/image`; a pasta `design.versao final/` nunca é commitada.
- Alvos de toque dos botões/chips principais ≥ 44px.
- Textos em pt-BR; commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Fonte do visual: `design.versao final/screens-onboarding.jsx` (SplashScreen, SignUpScreen, HouseSetupScreen, RoutineSetupScreen) — pasta local presente na raiz do repositório principal (se o worktree não a tiver, copiar de lá, sem commitar).

## Review Focus

1. Foco/teclado: stepper e botões não podem roubar foco nem quebrar a ordem de tabulação; cada chip/cartão de seleção continua operável por teclado (Enter/Espaço) com `aria-pressed`/estado anunciado.
2. Envio duplo e estado pendente: `SubmitButton` continua bloqueando durante `pending` e o rótulo pendente ("Entrando…", "Salvando…", "Calculando…") continua anunciado.
3. Erros de campo e de formulário continuam visíveis e ligados por `aria-describedby`/`role="alert"` após a reestilização (inclusive o erro dos termos no cadastro e "Selecione ao menos um cômodo").
4. Texto grande/zoom e telas pequenas (≈320px): título display e CTA do splash não podem cortar nem sobrepor o conteúdo; imagem não pode empurrar o CTA para fora da dobra.
5. Rotas protegidas e redirects de passo (`onboarding_step`) seguem iguais; nenhuma página nova faz fetch extra.

---

### Task 1: Fundação — stepper, classes e imagem de névoa

**Files:**
- Create: `src/features/onboarding/components/onboarding-stepper.tsx`, `src/features/onboarding/components/onboarding-stepper.test.tsx`, `public/ilustracoes/nevoa.webp`
- Modify: `src/styles/design-system.css`

**Interfaces:**
- Produces: `OnboardingStepper({ step }: { step: 1 | 2 | 3 | 4 })` — renderiza `<div role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={step} aria-label="Passo {step} de 4" className="ob-stepper">` com 4 `<i>` irmãos: índice < step-1 `data-s="done"`, índice = step-1 `data-s="now"`, demais `data-s="todo"`. Classes CSS: `.ob-stepper`, `.ob-stepper i` (+ `[data-s]`), `.ob-page` (coluna 100dvh, padding lateral 24px, `max-width:480px; margin-inline:auto`), `.ob-foot` (rodapé com padding `12px 0 22px`). Consumido pelas Tasks 4–6.

- [ ] **Step 1: Write the failing test** — `onboarding-stepper.test.tsx`: renderiza `step={2}`; espera `getByRole("progressbar", { name: "Passo 2 de 4" })` com `aria-valuenow="2"`; os 4 `<i>` têm `data-s` = `["done","now","todo","todo"]`; `step={1}` → `["now","todo","todo","todo"]`; `step={4}` → `["done","done","done","now"]`.
- [ ] **Step 2: Run** `npx vitest run src/features/onboarding/components/onboarding-stepper.test.tsx` → FAIL (módulo inexistente).
- [ ] **Step 3: Implement** o componente conforme Interfaces e adicionar as classes em `design-system.css` (`done` = `--ink`, `now` = `--orange`, `todo` = `rgba(23,19,28,.1)`; barras `height:3px; flex:1; border-radius:2px; gap:4px`).
- [ ] **Step 4: Gerar `nevoa.webp`** a partir de `design.versao final/fog-onboarding.png` (largura ≤ 900px, qualidade ~80) com a ferramenta já usada no projeto para as outras ilustrações (conferir `git log -- public/ilustracoes` e reutilizar o mesmo método; se for `sharp`/`cwebp`, usar o disponível). Confirmar que o arquivo tem < 150 KB.
- [ ] **Step 5: Run** o teste → PASS; `npx tsc --noEmit` limpo.
- [ ] **Step 6: Commit** `feat(onboarding): stepper de 4 barras, classes ob-* e imagem de névoa`.

### Task 2: Splash (`/`)

**Files:**
- Modify: `src/app/page.tsx`, `src/styles/design-system.css`
- Create: `src/app/page.test.tsx`
- Delete (se órfãos após grep em `src/`): `src/components/welcome/benefits-carousel.tsx`, `hero-illustration.tsx`, `welcome.css`

**Interfaces:**
- Consumes: `Logo` (`src/components/brand/logo.tsx`), `nevoa.webp` (Task 1).
- Produces: `LandingPage()` (default export, server component) com: `<main className="splash">`, `Logo size="lg"`, `<h1 className="display">` com o texto exato "A casa não precisa depender da memória de uma pessoa só" seguido de `<span aria-hidden>.</span>` magenta; `<p className="body">` com "Organizar a rotina, as compras e os cuidados da casa em um só lugar — compartilhado, não cobrado."; `next/image` da névoa (`alt=""`, `priority`, `sizes="100vw"`, altura ~230px, `object-fit:cover`, `object-position:50% 58%`); `<Link href="/cadastro" className="btn btn-dark btn-block">Começar</Link>` sobreposto à base da imagem (margem negativa como no mockup, `z-index:2`); `<p className="small">Já tem uma conta? <Link href="/entrar">Entrar</Link></p>`. `metadata` mantido.

- [ ] **Step 1: Write the failing test** — `page.test.tsx` (jsdom; mockar `next/image` se necessário como nos testes de `state-art`): renderiza `<LandingPage />`; espera `getByRole("heading", { level: 1 })` contendo o texto do título; link "Começar" com `href="/cadastro"`; link "Entrar" com `href="/entrar"`; nenhum `role="img"` com nome "Morano" duplicado além do Logo (um só).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** a página e as classes `.splash*` em `design-system.css`; garantir que em ≤ 360px de largura título usa `font-size` com `clamp()` (ex.: `clamp(34px, 11vw, 44px)`) e o conteúdo não gera rolagem horizontal.
- [ ] **Step 4:** `grep -rn "components/welcome\|welcome.css\|BenefitsCarousel\|HeroIllustration" src` — se nada além dos próprios arquivos referenciar, deletar os 3 arquivos; senão manter e registrar o motivo no relatório.
- [ ] **Step 5: Run** teste + `npx tsc --noEmit` + `npx vitest run` (suíte toda, sem regressão) → verde.
- [ ] **Step 6: Commit** `feat(boas-vindas): splash no design system novo`.

### Task 3: Auth (layout, título, campos, mensagens)

**Files:**
- Modify: `src/app/(auth)/layout.tsx`, `src/features/auth/components/auth-heading.tsx`, `src/features/auth/components/form-parts.tsx`, `src/features/auth/components/sign-in-form.tsx`, `sign-up-form.tsx` (apenas classes/markup de apresentação), `src/styles/design-system.css`
- Test: `src/features/auth/components/form-parts.test.tsx` (criar se não existir; ver testes existentes na pasta)

**Interfaces:**
- Produces (assinaturas **inalteradas**): `Field({ label, registration, error, hint, id, ...props })`, `SubmitButton({ pending, pendingLabel, children, ...props })`, `FormMessage({ tone, children })`, `FormFeedback({ state })`, `AuthHeading({ title, children })`, `authLinkClass`.
- Apresentação: `AuthLayout` → `<main className="auth-page">` fundo `var(--paper)`, `Logo size="lg"` no topo, coluna `max-width:420px`, sem cartão de vidro/gradiente; `AuthHeading` → `h1.h1` + `p.small`; `Field` → wrapper `.field`, `<Label>` em estilo de rótulo do design system (11.5px/650, `--ink-3`; manter `htmlFor`), `Input` (já `.field-input`), dica `.tiny`, erro em `--orange` ou `text-destructive` equivalente com `id` e `aria-describedby` como hoje; `FormMessage` com fundo `--wash` (info/sucesso) e `#FBE7DC`/`#8A4A18` (erro) mantendo `role`; `SubmitButton` continua `size="lg"` + `w-full`; checkbox dos termos mantém `size-11` de alvo e `aria-invalid/describedby`.

- [ ] **Step 1: Write the failing test** — testar `Field`: label associada ao input (`getByLabelText("E-mail")`), erro ligado por `aria-describedby` e `aria-invalid="true"`; `SubmitButton` com `pending` mostra `pendingLabel`, fica `disabled` e `aria-disabled`; `FormMessage` tone error tem `role="alert"`, tone success `role="status"`. (Se já existirem testes equivalentes, estender em vez de duplicar.)
- [ ] **Step 2: Run** → FAIL só nas asserções novas de classe/estrutura (ex.: wrapper `.field`); as de comportamento já passam.
- [ ] **Step 3: Implement** a reestilização conforme Interfaces; remover estilos inline do layout antigo; páginas `entrar`, `cadastro`, `recuperar-senha`, `redefinir-senha`, `cadastro/confirme` não mudam de conteúdo (só herdam layout/heading); links de rodapé ("Já tem conta? Entrar") usam `.link`/`authLinkClass` com alvo ≥ 44px.
- [ ] **Step 4: Run** `npx vitest run src/features/auth` + `npx tsc --noEmit` → verde.
- [ ] **Step 5: Verificação rápida no navegador** (dev server) de `/entrar` e `/cadastro` em 390px e 1280px: sem rolagem horizontal, foco visível, mensagens de erro legíveis (submeter vazio).
- [ ] **Step 6: Commit** `feat(auth): telas de entrada e cadastro no design system novo`.

### Task 4: Layout do onboarding + Residência + Rotina

**Files:**
- Modify: `src/app/onboarding/layout.tsx`, `src/features/onboarding/components/residencia-form.tsx`, `src/features/onboarding/components/rotina-form.tsx`, `src/styles/design-system.css`
- Test: `src/features/onboarding/components/rotina-form.test.tsx` (criar), ajustar testes de residência se existirem

**Interfaces:**
- Consumes: `OnboardingStepper` (Task 1), `Field`/`SubmitButton` (Task 3 — para Residência usar as classes `.field`/`.input`/select nativo com `.field-input`).
- Produces: `OnboardingLayout` → `<div className="ob-page">` com `Logo` discreto no topo e `{children}`; cada form renderiza `<OnboardingStepper step={n} />` (Residência 1, Rotina 3) seguido de `h1.h1` + `p.small`, e **remove** o `<p>Passo N de 4</p>` textual (o `progressbar` o substitui). Rodapé do form usa `.ob-foot` com o botão `.btn-dark.btn-block` ("Continuar" / "Ver sugestões").
- Rotina: três botões-cartão (`Leve`, `Equilibrada`, `Detalhada`) com `type="button"`, `aria-pressed={selected}`, título `.h3`-equivalente, descrição `.small`, indicador de seleção circular com check (borda `--ink` 1.5px quando selecionado); texto de cada cartão mantém o `label`+`description` atuais; `hidden input name="routine_level"` e `form.setValue` iguais.

- [ ] **Step 1: Write the failing test** — `rotina-form.test.tsx`: mockar `saveRotina` (`vi.mock("@/features/onboarding/actions")`); renderiza `<RotinaForm />`; `getByRole("button", { name: /Equilibrada/ })` tem `aria-pressed="true"` por padrão; clicar em "Leve" move `aria-pressed` e o `input[name=routine_level]` passa a `"leve"`; existe `getByRole("progressbar", { name: "Passo 3 de 4" })`; botão "Ver sugestões" presente. Para Residência (teste novo `residencia-form.test.tsx`): os 5 labels do contrato existem (`getByLabelText`), progressbar "Passo 1 de 4", botão "Continuar".
- [ ] **Step 2: Run** → FAIL (sem stepper / sem `aria-pressed`).
- [ ] **Step 3: Implement** conforme Interfaces. Nenhuma mudança em `useActionState`, `useForm`, `useValidatedSubmit`, schemas ou `name`s dos campos.
- [ ] **Step 4: Run** `npx vitest run src/features/onboarding` + `npx tsc --noEmit` → verde.
- [ ] **Step 5: Commit** `feat(onboarding): layout com stepper e passos Residência e Rotina`.

### Task 5: Cômodos

**Files:**
- Modify: `src/features/onboarding/components/room-selector.tsx`, `src/features/onboarding/components/comodos-form.tsx`, `src/styles/design-system.css`
- Test: `src/features/onboarding/components/room-selector.test.tsx` (criar)

**Interfaces:**
- Consumes: `OnboardingStepper` (passo 2), `ROOM_TYPES`/`ROOM_LABELS` existentes.
- Produces: `RoomSelector({ defaultRooms, onRoomsChange })` — **assinatura inalterada**. Chips de cômodo passam a `.pill`-based/`.card` com altura ≥ 44px, `type="button"`, nome acessível = rótulo do cômodo (ex. "Sala"), `aria-pressed` = selecionado; campo e botão de cômodo personalizado e lista de adicionados mantêm comportamento, com `.field-input` e `.btn`/`.ibtn`.

- [ ] **Step 1: Write the failing test** — `room-selector.test.tsx`: com `defaultRooms=[{name:"Sala",room_type:"sala"}]` o chip "Sala" tem `aria-pressed="true"` e "Cozinha" `"false"`; clicar em "Cozinha" chama `onRoomsChange` com 2 cômodos e marca `aria-pressed`; clicar em "Sala" remove; adicionar cômodo personalizado (nome + tipo) chama `onRoomsChange`; (reproduzir os casos que os e2e usam: `getByRole("button", { name: "Sala", exact: true })`). Em `comodos-form`: progressbar "Passo 2 de 4"; com lista vazia, submeter mostra "Selecione ao menos um cômodo".
- [ ] **Step 2: Run** → FAIL nas asserções de estrutura/estilo novas.
- [ ] **Step 3: Implement** conforme Interfaces (sem mudar a lógica de estado nem `onRoomsChange`).
- [ ] **Step 4: Run** `npx vitest run src/features/onboarding` + `npx tsc --noEmit` → verde.
- [ ] **Step 5: Commit** `feat(onboarding): passo Cômodos no design system novo`.

### Task 6: Revisão da rotina

**Files:**
- Modify: `src/features/onboarding/components/task-review-list.tsx`, `src/styles/design-system.css`
- Test: `src/features/onboarding/components/task-review-list.test.tsx` (criar ou estender)

**Interfaces:**
- Consumes: `OnboardingStepper` (passo 4); props `{ tasks, formAction }` **inalteradas**.
- Produces: lista dentro de `.card` com linhas separadas por `--line-soft`; checkbox por tarefa (mesmo `name`/`value` atuais), `aria-label="Título da tarefa"` e `aria-label="Frequência"` dos campos editáveis mantidos; contador "N de M" em `.pill`; botão "Aprovar rotina" `.btn-dark.btn-block` em `.ob-foot` com estado pendente atual.

- [ ] **Step 1: Write the failing test** — renderizar com 3 tarefas; progressbar "Passo 4 de 4"; desmarcar uma atualiza o contador ("2 de 3"); botão "Aprovar rotina" presente; campos editáveis acessíveis pelos aria-labels do contrato.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** apenas a camada visual; a lógica de seleção/edição e o payload de `formAction` ficam como estão.
- [ ] **Step 4: Run** `npx vitest run src/features/onboarding` + `npx tsc --noEmit` → verde.
- [ ] **Step 5: Commit** `feat(onboarding): revisão da rotina no design system novo`.

### Task 7: Verificação final e documentação

**Files:**
- Modify: `design/DESIGN.md` (nota curta: onboarding/auth/splash agora no sistema novo; classes `ob-*`, `splash`, `auth-page`)

- [ ] **Step 1:** `npx tsc --noEmit` limpo; `npx vitest run` toda verde; `npx eslint` nos arquivos alterados sem erros novos.
- [ ] **Step 2: Fluxo no navegador** (dev server em outra porta se a :3000 estiver ocupada; usar `.env.local` do repositório principal): criar conta nova → completar os 4 passos → chegar em `/inicio`. Conferir em 390px e 1280px: `/`, `/entrar`, `/cadastro`, os 4 passos; foco visível; submeter vazio em cada passo; zoom 200%; sem rolagem horizontal.
- [ ] **Step 3:** Rodar `npx playwright test tests/e2e/auth.spec.ts tests/e2e/onboarding.spec.ts` se o ambiente tiver Supabase local + `.env.local`; senão registrar que não foi possível e por quê.
- [ ] **Step 4:** Escrever a nota em `design/DESIGN.md` e commitar `docs(design): nota do onboarding no design system novo`.
