# Casa hub + TabBar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the Manutenção entry point into the Casa hub, and wire the Frente-0-built `TabBar` component into the mobile bottom nav, adding "Perfil" as a tab.

**Architecture:** Two independent, small changes. (1) `casa/page.tsx` gets a 5th `ORGANIZATION` card linking to the unchanged `/manutencao` route. (2) `BottomNav` stops rendering its own manual pill-nav markup and renders `<TabBar>` instead, driven by a new `TAB_BAR_NAV` list (kept separate from the desktop `Sidebar`'s `PRIMARY_NAV` to avoid a duplicate "Perfil"/"Minha conta" row on desktop — see Decisions below).

**Tech Stack:** Next.js App Router, React Server/Client Components, Vitest + @testing-library/react + @testing-library/user-event, lucide-react icons.

**Spec:** `docs/superpowers/specs/2026-12-09-casa-hub-tabbar-design.md`

## Decisions locked during planning (not in the spec, found during recon)

- **`TAB_BAR_NAV` is a new, separate export, not an edit of the shared `PRIMARY_NAV`.** `Sidebar` (desktop) already renders `PRIMARY_NAV` *and* a separate `ACCOUNT_NAV` ("Minha conta" → `/perfil`) below it. If "Perfil" were added directly to `PRIMARY_NAV`, desktop would show both "Perfil" and "Minha conta" pointing at the same route. `TAB_BAR_NAV` = `PRIMARY_NAV` (after dropping `/manutencao`) + one `{ href: "/perfil", label: "Perfil", icon: UserRound }` entry, consumed only by `BottomNav`.
- **A tab's `id` is its own `href`.** `TabBar`'s `items` take an abstract `id: string`; using the href itself as `id` avoids a separate id↔href lookup table.
- **Visiting `/manutencao` must still light up the "Casa" tab.** `/manutencao` is no longer in `TAB_BAR_NAV`, so the normal "find the matching item" logic finds nothing. Since Manutenção now lives inside the Casa hub, the fallback rule is: if no `TAB_BAR_NAV` item matches, but the pathname is under `/manutencao`, treat "Casa" as active.
- **`.tabbar`/`.tab-item` (Frente 0 CSS) are in-flow styles, not `position: fixed`.** The current `BottomNav` is a floating fixed pill-nav. A new, small `.tabbar-fixed` wrapper class supplies the fixed positioning + safe-area padding that `.tabbar` itself doesn't have, without touching the shared Frente-0 classes.

## Global Constraints

- Múltiplas casas (troca de conta entre casas) fica fora de escopo — nenhuma mudança relacionada.
- Branch `manutencao-completa` (Tasks 6-10) continua pausada — não é retomada aqui.
- Nenhum restilo visual do hub de Casa além do novo card — a tela de Casa não tem handoff de design.
- `/manutencao` continua existindo exatamente como está — só deixa de ser aba direta da navegação.
- `AccountButton` (avatar → `/perfil`) fica como está.
- Ícones: `Sofa` continua para Casa; `UserRound` reaproveitado de `ACCOUNT_NAV` para a aba Perfil.

## Review Focus

- Navegar para `/manutencao` (via o novo card) não deixa a TabBar sem nenhuma aba ativa — espera-se que "Casa" continue marcada como ativa, já que Manutenção passou a viver dentro do hub de Casa.
- Adicionar "Perfil" à lista de navegação não duplica a entrada no `Sidebar` (desktop) — `Sidebar` continua mostrando só os 4 itens de `PRIMARY_NAV` + a `ACCOUNT_NAV`/"Minha conta" de sempre, nunca "Perfil" duas vezes.
- `app-shell.test.tsx` mocka `next/navigation` sem `useRouter` — como `BottomNav` passa a chamar `useRouter()`, os testes existentes do `AppShell` quebram se esse mock não for atualizado.
- Remover `/manutencao` de `PRIMARY_NAV` deixa o import de `Wrench` em `nav-items.ts` sem uso — isso falha lint/build se não for limpo (o ícone `Wrench` passa a ser importado só em `casa/page.tsx`).

---

### Task 1: Card de Manutenção no hub de Casa

**Files:**
- Modify: `src/app/(app)/casa/page.tsx:4-12` (import `Wrench`), `:57-62` (`ORGANIZATION`)
- Test: Create `src/app/(app)/casa/page.test.tsx`

**Interfaces:**
- Produces: `export const ORGANIZATION: Array<{ href: string; title: string; hint: string; Icon: LucideIcon }>` — now exported (was a local `const`), with a 5th entry for Manutenção. No other task depends on this.

- [ ] **Step 1: Write the failing test**

```tsx
// src/app/(app)/casa/page.test.tsx
import { describe, expect, it } from "vitest";
import { ORGANIZATION } from "./page";

describe("ORGANIZATION — grid de organização da casa", () => {
  it("inclui o card de Manutenção apontando para /manutencao", () => {
    const manutencao = ORGANIZATION.find((item) => item.href === "/manutencao");
    expect(manutencao).toBeDefined();
    expect(manutencao?.title).toBe("Manutenção");
  });

  it("mantém os 4 cards existentes", () => {
    const hrefs = ORGANIZATION.map((item) => item.href);
    expect(hrefs).toEqual([
      "/casa/membros",
      "/casa/animais",
      "/casa/produtos",
      "/casa/historico",
      "/manutencao",
    ]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/app/\(app\)/casa/page.test.tsx`
Expected: FAIL — `ORGANIZATION` is not exported from `./page` (or the import errors).

- [ ] **Step 3: Add `Wrench` to the lucide-react import, export `ORGANIZATION`, and append the Manutenção entry**

In `src/app/(app)/casa/page.tsx`, add `Wrench` to the existing `lucide-react` import list (alongside `ChartNoAxesColumn, ChevronRight, Package, PawPrint, Plus, Users`). Change `const ORGANIZATION` to `export const ORGANIZATION`, and append this entry after `Histórico`:

```ts
{ href: "/manutencao", title: "Manutenção", hint: "Reparos e cuidados", Icon: Wrench },
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/app/\(app\)/casa/page.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/\(app\)/casa/page.tsx src/app/\(app\)/casa/page.test.tsx
git commit -m "feat(casa): adiciona card de Manutenção ao hub de Casa"
```

---

### Task 2: TabBar no BottomNav, com Perfil

**Files:**
- Modify: `src/components/layout/nav-items.ts` (drop `/manutencao` from `NavItem`/`PRIMARY_NAV`, remove now-unused `Wrench` import, add `TAB_BAR_NAV`)
- Modify: `src/components/layout/bottom-nav.tsx` (render `TabBar` instead of the manual pill markup)
- Modify: `src/styles/design-system.css` (add `.tabbar-fixed`, right after the existing `.tab-ico svg{...}` rule in the "TAB BAR (motion)" section)
- Modify: `src/components/layout/app-shell.test.tsx:4` (mock gains `useRouter`)
- Test: Create `src/components/layout/bottom-nav.test.tsx`

**Interfaces:**
- Consumes: `TabBar({active, items, onNavigate})` from `src/components/layout/tab-bar.tsx` (unchanged — `items: readonly {id, label, icon?: React.ReactNode}[]`); `isNavItemActive(pathname, href)` from `src/components/layout/nav-active.ts` (unchanged).
- Produces: `TAB_BAR_NAV: readonly NavItem[]` from `nav-items.ts` — 5 entries (`/inicio`, `/rotina`, `/compras`, `/casa`, `/perfil`), each `{href, label, icon}`. `PRIMARY_NAV` keeps its existing shape/export but drops the `/manutencao` entry (now 4 items) — `Sidebar` (which also imports `PRIMARY_NAV`) needs no code change.

- [ ] **Step 1: Write the failing tests for `bottom-nav.tsx`**

```tsx
// src/components/layout/bottom-nav.test.tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
let pathname = "/inicio";
vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push }),
}));

import { BottomNav } from "./bottom-nav";

describe("BottomNav", () => {
  beforeEach(() => push.mockClear());

  it("renderiza as 5 abas: Início, Rotina, Compras, Casa, Perfil (sem Manutenção)", () => {
    pathname = "/inicio";
    render(<BottomNav />);
    for (const label of ["Início", "Rotina", "Compras", "Casa", "Perfil"]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.queryByText("Manutenção")).not.toBeInTheDocument();
  });

  it("marca Casa como ativa quando a rota é /manutencao", () => {
    pathname = "/manutencao";
    render(<BottomNav />);
    expect(screen.getByText("Casa").closest("button")).toHaveAttribute("data-on", "1");
  });

  it("navega para /perfil ao clicar na aba Perfil", async () => {
    pathname = "/inicio";
    render(<BottomNav />);
    await userEvent.setup().click(screen.getByText("Perfil"));
    expect(push).toHaveBeenCalledWith("/perfil");
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/components/layout/bottom-nav.test.tsx`
Expected: FAIL (current `BottomNav` renders `Link`s with no `data-on`/button semantics, no `Perfil` label, uses `Manutenção`).

- [ ] **Step 3: Update `nav-items.ts`**

Remove `/manutencao` from `NavItem`'s `href` union and from `PRIMARY_NAV`'s array; remove the now-unused `Wrench` import. Add:

```ts
/** Itens da TabBar mobile (ver tab-bar.tsx) — PRIMARY_NAV + Perfil, que no desktop já é alcançado via ACCOUNT_NAV. */
export const TAB_BAR_NAV: readonly NavItem[] = [
  ...PRIMARY_NAV,
  { href: "/perfil", label: "Perfil", icon: UserRound },
];
```

`NavItem["href"]` becomes `"/inicio" | "/rotina" | "/casa" | "/compras" | "/perfil"`.

- [ ] **Step 4: Add `.tabbar-fixed` to `design-system.css`**

```css
.tabbar-fixed{position:fixed;left:0;right:0;bottom:0;z-index:40;padding-bottom:env(safe-area-inset-bottom)}
```

- [ ] **Step 5: Rewrite `bottom-nav.tsx`**

```tsx
"use client";

import { usePathname, useRouter } from "next/navigation";
import { TabBar } from "@/components/layout/tab-bar";
import { isNavItemActive } from "@/components/layout/nav-active";
import { TAB_BAR_NAV } from "@/components/layout/nav-items";

export function BottomNav() {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const activeHref =
    TAB_BAR_NAV.find(({ href }) => isNavItemActive(pathname, href))?.href ??
    (isNavItemActive(pathname, "/manutencao") ? "/casa" : TAB_BAR_NAV[0]!.href);
  const items = TAB_BAR_NAV.map(({ href, label, icon: Icon }) => ({
    id: href,
    label,
    icon: <Icon aria-hidden size={18} strokeWidth={1.75} />,
  }));
  return (
    <nav aria-label="Navegação principal" className="tabbar-fixed md:hidden">
      <TabBar active={activeHref} items={items} onNavigate={(id) => router.push(id)} />
    </nav>
  );
}
```

- [ ] **Step 6: Update `app-shell.test.tsx`'s mock**

Change line 4 from `vi.mock("next/navigation", () => ({ usePathname: () => "/inicio" }));` to also provide `useRouter`:

```ts
vi.mock("next/navigation", () => ({ usePathname: () => "/inicio", useRouter: () => ({ push: vi.fn() }) }));
```

- [ ] **Step 7: Run tests to verify they pass**

Run: `npx vitest run src/components/layout/bottom-nav.test.tsx src/components/layout/app-shell.test.tsx src/components/layout/tab-bar.test.tsx src/components/layout/nav-active.test.ts`
Expected: PASS (all four files)

- [ ] **Step 8: Run full suite and lint to catch the unused-import / type-union fallout**

Run: `npm run lint && npx vitest run`
Expected: no unused-`Wrench`-import error in `nav-items.ts`, no other file referencing the removed `/manutencao` member of `NavItem["href"]`, full suite green.

- [ ] **Step 9: Visual check**

Start the dev server, open `/inicio` on a mobile-width viewport, confirm the new fixed tab bar sits above the safe area and doesn't overlap page content. If it does, adjust `main`'s `pb-[calc(100px+...)]` in `src/components/layout/app-shell.tsx:19` to match the TabBar's actual rendered height — otherwise leave it.

- [ ] **Step 10: Commit**

```bash
git add src/components/layout/nav-items.ts src/components/layout/bottom-nav.tsx src/components/layout/bottom-nav.test.tsx src/components/layout/app-shell.test.tsx src/styles/design-system.css
git commit -m "feat(nav): liga a TabBar ao BottomNav, com aba Perfil"
```

---

## Self-Review Notes

- **Spec coverage:** both design-doc items (card de Manutenção; TabBar com Perfil) have a task. The duplicate-Perfil-on-desktop risk and the `/manutencao`-active-tab gap, both found during recon rather than named in the spec, are captured as locked decisions and pinned by Task 2's tests.
- **Type consistency:** `TAB_BAR_NAV`/`PRIMARY_NAV` both typed as `readonly NavItem[]`; `TabBar`'s `items`/`onNavigate` signatures used in Task 2 match `tab-bar.tsx` exactly (verified by reading the file).
- **Known, accepted trade-off (not a task):** `TabBar` renders `<button>`s, not `<a>` links — the mobile nav loses "open in new tab"/"copy link" on tab items. This is inherent to reusing the shared Frente-0 `TabBar` component as-is and is out of this frente's scope to change.
