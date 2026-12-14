# Onda 2 — Multi-casa (Versão Final) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deixar o usuário trocar entre as casas das quais já é membro, sem
criar nenhuma tabela nova — a base (`home_members` muitos-para-muitos,
`profiles.current_home_id`, `plan_limits().max_homes`) já existe e já é
usada de forma consistente em todo o app (confirmado: 24 arquivos derivam
`home_id` de `profiles.current_home_id` no servidor, nenhum assume "a
primeira casa encontrada").

**Architecture:** Uma query nova que lista as casas do usuário via
`home_members`, uma action que troca `current_home_id` validando
pertencimento, e a UI do seletor no cabeçalho do Início. `max_homes` (plan
limit) já só regula quantas casas um usuário pode **criar**
(`plan_limit_homes()` trigger em `homes`, por `created_by`) — entrar numa
casa via convite não é limitado por ele hoje, e esta onda não muda isso.

**Tech Stack:** Next.js App Router (server actions, `FormState`), Supabase
(Postgres + RLS).

**Spec:** `docs/superpowers/specs/2026-12-14-versao-final-design.md`

## Global Constraints

- `home_id`/`current_home_id` sempre derivado do servidor
  (`profiles.current_home_id` ou validado contra `home_members`), nunca
  confiado do cliente sem checagem.
- RLS já protege `home_members`/`homes` — nenhuma policy nova é necessária
  (confirmar lendo as policies existentes antes de assumir).
- Trocar de casa não pode deixar o usuário num estado inconsistente: se a
  troca falhar a meio (ex.: usuário removido da casa entre o clique e o
  submit), `current_home_id` não muda e a UI mostra erro, nunca uma tela
  quebrada.
- Ícones só `lucide-react`, stroke 1.75, textos pt-BR.

## Review Focus

1. **Usuário tenta trocar para uma casa da qual não é mais membro** (foi
   removido entre abrir o seletor e confirmar) — a action rejeita, não
   troca. → teste na Task 1.
2. **Usuário com uma casa só** — o seletor não deveria nem aparecer, ou
   aparece mas sem nada para trocar; decisão do builder, mas sem erro.
3. **Trocar de casa no meio de uma sessão com uma página aberta que já
   carregou dados da casa antiga** (ex.: `/manutencao` com itens
   carregados) — após a troca, navegar para qualquer rota já busca pela
   casa nova (`current_home_id` já é lido no servidor a cada request, isso
   já é garantido por construção, não precisa de teste dedicado além de
   confirmar via e2e que a tela some os dados da casa antiga depois da
   troca).
4. **`getUserHomes` com o usuário dono de uma casa e convidado em outra ao
   mesmo tempo** — retorna as duas, com o papel (`role`) correto de cada
   uma, não só as que ele é dono.

---

## Task 1: Query e action de troca de casa

**Files:**
- Modify: `src/features/homes/queries.ts` — nova query `getUserHomes`
- Modify: `src/features/homes/actions.ts` — nova action `switchCurrentHome`
- Test: `src/features/homes/queries.test.ts` (criar se não existir),
  `src/features/homes/actions.test.ts` (criar se não existir)

**Interfaces:**
- Produces: `getUserHomes(userId: string): Promise<Array<{ id: string;
  name: string; role: HomeRole; isCurrent: boolean }>>` — join de
  `home_members` com `homes`, comparando cada `id` contra
  `profiles.current_home_id` para `isCurrent`. `switchCurrentHome(_:
  FormState, fd: FormData): Promise<FormState>` — lê `homeId` do
  FormData, confirma que o usuário é membro (`home_members`) antes de
  fazer `update profiles set current_home_id = :homeId where id =
  :userId`, revalida o layout inteiro (`revalidatePath("/", "layout")`).

- [ ] **Step 1: Teste de `getUserHomes`** — usuário membro de 2 casas (uma como `owner`, outra como `member`) recebe as duas, cada uma com o `role` certo e só uma com `isCurrent: true`.
- [ ] **Step 2: Implementar `getUserHomes`**
- [ ] **Step 3: Teste de `switchCurrentHome`** — troca para uma casa da qual é membro funciona; troca para uma casa da qual NÃO é membro retorna erro e não altera `current_home_id` (ler o valor antes/depois para confirmar).
- [ ] **Step 4: Implementar `switchCurrentHome`**
- [ ] **Step 5: Rodar `npx vitest run src/features/homes/queries.test.ts src/features/homes/actions.test.ts`**
- [ ] **Step 6: Commit**

---

## Task 2: Seletor de casa no Início

**Files:**
- Modify: `src/app/(app)/inicio/page.tsx` — busca `getUserHomes` junto com
  os outros dados da página
- Create: `src/features/homes/components/home-switcher.tsx`
- Test: `tests/e2e/` — adicionar cenário ao arquivo e2e de Início/Casa mais
  próximo (confirmar o arquivo exato antes de editar)

**Interfaces:**
- Consumes: `getUserHomes`, `switchCurrentHome` (Task 1).

- [ ] **Step 1: `HomeSwitcher`** — se `homes.length <= 1`, não renderiza nada (ou renderiza só o nome, sem affordance de troca — decisão do builder). Com mais de uma, um botão/sheet mostrando as casas com o papel de cada uma, a atual marcada, clique noutra chama `switchCurrentHome` e navega para `/inicio` (ou recarrega a página atual).
- [ ] **Step 2: Integrar no cabeçalho do Início**
- [ ] **Step 3: Teste e2e** — usuário membro de 2 casas troca de casa pelo seletor e os dados exibidos (ex.: nome da casa, lista de compras) mudam para os da casa nova.
- [ ] **Step 4: Rodar o teste e2e novo**
- [ ] **Step 5: Commit**
