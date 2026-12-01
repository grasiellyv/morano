# Fundação do Novo Design System (Frente 0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace MORANO's color/typography/spacing/radius tokens and rebuild its generic base components (Button, Input, Card, Pill, Tile, Av, Sheet, TabLoader, Wordmark, TabBar) to match the new "névoa pastel" design package, without touching any product screen and without breaking any screen that still uses the old token names.

**Architecture:** Big-bang token swap (Approach A): introduce the new token vocabulary in `globals.css`, then re-point every existing shadcn-style alias (`--background`, `--primary`, `--add`, etc.) at the new values, so every screen that already consumes those aliases re-themes automatically with zero per-screen edits. New generic components (Approach C) are built as literal ports of the design package's own CSS classes (not Tailwind utility regeneration), added alongside the existing ones; only `Button`/`Input` are edited in place (same public props), everything else is net-new and unwired.

**Tech Stack:** Next.js App Router, Tailwind v4 (`@theme`/`:root` custom properties), `next/font/local` + `next/font/google`, Vitest + @testing-library/react, `cn` package, `radix-ui`, `class-variance-authority`.

**Spec:** [docs/superpowers/specs/2026-12-01-design-system-fundacao-design.md](../specs/2026-12-01-design-system-fundacao-design.md)

## Global Constraints

- CSS custom properties + Tailwind only — no styled-components, CSS modules, or other new styling system.
- Local fonts only for Figtree, Bricolage Grotesque, Instrument Serif (`.ttf` files that already exist in `design.versao final/fonts/`). **Exception, decided here because the asset doesn't exist:** DM Mono has no local file anywhere in the design package (`design.versao final/fonts/dmmono.css` only points at a remote `fonts.gstatic.com` URL, and `design.versao final/src/styles/fonts.css` references a `dmmono-400.woff2` that is not present on disk and a `../assets/fonts/` directory that does not exist). Load DM Mono via `next/font/google` — same mechanism already used for Plus Jakarta Sans today — instead of inventing or fetching a file.
- `design/DESIGN.md` is the one living design doc for this project — Task 12 rewrites it in place; no second/parallel doc.
- No Vitest test touches real Supabase (not applicable here — this plan is pure frontend/CSS/components, no schema change).
- `Button` and `Input` keep their current public prop surface (`variant`, `size`, `asChild` for Button; native input props for `Input`) — only their rendered classes change. Every other component in this plan is net-new (no existing consumer to break).
- Ações de "adicionar" (the `add` Button variant) use `--magenta` (`#D62B8F`), not a new 6th accent color — user's explicit decision.
- The `TabBar` and `Wordmark`'s shell-nav consequences: this plan builds `TabBar` as a component but does **not** wire it into `PRIMARY_NAV` / `BottomNav` — `/manutencao` stays reachable exactly as it is today. The nav swap happens only in the future Casa frente, per the spec's Anti-goals.
- `TabLoader` is built as a standalone, **unwired** component (not hooked into route transitions / `loading.tsx`). The project already has a per-area animated loading system (`src/components/loading/loading-screen.tsx`, built recently per project memory). Wiring `TabLoader` in now would create two competing "what shows during a route transition" mechanisms with no design decision about which wins — that decision belongs to whichever future frente actually touches route-loading UX, not to this tokens/components frente.
- `Toast` and `Modal` get **no new component** in this plan: `Toast` is already `sonner`'s `Toaster` (wired in `src/app/layout.tsx`) reading `--popover`/`--border`/`--radius`, and the project's one Radix dialog today (`AlertDialog` in `src/components/ui/alert-dialog.tsx`) already reads `--popover`/`--border` too. Both re-theme automatically once Task 2 remaps those tokens — verified, not rebuilt. Only `Sheet` (a bottom sheet) is genuinely new, since no such component exists today.
- `Av` (the new avatar primitive) takes `tone`/`initials` props directly; it does **not** read or migrate `AVATAR_PALETTE` (`src/features/members/avatar-palette.ts`), which stays exactly as-is. `AVATAR_PALETTE` is a positional array (assign-by-index); the new design's tones are named keys (`blue`/`butter`/`violet`/`sage`/`orange`/`rose`) — reconciling the two is a data-migration decision that touches every live avatar call site (`AccountButton`, `/perfil`, `/inicio`, `/casa`, shopping list), which is out of scope for a design-system-only frente.
- Every new/edited component gets a demo added to `src/app/(dev)/estilo/page.tsx` (the existing dev-only style guide, `notFound()` in production) as its manual-verification surface — don't invent a separate preview page.

## Review Focus

- **Screens that read old token names must look unchanged in shape, only recolored.** `BottomNav` (`src/components/layout/bottom-nav.tsx`) still reads `--nav-bg`/`--nav-item`/`--nav-active`/`--nav-active-ink` — Task 2 must give these new values, not delete or rename them, or the live nav breaks. Covered by Task 2's explicit remap table and its manual check of `/inicio`.
- **Screen-owned tokens must not get silently redesigned.** `--hero-*`, `--warn-*`, `--done-*`, `--glow`, `--shadow`, and the welcome-screen `--lavender-*`/`--pink-*`/`--peach-*`/`--orange-*`/`--yellow-*`/`--green-*` tokens belong to specific screens (Início's hero, warnings, welcome carousel) that are each their own future frente — Task 2 explicitly leaves them untouched. Covered by Task 2's own verification step diffing `globals.css`'s screen-owned block.
- **`Input` must stay ref-forwardable and keep behaving like a bare `<input>`.** The design package's `.input` class wraps an `<input>` inside a `<div>` for icon affordances; swapping `Input` to that wrapper shape would break every `react-hook-form`-registered usage that expects a DOM `<input>` ref. Task 5 explicitly keeps `Input` as a bare `<input>` styled directly (no wrapper div) and tests that a `ref` passed through still points at an `<input>` element.
- **A Button rendered with an unmapped variant/size combination must still render something sane, not throw.** The variant→class and size→class mapping tables in Tasks 4 are exhaustive over the *existing* `variant`/`size` unions; Task 4's tests cover every existing variant value (`default`, `add`, `outline`, `secondary`, `ghost`, `destructive`, `link`) rendering without throwing and resolving to a non-empty class list.
- **Fonts must not regress to FOUC/unstyled-text or a 404'd local file.** Task 1's fonts are loaded from files copied into `public/fonts/`; a typo'd path fails silently in the browser (font just doesn't apply, no error). Task 1's verification step explicitly checks the computed `font-family` of a rendered element against each of the four expected family names, not just that the dev server boots.

---

## Task 1: Local fonts (Figtree, Bricolage Grotesque, Instrument Serif, DM Mono)

**Files:**
- Create: `public/fonts/figtree-400.ttf`, `figtree-500.ttf`, `figtree-600.ttf`, `figtree-700.ttf`, `figtree-800.ttf` (copied from `design.versao final/fonts/`)
- Create: `public/fonts/bricolage-500.ttf`, `bricolage-600.ttf`, `bricolage-700.ttf` (copied from `design.versao final/fonts/`)
- Create: `public/fonts/instrument-400.ttf` (copied from `design.versao final/fonts/`)
- Modify: `src/app/layout.tsx`
- Modify: `src/app/globals.css` (only the `--font-sans`/`--font-title`/`--font-heading` lines in `@theme inline` — see Step 6)
- Modify: `src/app/(dev)/estilo/page.tsx` (throwaway font-family check in "Tipografia" — see Step 7)
- Test: `src/app/layout.test.tsx`

**Interfaces:**
- Produces: four CSS custom properties consumable by any later task/component — `--font-ui` (Figtree), `--font-display` (Bricolage Grotesque), `--font-serif` (Instrument Serif), `--font-mono` (DM Mono). Exposed as `next/font` `variable` classes applied to `<html>`, exactly like the current `jakarta.variable` pattern in `src/app/layout.tsx:34`.

- [ ] **Step 1: Copy the real font files**

Copy these 9 files verbatim (same bytes, same names) from `design.versao final/fonts/` into `public/fonts/`:
`figtree-400.ttf figtree-500.ttf figtree-600.ttf figtree-700.ttf figtree-800.ttf bricolage-500.ttf bricolage-600.ttf bricolage-700.ttf instrument-400.ttf`

Do not copy `instrument-400i.ttf` (no italic use identified yet) or anything from `design.versao final/fonts/*.css` (those `.css` files point at remote `fonts.gstatic.com` URLs, not local files — ignore them, they are not the source of truth; `design.versao final/src/styles/fonts.css`'s local `@font-face` declarations are, as cross-checked against the actual files present in `design.versao final/fonts/`).

- [ ] **Step 2: Write the failing test**

```tsx
// src/app/layout.test.tsx
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import RootLayout from "./layout";

describe("RootLayout fonts", () => {
  it("exposes the four new local font variables on <html>", () => {
    const { container } = render(
      <RootLayout>
        <div>conteúdo</div>
      </RootLayout>,
    );
    const html = container.closest("html") ?? document.documentElement;
    const classAttr = html.className;
    expect(classAttr).toMatch(/--font-ui/);
    expect(classAttr).toMatch(/--font-display/);
    expect(classAttr).toMatch(/--font-serif/);
    expect(classAttr).toMatch(/--font-mono/);
  });
});
```

(`next/font`'s `variable` option generates a class name, not the literal `--font-ui` string, in a real build — if rendering `RootLayout` directly under `jsdom` doesn't expose the raw CSS variable name in `className`, replace this assertion with one that renders `<html>` and inspects `getComputedStyle(html).getPropertyValue("--font-ui")` returning a non-empty string instead. Pick whichever actually passes against this project's `next/font` mock/setup — both assert the same thing: the variable is wired.)

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run src/app/layout.test.tsx`
Expected: FAIL — `--font-ui`/`--font-display`/`--font-serif`/`--font-mono` are not present yet (only `--font-jakarta` exists).

- [ ] **Step 4: Replace the font loading in `src/app/layout.tsx`**

Remove the `Plus_Jakarta_Sans` import/config (`src/app/layout.tsx:2,7-12`) and the Quincy CF Adobe Fonts `<link>`/`QUINCY_KIT` block (`src/app/layout.tsx:14-17,35-38`).

Add, using `next/font/local` for the three locally-available families and `next/font/google` for DM Mono:

```ts
import localFont from "next/font/local";
import { DM_Mono } from "next/font/google";

const figtree = localFont({
  src: [
    { path: "../../public/fonts/figtree-400.ttf", weight: "400", style: "normal" },
    { path: "../../public/fonts/figtree-500.ttf", weight: "500", style: "normal" },
    { path: "../../public/fonts/figtree-600.ttf", weight: "600", style: "normal" },
    { path: "../../public/fonts/figtree-600.ttf", weight: "650", style: "normal" },
    { path: "../../public/fonts/figtree-700.ttf", weight: "700", style: "normal" },
    { path: "../../public/fonts/figtree-700.ttf", weight: "750", style: "normal" },
    { path: "../../public/fonts/figtree-800.ttf", weight: "800", style: "normal" },
  ],
  variable: "--font-ui",
  display: "swap",
});

const bricolage = localFont({
  src: [
    { path: "../../public/fonts/bricolage-500.ttf", weight: "400 500", style: "normal" },
    { path: "../../public/fonts/bricolage-600.ttf", weight: "600", style: "normal" },
    { path: "../../public/fonts/bricolage-700.ttf", weight: "700 800", style: "normal" },
  ],
  variable: "--font-display",
  display: "swap",
});

const instrumentSerif = localFont({
  src: [{ path: "../../public/fonts/instrument-400.ttf", weight: "400", style: "normal" }],
  variable: "--font-serif",
  display: "swap",
});

const dmMono = DM_Mono({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-mono",
  display: "swap",
});
```

The weight-650/750 duplicate-file entries and the `"400 500"`/`"700 800"` ranged weights replicate exactly what `design.versao final/src/styles/fonts.css` declares for the files that actually exist on disk — don't invent different weight mappings.

Apply all four `.variable` classes to `<html className={...}>` (replacing `jakarta.variable`), and remove the `<link rel="preconnect">`/typekit `<link rel="stylesheet">` from `<head>`.

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/app/layout.test.tsx`
Expected: PASS

- [ ] **Step 6: Re-point `--font-sans`/`--font-title`/`--font-heading` at the new fonts**

Removing the `jakarta`/Quincy loading without this step would silently break every existing `font-sans`/`font-heading` Tailwind utility in the app (body text via `@apply ... font-sans` in `src/app/globals.css:178`, every heading using `className="font-heading"`, the `h1, h2 { font-family: var(--font-title) }` rule at `src/app/globals.css:173-176`) — they'd fall back to `system-ui`/`Georgia` with no error. In the `@theme inline` block of `src/app/globals.css` (around line 44-47), change:

```css
--font-sans: var(--font-ui), "Figtree", system-ui, sans-serif;
--font-title: var(--font-display), "Bricolage Grotesque", Georgia, serif;
--font-heading: var(--font-title);
```

(Keep the variable *names* — every existing `font-sans`/`font-heading` usage re-themes automatically, same big-bang logic as Task 2's token remap.)

- [ ] **Step 7: Manual verification of real font rendering**

Run the dev server (use the `run` skill) and open `/estilo`. Add a line to its "Tipografia" `Section` rendering each family by name (`style={{ fontFamily: "var(--font-ui)" }}` etc. — this is a throwaway addition just for this check, no later task cleans up this section specifically). Screenshot and visually confirm four distinct typefaces render (not all falling back to the same system font, and headings/body text elsewhere on the page now render in Bricolage Grotesque/Figtree instead of Quincy/Jakarta) — this is the one way to catch a silently-404'd font file or a missed `--font-sans`/`--font-title` remap that the Step 3 test can't.

- [ ] **Step 8: Commit**

```bash
git add public/fonts src/app/layout.tsx src/app/layout.test.tsx src/app/globals.css "src/app/(dev)/estilo/page.tsx"
git commit -m "feat(design-system): carrega as 4 fontes locais do rebrand (Figtree/Bricolage/Instrument/DM Mono)" \
  -m "Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

---

## Task 2: Design tokens — new palette/spacing/radius + big-bang remap of existing aliases

**Files:**
- Modify: `src/app/globals.css`

**Interfaces:**
- Consumes: `--font-ui`/`--font-display`/`--font-serif`/`--font-mono` from Task 1.
- Produces: the new raw token vocabulary — `--fog-lilac/-rose/-peach/-butter/-mint/-sky`, `--paper`, `--paper-2`, `--surface`, `--wash`, `--ink`, `--ink-2`, `--ink-3`, `--line`, `--line-soft`, `--magenta`, `--orange`, `--lilac`, `--mint`, `--gold`, `--r-xs/-s/-m/-l/-xl/-pill`, `--dens`, `--pad`, `--gap`, `--row`, `--ease`, `--ease-spring` — consumed directly by every component task from here on (Tasks 3–11).

- [ ] **Step 1: Add the new raw token block to `:root` in `src/app/globals.css`**

Insert, with these exact values (from the spec, cross-checked against `design.versao final/src/styles/tokens.css`):

```css
--fog-lilac: #E6DFF6;
--fog-rose: #F8DFDB;
--fog-peach: #FCE6CE;
--fog-butter: #FAF0C6;
--fog-mint: #DAEEDD;
--fog-sky: #DDE6F5;

--paper: #FBF9F6;
--paper-2: #F4F1EC;
--surface: #FFFFFF;
--wash: #F6F3EE;

--ink: #17131C;
--ink-2: #5C5566;
--ink-3: #9A93A4;
--line: rgba(23, 19, 28, .09);
--line-soft: rgba(23, 19, 28, .055);

--magenta: #D62B8F;
--orange: #F0601F;
--lilac: #8B6FD4;
--mint: #3F8A5B;
--gold: #B98A19;

--r-xs: 10px;
--r-s: 14px;
--r-m: 18px;
--r-l: 24px;
--r-xl: 30px;
--r-pill: 999px;

--dens: 1;
--pad: calc(18px * var(--dens));
--gap: calc(16px * var(--dens));
--row: calc(58px * var(--dens));

--ease: cubic-bezier(.22, .9, .2, 1);
--ease-spring: cubic-bezier(.2, 1.3, .3, 1);
```

- [ ] **Step 2: Remap every legacy alias token to resolve from the new tokens**

In the same `:root` block, replace the *values* of these existing tokens (keep the names — every screen using them re-themes automatically):

| Token | Old value | New value |
|---|---|---|
| `--background` | `#FBF0E4` | `var(--paper)` |
| `--foreground` | `#2A1B12` | `var(--ink)` |
| `--card` | `#FFFAF4` | `var(--surface)` |
| `--card-foreground` | `#2A1B12` | `var(--ink)` |
| `--popover` | `#FFFAF4` | `var(--surface)` |
| `--popover-foreground` | `#2A1B12` | `var(--ink)` |
| `--primary` | `#2A1B12` | `var(--ink)` |
| `--primary-foreground` | `#FBEFE3` | `#FFFFFF` |
| `--secondary` | `#F5E4D2` | `var(--wash)` |
| `--secondary-foreground` | `#2A1B12` | `var(--ink)` |
| `--muted` | `#F5E4D2` | `var(--wash)` |
| `--muted-foreground` | `#725E4F` | `var(--ink-2)` |
| `--accent` | `#F5E4D2` | `var(--wash)` |
| `--accent-foreground` | `#2A1B12` | `var(--ink)` |
| `--destructive` | `#7E3417` | `#8A4A18` (literal — **not** `var(--orange)`; see correction below) |
| `--border` | `rgba(110,70,35,.12)` | `var(--line)` |
| `--input` | `#A08070` | `var(--ink-2)` (**not** `var(--line)`; see correction below) |
| `--ring` | `#725E4F` | `var(--ink-2)` (**not** `var(--ink-3)`; see correction below) |
| `--radius` | `1rem` | `18px` (matches `--r-m`; the old system had one scalar radius, the new one has a 6-step scale — `--r-m` is the closest single stand-in until each screen adopts the full scale) |
| `--add` | `#3B6B2A` | `var(--magenta)` |
| `--add-hover` | `#305A22` | `var(--magenta)` (the new design has no separate hover shade for its pink button — `.btn-pink` only scales down on `:active`; don't invent a darker hex) |
| `--add-foreground` | `#FFFFFF` | `#FFFFFF` (unchanged) |
| `--add-ink` | `#2F5A21` | `var(--magenta)` |

Do **not** touch `--shadow`, `--glow`, `--warn-bg`, `--warn-ink`, `--warn-icon`, `--nav-item`, `--nav-active`, `--nav-active-ink`, `--hero-*` (all three gradients), `--done-*`, `--icon-stroke`, or the welcome-screen `--lavender-*`/`--pink-*`/`--peach-*`/`--orange-*`(the welcome one, not the new `--orange` accent)/`--yellow-*`/`--green-*` tokens — these belong to specific screens (Início's hero/warnings, the welcome carousel) that are each their own future frente, per the spec's Non-goals.

**Exception — `--nav-bg`:** change its value from `rgba(255, 250, 244, .88)` to `rgba(255, 255, 255, .94)` (the new design's own translucent-white nav background, `design.versao final/src/styles/app.css:51`) — `BottomNav` reads this token and stays live; give it the new palette's white instead of the old cream.

**Correction — `--destructive`/`--ring`/`--input` (discovered during Task 2's implementation, fixed in the plan before dispatch of the fix):** this project has a pre-existing accessibility test, `src/app/tokens.contrast.test.ts`, that asserts WCAG contrast ratios for exactly these three tokens — a fact missed during this plan's pre-flight scan. The original remap values (`var(--orange)` for `--destructive`, `var(--ink-3)` for `--ring` and `--input`) fail it:
- `--destructive` over `--background`: needs ≥4.5:1 (text contrast). `var(--orange)` (`#F0601F`) over `var(--paper)` (`#FBF9F6`) measures ~3.12:1. Use the literal `#8A4A18` instead — this is not an invented value, it's the design package's own established "danger text" color, already used in `.acts button.danger{color:#8A4A18}` and `.standby .sb-t{color:#8A4A18}` (`design.versao final/src/styles/app.css:411,303`), and it's the exact color Task 3/4's `.btn-destructive{color:#8A4A18}` already uses — so this correction makes the Tailwind `--destructive` token and the new `Button`'s destructive-variant text match exactly, which `var(--orange)` never did. Measures ~6.37:1 against `--paper`.
- `--ring` over `--background`/`--muted`: needs ≥3:1 (non-text, WCAG 1.4.11). `var(--ink-3)` (`#9A93A4`) measures ~2.8:1 against both. Use `var(--ink-2)` (`#5C5566`, already defined, the "secondary ink" tone) instead — measures ~6.6:1 against `--paper`. A more visible focus ring is also better UX, not just a test-passing hack.
- `--input` over `--background`/`--card`: `var(--line)` is `rgba(23,19,28,.09)`, a translucent hairline — composited over `--paper`, it doesn't clear 3:1 either (and the test's resolver can't even evaluate an unresolved `rgba()` value, since it requires every token to bottom out at a 6-digit hex). Use `var(--ink-2)` here too. This does **not** change the new `Input` component's actual rendered border (Task 5's `.field-input` class hardcodes `var(--line)` directly, independent of this legacy Tailwind `--input` slot) — it only affects the many *other* live form fields across the app that still use the `border-input` Tailwind utility directly (`add-maintenance-form.tsx`, `task-form.tsx`, `room-selector.tsx`, and ~15 more), which is exactly Approach A's intended big-bang cascade, not scope creep.

- [ ] **Step 3: Update the `@theme`/`@theme inline` blocks if any new raw token needs a Tailwind utility**

None of the new raw tokens from Step 1 need a `--color-*`/`--font-*` mirror in `@theme inline` for this plan — no task generates a `bg-magenta`-style Tailwind utility class; every new component (Tasks 3–11) applies the ported CSS classes directly (`className="btn btn-pink"`, not Tailwind utilities). Skip this step; it's listed only so a later frente that *does* need a Tailwind utility for one of these tokens doesn't have to guess whether Task 2 already added it (it didn't).

- [ ] **Step 4: Verify the build**

Run: `npm run build`
Expected: succeeds with no CSS/PostCSS errors.

- [ ] **Step 5: Manual verification that existing screens re-themed without code changes**

Run the dev server (`run` skill) and open `/inicio` and `/manutencao` (two screens that use `--card`/`--background`/`--muted`/`--add` heavily and were *not* touched by this task). Screenshot both. Confirm: backgrounds are now the new paper/ink tones (not the old cream/brown), "add" buttons are magenta (not olive green), and the bottom nav pill is still fully functional and legible (new white-ish `--nav-bg`, old `--nav-item`/`--nav-active` tones). This is the proof that Approach A's big-bang actually worked.

- [ ] **Step 6: Commit**

```bash
git add src/app/globals.css
git commit -m "feat(design-system): tokens da nova paleta névoa + remapeamento big-bang dos aliases existentes" \
  -m "Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

---

## Task 3: Design-system base stylesheet (ported primitive CSS classes)

**Files:**
- Create: `src/styles/design-system.css`
- Modify: `src/app/globals.css` (one `@import`)

**Interfaces:**
- Consumes: every token from Task 2 (`--ink`, `--surface`, `--wash`, `--line`, `--magenta`, `--r-*`, `--pad`, `--gap`, `--ease`, `--ease-spring`, `--fog-*`) and the font variables from Task 1 (`--font-ui`, `--font-display`, `--font-mono`).
- Produces: the literal CSS classnames every later task (4–11) applies via `className` — typography (`.display`, `.h1`, `.h2`, `.h3`, `.t`, `.body`, `.small`, `.tiny`, `.eyebrow`, `.mono`, `.num`), layout helpers (`.row`, `.row-t`, `.spread`, `.grow`, `.col`, `.g6/.g8/.g10/.g12/.g14/.g18`, `.trunc`, `.divider`), buttons (`.btn`, `.btn-dark`, `.btn-pink`, `.btn-ghost`, `.btn-line`, `.btn-sm`, `.btn-block`, `.btn-destructive` — this last one is new, not in the source package), icon buttons (`.ibtn`, `.ibtn-plain`, `.link`), chips (`.pill`, `.pill-lilac/-rose/-peach/-butter/-mint/-sky/-line`), avatars (`.av`, `.av-lg/-sm/-xs`, `.av-blue/-butter/-violet/-sage/-orange/-rose`), fields (`.field`, `.input`, `.caret`), cards (`.card`, `.flat`, `.inset`), tiles (`.tile`, `.tile-sm/-lg`, `.t-lilac/-rose/-peach/-butter/-mint/-sky/-magenta`), sheets/modals/toasts (`.ov`, `.ov-center`, `.sheet`, `.grab`, `.modal`, `.toast`), the tab-loader (`.tabload`, `.tl-bar`, `.sk`), and the tab bar (`.tabbar`, `.tab-item`, `.tab-ico`).

- [ ] **Step 1: Create `src/styles/design-system.css`**

Port these blocks from `design.versao final/src/styles/app.css` **verbatim**, with no screen-specific blocks (skip `.phone*`, `.statusbar*`, `.desk*`/`.rail*`/`.tablet*`/`.doc-*` dev-tool chrome, `.market*`, `.rotina-page*`, `.backlog*`, `.bandwrap*`/`.bandchev`/`.bandfocus`, `.taskcard*`/`.subwrap*`/`.sub-*`, `.bento*`/`.bt*`, `.ai-*`/`.bubble*`/`.dest*`, `.listcard*`/`.stock*`/`.shopi*`, `.stagebar*`/`.photo*`/`.tl*`-timeline (`.tl`, `.tl-i`, not to be confused with `.tl-bar` which IS ported), `.tour-*`, `.standby*`, `.house-row*`, `.confirm-inline`, `.short*`, `.hero-a`, `.wk*`/`.mgrid*`/`.mc*`, `.groprow`/`.grouprow`):

- The `@keyframes` block (all of `fadeUp`, `fadeIn`, `popIn`, `sheetUp`, `shimmer`, `spin`, `float`, `breathe`, `dash`, `confetti`, `slideTrack`, `morphBar`, `tlRun`) and `.rv`/`.rv-1`…`.rv-6`/`.page-enter` — needed by the shimmer/sheet animations below.
- Typography: `.display`, `.h1`, `.h2`, `.h3`, `.t`, `.body`, `.small`, `.tiny`, `.eyebrow` (+ `::first-letter`), `.mono`, `.num`, and the bare `strong{font-weight:650}` rule.
- Layout: `.row`, `.row-t`, `.spread`, `.grow`, `.col`, `.g6/.g8/.g10/.g12/.g14/.g18`, `.trunc`, `.divider`.
- Primitives: `.card`, `.flat`, `.inset`.
- Buttons: `.btn` through `.btn-block` and `.btn[disabled]`, `.ibtn`, `.ibtn-plain`, `.link`.
- Chips: `.pill` and all 6 `.pill-*` tones.
- Avatars: `.av` and its 4 size modifiers + 6 tone modifiers.
- Fields: `.field`, `.input` (+ `:focus-within`, the nested `input`/`::placeholder`), `.caret` + its `@keyframes blink`.
- Tiles: `.tile`, its 2 size modifiers, its `::after` gloss, and its 7 tone modifiers.
- Sheets/modals/toasts: `.ov`, `.ov-center`, `.sheet` (+ its scrollbar-hiding rules), `.grab`, `.modal`, `.toast`.
- Tab loader: `.tabload`, `.tl-bar` (+ its `i`), `.sk`.
- Tab bar: `.tabbar`, `.tab-item` (+ its `span`, `[data-on="1"]` states), `.tab-ico` (+ its `svg` states).

Then add one class that does **not** exist in the source package, needed because this codebase's `Button` has a `destructive` variant the design package has no equivalent for (see Task 2's `--destructive` mapping):

```css
.btn-destructive{background:#FBE7DC;color:#8A4A18}
```

(Literal values ported from the design package's own only "danger" treatment, `.acts button.danger` in `design.versao final/src/styles/app.css:411`.)

- [ ] **Step 2: Import it from `src/app/globals.css`**

Add `@import "../styles/design-system.css";` near the top of `src/app/globals.css`, after the existing `@import "tailwindcss";` / `@import "tw-animate-css";` / `@import "shadcn/tailwind.css";` lines.

- [ ] **Step 3: Verify the build**

Run: `npm run build`
Expected: succeeds, no PostCSS/CSS syntax errors (this file has plenty of hand-typed selectors ported from a different build tool's CSS — a stray mojibake character or unmatched brace is the realistic failure mode here; `design.versao final/src/styles/app.css:288` has one real mojibake byte (`border：1.4px`, a full-width colon) in a rule you are *not* porting (`.tl-i`) — don't carry that typo into any rule you do port).

- [ ] **Step 4: Commit**

```bash
git add src/styles/design-system.css src/app/globals.css
git commit -m "feat(design-system): porta as classes CSS primitivas do pacote de design (tipografia, botões, cards, pills, av, tiles, sheet/modal/toast, tab loader, tab bar)" \
  -m "Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

---

## Task 4: Button — rebuild with the new look, same props

**Files:**
- Modify: `src/components/ui/button.tsx`
- Modify: `src/app/(dev)/estilo/page.tsx` (restyle the existing "Botões" section's variant list if needed — no structural change)
- Test: `src/components/ui/button.test.tsx`

**Interfaces:**
- Consumes: `.btn`, `.btn-dark`, `.btn-pink`, `.btn-ghost`, `.btn-line`, `.btn-sm`, `.btn-block`, `.btn-destructive`, `.ibtn`, `.ibtn-plain` from Task 3.
- Produces: `Button` and `buttonVariants` with the **same exported names and same `variant`/`size`/`asChild` prop shape** as today (`src/components/ui/button.tsx:44-67`) — every existing call site (`<Button variant="add">`, `<Button size="icon">`, etc.) keeps compiling and rendering with no change to its own code.

- [ ] **Step 1: Write the failing tests**

```tsx
// src/components/ui/button.test.tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "./button";

describe("Button", () => {
  it("variant default usa .btn-dark", () => {
    render(<Button>Salvar</Button>);
    expect(screen.getByRole("button", { name: "Salvar" })).toHaveClass("btn", "btn-dark");
  });

  it("variant add usa .btn-pink (decisão: ações de adicionar usam magenta)", () => {
    render(<Button variant="add">Adicionar</Button>);
    expect(screen.getByRole("button", { name: "Adicionar" })).toHaveClass("btn", "btn-pink");
  });

  it("variant outline usa .btn-line", () => {
    render(<Button variant="outline">Cancelar</Button>);
    expect(screen.getByRole("button", { name: "Cancelar" })).toHaveClass("btn", "btn-line");
  });

  it("variant ghost usa .btn-ghost", () => {
    render(<Button variant="ghost">Fechar</Button>);
    expect(screen.getByRole("button", { name: "Fechar" })).toHaveClass("btn", "btn-ghost");
  });

  it("variant destructive usa .btn-destructive", () => {
    render(<Button variant="destructive">Excluir</Button>);
    expect(screen.getByRole("button", { name: "Excluir" })).toHaveClass("btn", "btn-destructive");
  });

  it("size sm usa .btn-sm", () => {
    render(<Button size="sm">x</Button>);
    expect(screen.getByRole("button", { name: "x" })).toHaveClass("btn-sm");
  });

  it("size icon usa .ibtn", () => {
    render(<Button size="icon" aria-label="ícone">*</Button>);
    expect(screen.getByRole("button", { name: "ícone" })).toHaveClass("ibtn");
  });

  it("secondary continua renderizando sem lançar (sem classe .btn-* dedicada, usa .btn base)", () => {
    render(<Button variant="secondary">Ver mais</Button>);
    expect(screen.getByRole("button", { name: "Ver mais" })).toHaveClass("btn");
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/components/ui/button.test.tsx`
Expected: FAIL — current classes are Tailwind utility strings, none of `btn`/`btn-dark`/`btn-pink`/etc. exist yet.

- [ ] **Step 3: Rewrite `buttonVariants` in `src/components/ui/button.tsx`**

Keep the `cva` structure and the exact same `variant`/`size` keys and `defaultVariants` (`src/components/ui/button.tsx:9-41`), only change the class strings each variant/size resolves to:

| `variant` | classes |
|---|---|
| `default` | `btn btn-dark` |
| `add` | `btn btn-pink` |
| `outline` | `btn btn-line` |
| `secondary` | `btn` (the bare `.btn` is already a wash-background/ink-text look — this *is* secondary) |
| `ghost` | `btn btn-ghost` |
| `destructive` | `btn btn-destructive` |
| `link` | `` (no `.btn` base — render as plain text: `text-[color:var(--magenta)] underline-offset-4 hover:underline`, Tailwind arbitrary-value utility, since the design package has no literal `.btn-link` class) |

| `size` | classes |
|---|---|
| `default`, `lg` | *(no extra class — `.btn`'s own 50px height covers both)* |
| `xs`, `sm` | `btn-sm` |
| `icon`, `icon-lg` | `ibtn` (36×36px square icon button) — **replaces** any `btn-*`/`variant` class, see below |
| `icon-xs`, `icon-sm` | `ibtn-plain` (34×34px, no background) — **replaces** any `btn-*`/`variant` class, see below |

For the four `icon*` sizes, the rendered base switches from `.btn` to `.ibtn`/`.ibtn-plain` (square icon buttons) instead of combining with the variant table above — the `.ibtn`/`.ibtn-plain` classes already carry their own background/color, so drop the `variant` class entirely whenever `size` starts with `icon` (implementer's call on the cleanest way to express that override inside `cva`, e.g. a `compoundVariants` entry matching every `variant` for each `icon*` size).

Keep the rest of the component (`Button` function, `Comp`/`Slot.Root` logic, `data-slot`/`data-variant`/`data-size` attributes) unchanged.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/components/ui/button.test.tsx`
Expected: PASS

- [ ] **Step 5: Run the full suite to confirm no existing consumer broke**

Run: `npx vitest run`
Expected: all tests pass (no existing test asserts a specific old Tailwind class on `Button`, per a check of the test suite before this task — if one does, fix that test's assertion to match the new class, don't skip it).

Run: `npm run typecheck`
Expected: no new errors (props didn't change, so no call site should need edits).

- [ ] **Step 6: Manual verification**

Run the dev server (`run` skill), open `/estilo`, screenshot the existing "Botões" section (all 6 `VARIANTS` already rendered there) — confirm visually: dark button for default, magenta for... wait, `/estilo`'s `VARIANTS` array doesn't include `"add"` (`src/app/(dev)/estilo/page.tsx:27`). Add `"add"` to that array so the magenta variant is actually visible on the style guide.

- [ ] **Step 7: Commit**

```bash
git add src/components/ui/button.tsx src/components/ui/button.test.tsx "src/app/(dev)/estilo/page.tsx"
git commit -m "feat(design-system): reconstrói Button com as classes do novo design, mesma API" \
  -m "Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

---

## Task 5: Input — rebuild with the new look, same props, no wrapper div

**Files:**
- Modify: `src/components/ui/input.tsx`
- Test: `src/components/ui/input.test.tsx`

**Interfaces:**
- Consumes: new `field-input` class (defined in this task, derived from `.input`'s visual properties — see Step 3) and tokens from Task 2 (`--line`, `--surface`, `--ink`, `--ink-3`).
- Produces: `Input` — same exported name, same props (`React.ComponentProps<"input">`), still a bare `<input>` DOM node (no wrapper), so every existing `ref`/`react-hook-form` `register()` usage keeps working unchanged.

- [ ] **Step 1: Write the failing tests**

```tsx
// src/components/ui/input.test.tsx
import { render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it } from "vitest";
import { Input } from "./input";

describe("Input", () => {
  it("renderiza um <input> nativo com a classe field-input", () => {
    render(<Input placeholder="Nome" />);
    const el = screen.getByPlaceholderText("Nome");
    expect(el.tagName).toBe("INPUT");
    expect(el).toHaveClass("field-input");
  });

  it("encaminha ref para o elemento <input> real (compat. com react-hook-form)", () => {
    const ref = createRef<HTMLInputElement>();
    render(<Input ref={ref} />);
    expect(ref.current).toBeInstanceOf(HTMLInputElement);
  });

  it("aceita onChange e value como um input nativo", () => {
    render(<Input value="x" onChange={() => {}} readOnly />);
    expect(screen.getByDisplayValue("x")).toBeInTheDocument();
  });

  it("mantém uma indicação visual de erro em aria-invalid (a classe antiga tinha aria-invalid:border-destructive)", () => {
    render(<Input aria-invalid="true" placeholder="Nome" />);
    expect(screen.getByPlaceholderText("Nome")).toHaveClass("field-input");
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/components/ui/input.test.tsx`
Expected: FAIL on the `field-input` class assertion (current class is the old Tailwind utility string).

- [ ] **Step 3: Add a `.field-input` class to `src/styles/design-system.css` and apply it**

Add, next to `.input` in `src/styles/design-system.css` (this targets a bare `<input>` directly instead of `.input`'s wrapper-`<div>`-plus-inner-`<input>` shape, so `Input` doesn't need a wrapper element):

```css
.field-input{height:50px;border-radius:15px;border:1px solid var(--line);background:var(--surface);padding:0 15px;font-size:14.5px;color:var(--ink);width:100%}
.field-input::placeholder{color:var(--ink-3)}
.field-input:focus-visible{outline:none;border-color:var(--ink-3)}
.field-input[aria-invalid="true"]{border-color:var(--orange)}
```

(Same visual values as `.input` in the design package — height 50px, radius 15px, `var(--line)` border, `var(--surface)` background, 14.5px font, `var(--ink)` text, `var(--ink-3)` placeholder/focus-border — just flattened onto one element instead of a div+input pair, for ref-forwarding compatibility. The `[aria-invalid="true"]` rule is new, not in the source package — the *current* `Input` has `aria-invalid:border-destructive`/`aria-invalid:ring-destructive/20` Tailwind states; dropping that affordance entirely would be a real, silent regression for any caller that already sets `aria-invalid`, so it's kept here with the new palette's one "attention" accent, `--orange`. Note: `--destructive` itself is *not* `var(--orange)` after Task 2's contrast correction above — it's the literal `#8A4A18` text color — but `--orange` used as this border's decorative, non-text outline is unaffected by that correction and clears WCAG 1.4.11's 3:1 non-text threshold against `--surface` on its own, so it's kept here unchanged.)

In `src/components/ui/input.tsx`, change the `className` string (`src/components/ui/input.tsx:9-11`) to `cn("field-input", className)`. Keep everything else — the function signature, `data-slot="input"`, `type`/`...props` spread — unchanged.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/components/ui/input.test.tsx`
Expected: PASS

- [ ] **Step 5: Run the full suite and typecheck**

Run: `npx vitest run`
Expected: all pass.
Run: `npm run typecheck`
Expected: no new errors.

- [ ] **Step 6: Manual verification**

Run the dev server (`run` skill), open `/estilo`'s existing "Campo" section, screenshot, confirm the input now has the new rounded/bordered look and still accepts focus/typing.

- [ ] **Step 7: Commit**

```bash
git add src/components/ui/input.tsx src/components/ui/input.test.tsx src/styles/design-system.css
git commit -m "feat(design-system): reconstrói Input com o visual novo, sem wrapper (mantém ref/compat. react-hook-form)" \
  -m "Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

---

## Task 6: Card (new component)

**Files:**
- Create: `src/components/ui/card.tsx`
- Test: `src/components/ui/card.test.tsx`
- Modify: `src/app/(dev)/estilo/page.tsx` (new "Card" section)

**Interfaces:**
- Consumes: `.card`, `.flat`, `.inset` from Task 3.
- Produces: `Card({variant?: "default" | "flat" | "inset", className?, children, ...divProps})` — a new, standalone export; nothing else in this plan or the live app imports it yet.

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/ui/card.test.tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Card } from "./card";

describe("Card", () => {
  it("variant default usa .card", () => {
    render(<Card data-testid="c">conteúdo</Card>);
    expect(screen.getByTestId("c")).toHaveClass("card");
  });

  it("variant flat usa .flat", () => {
    render(<Card data-testid="c" variant="flat">conteúdo</Card>);
    expect(screen.getByTestId("c")).toHaveClass("flat");
  });

  it("variant inset usa .inset", () => {
    render(<Card data-testid="c" variant="inset">conteúdo</Card>);
    expect(screen.getByTestId("c")).toHaveClass("inset");
  });

  it("aceita className extra", () => {
    render(<Card data-testid="c" className="mt-4">conteúdo</Card>);
    expect(screen.getByTestId("c")).toHaveClass("card", "mt-4");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/ui/card.test.tsx`
Expected: FAIL — `card.tsx` doesn't exist yet.

- [ ] **Step 3: Implement `Card` in `src/components/ui/card.tsx`**

```tsx
import * as React from "react";
import { cn } from "cn";

function Card({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & { variant?: "default" | "flat" | "inset" }) {
  const variantClass = variant === "flat" ? "flat" : variant === "inset" ? "inset" : "card";
  return <div data-slot="card" className={cn(variantClass, className)} {...props} />;
}

export { Card };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/ui/card.test.tsx`
Expected: PASS

- [ ] **Step 5: Add a demo section to `/estilo` and visually verify**

Add a "Card" `Section` rendering all three variants side by side. Run the dev server (`run` skill), screenshot, confirm the three surfaces (white bordered / wash flat / paper inset) are visually distinct.

- [ ] **Step 6: Commit**

```bash
git add src/components/ui/card.tsx src/components/ui/card.test.tsx "src/app/(dev)/estilo/page.tsx"
git commit -m "feat(design-system): novo componente Card (default/flat/inset)" \
  -m "Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

---

## Task 7: Pill and Tile (new components)

**Files:**
- Create: `src/components/ui/pill.tsx`
- Create: `src/components/ui/tile.tsx`
- Test: `src/components/ui/pill.test.tsx`
- Test: `src/components/ui/tile.test.tsx`
- Modify: `src/app/(dev)/estilo/page.tsx` (new "Pill" and "Tile" sections)

**Interfaces:**
- Consumes: `.pill`, `.pill-lilac/-rose/-peach/-butter/-mint/-sky/-line` and `.tile`, `.tile-sm/-lg`, `.t-lilac/-rose/-peach/-butter/-mint/-sky/-magenta` from Task 3.
- Produces: `Pill({tone?: "lilac"|"rose"|"peach"|"butter"|"mint"|"sky", line?: boolean, dot?: boolean, children, className?})` and `Tile({tone?: "lilac"|"rose"|"peach"|"butter"|"mint"|"sky"|"magenta", size?: "sm"|"md"|"lg", children, className?})` (`Tile` has one more tone than `Pill` — `magenta` — matching the 7 `.t-*` classes Task 3 ports vs. `Pill`'s 6 `.pill-*` tones).

- [ ] **Step 1: Write the failing tests**

```tsx
// src/components/ui/pill.test.tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Pill } from "./pill";

describe("Pill", () => {
  it("tone mint usa .pill-mint", () => {
    render(<Pill tone="mint">Concluído</Pill>);
    expect(screen.getByText("Concluído")).toHaveClass("pill", "pill-mint");
  });

  it("line usa .pill-line em vez de tone", () => {
    render(<Pill line>Rascunho</Pill>);
    expect(screen.getByText("Rascunho")).toHaveClass("pill", "pill-line");
  });

  it("dot renderiza o indicador", () => {
    render(<Pill tone="rose" dot>Novo</Pill>);
    expect(screen.getByText("Novo").querySelector(".dt")).not.toBeNull();
  });
});
```

```tsx
// src/components/ui/tile.test.tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Tile } from "./tile";

describe("Tile", () => {
  it("tone lilac usa .t-lilac (padrão)", () => {
    render(<Tile data-testid="t">*</Tile>);
    expect(screen.getByTestId("t")).toHaveClass("tile", "t-lilac");
  });

  it("size sm usa .tile-sm", () => {
    render(<Tile data-testid="t" size="sm">*</Tile>);
    expect(screen.getByTestId("t")).toHaveClass("tile-sm");
  });

  it("tone magenta usa .t-magenta", () => {
    render(<Tile data-testid="t" tone="magenta">*</Tile>);
    expect(screen.getByTestId("t")).toHaveClass("t-magenta");
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/components/ui/pill.test.tsx src/components/ui/tile.test.tsx`
Expected: FAIL — neither file exists yet.

- [ ] **Step 3: Implement `Pill` in `src/components/ui/pill.tsx`**

```tsx
import * as React from "react";
import { cn } from "cn";

type PillTone = "lilac" | "rose" | "peach" | "butter" | "mint" | "sky";

function Pill({
  tone,
  line,
  dot,
  className,
  children,
  ...props
}: React.ComponentProps<"span"> & { tone?: PillTone; line?: boolean; dot?: boolean }) {
  return (
    <span className={cn("pill", line ? "pill-line" : tone ? `pill-${tone}` : undefined, className)} {...props}>
      {dot && <i className="dt" />}
      {children}
    </span>
  );
}

export { Pill };
export type { PillTone };
```

- [ ] **Step 4: Implement `Tile` in `src/components/ui/tile.tsx`**

```tsx
import * as React from "react";
import { cn } from "cn";

type TileTone = "lilac" | "rose" | "peach" | "butter" | "mint" | "sky" | "magenta";

function Tile({
  tone = "lilac",
  size,
  className,
  children,
  ...props
}: React.ComponentProps<"span"> & { tone?: TileTone; size?: "sm" | "md" | "lg" }) {
  return (
    <span
      className={cn("tile", size === "sm" ? "tile-sm" : size === "lg" ? "tile-lg" : undefined, `t-${tone}`, className)}
      {...props}
    >
      {children}
    </span>
  );
}

export { Tile };
export type { TileTone };
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run src/components/ui/pill.test.tsx src/components/ui/tile.test.tsx`
Expected: PASS

- [ ] **Step 6: Add demo sections to `/estilo` and visually verify**

Add "Pill" (all 6 tones + a `line` example) and "Tile" (all 7 tones, all 3 sizes) sections. Run the dev server (`run` skill), screenshot, confirm each pastel tone is visually distinct and legible.

- [ ] **Step 7: Commit**

```bash
git add src/components/ui/pill.tsx src/components/ui/tile.tsx src/components/ui/pill.test.tsx src/components/ui/tile.test.tsx "src/app/(dev)/estilo/page.tsx"
git commit -m "feat(design-system): novos componentes Pill e Tile" \
  -m "Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

---

## Task 8: Av — avatar primitive (new component)

**Files:**
- Create: `src/components/ui/avatar.tsx`
- Test: `src/components/ui/avatar.test.tsx`
- Modify: `src/app/(dev)/estilo/page.tsx` (new "Av" section)

**Interfaces:**
- Consumes: `.av`, `.av-lg/-sm/-xs`, `.av-blue/-butter/-violet/-sage/-orange/-rose` from Task 3.
- Produces: `Av({tone?: "blue"|"butter"|"violet"|"sage"|"orange"|"rose", initials?: string, size?: "sm"|"md"|"lg"|"xs", className?})`. Takes `initials`/`tone` directly as props — does **not** import or read `AVATAR_PALETTE` (see Global Constraints: that's a deliberate non-migration).

- [ ] **Step 1: Write the failing tests**

```tsx
// src/components/ui/avatar.test.tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Av } from "./avatar";

describe("Av", () => {
  it("renderiza as iniciais com a classe do tone", () => {
    render(<Av tone="sage" initials="RM" />);
    expect(screen.getByText("RM")).toHaveClass("av", "av-sage");
  });

  it("size lg usa .av-lg", () => {
    render(<Av tone="blue" initials="AB" size="lg" />);
    expect(screen.getByText("AB")).toHaveClass("av-lg");
  });

  it("sem tone/initials renderiza o estado vazio tracejado", () => {
    render(<Av />);
    expect(screen.getByText("?")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/ui/avatar.test.tsx`
Expected: FAIL — `avatar.tsx` doesn't exist yet.

- [ ] **Step 3: Implement `Av` in `src/components/ui/avatar.tsx`**

```tsx
import * as React from "react";
import { cn } from "cn";

type AvTone = "blue" | "butter" | "violet" | "sage" | "orange" | "rose";

function Av({
  tone,
  initials,
  size,
  className,
  ...props
}: React.ComponentProps<"span"> & { tone?: AvTone; initials?: string; size?: "sm" | "md" | "lg" | "xs" }) {
  const sizeClass = size === "lg" ? "av-lg" : size === "sm" ? "av-sm" : size === "xs" ? "av-xs" : undefined;
  if (!tone || !initials) {
    return (
      <span
        className={cn("av", sizeClass, className)}
        style={{ background: "var(--wash)", color: "var(--ink-3)", border: "1px dashed rgba(23,19,28,.16)" }}
        {...props}
      >
        ?
      </span>
    );
  }
  return (
    <span className={cn("av", `av-${tone}`, sizeClass, className)} {...props}>
      {initials}
    </span>
  );
}

export { Av };
export type { AvTone };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/ui/avatar.test.tsx`
Expected: PASS

- [ ] **Step 5: Add a demo section to `/estilo` and visually verify**

Add an "Av" section with all 6 tones at all 4 sizes, plus one empty-state example. Run the dev server (`run` skill), screenshot, confirm.

- [ ] **Step 6: Commit**

```bash
git add src/components/ui/avatar.tsx src/components/ui/avatar.test.tsx "src/app/(dev)/estilo/page.tsx"
git commit -m "feat(design-system): novo componente Av (avatar por tone, não migra AVATAR_PALETTE)" \
  -m "Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

---

## Task 9: Wordmark (FogMark) + TabBar — shell components

**Files:**
- Modify: `src/components/brand/logo.tsx`
- Modify: `src/components/brand/logo.test.tsx`
- Create: `src/components/layout/tab-bar.tsx`
- Test: `src/components/layout/tab-bar.test.tsx`
- Modify: `src/app/(dev)/estilo/page.tsx` (update "Marca" section's expectation, add "TabBar" section)

**Interfaces:**
- Consumes: `--fog-lilac`/`--fog-rose`/`--fog-butter` (Task 2) for the mark's three circles; `.tabbar`/`.tab-item`/`.tab-ico` (Task 3) for the nav shell.
- Produces: `Logo({size, className})` — **same signature as today** (`src/components/brand/logo.tsx:5-10`), only its internal rendering changes. `TabBar({active, items, onNavigate?})` — new export, **not wired into `PRIMARY_NAV`/`BottomNav`/any layout** (see Global Constraints).

- [ ] **Step 1: Update the failing test for `Logo`**

Replace `src/components/brand/logo.test.tsx`'s assertion (it currently expects `textContent` to be `"morano."` with a trailing dot — the new wordmark has no dot):

```tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Logo } from "./logo";

describe("Logo", () => {
  it("expõe MORANO como imagem com o texto morano e a marca de névoa", () => {
    render(<Logo />);
    const logo = screen.getByRole("img", { name: "MORANO" });
    expect(logo).toBeInTheDocument();
    expect(logo.textContent).toContain("morano");
    expect(logo.querySelectorAll("i").length).toBe(3); // os 3 círculos da FogMark
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/brand/logo.test.tsx`
Expected: FAIL — current render has no `<i>` circles and textContent is `"morano."` (with dot, no "3 circles" count).

- [ ] **Step 3: Rewrite `Logo` in `src/components/brand/logo.tsx`**

Keep the exact same exported function signature (`Logo({ size = "md", className }: { size?: keyof typeof SIZES; className?: string })`) and the `role="img" aria-label="MORANO"` wrapper. Replace the internal rendering with the FogMark (three overlapping circles, `mix-blend-mode: multiply`, pastel fog tones) plus the wordmark text in Bricolage Grotesque, no trailing dot — port the shape from `design.versao final/ui.jsx:10-30`'s `FogMark`/`Wordmark` functions, adapted to this project's existing `SIZES = { sm: 18, md: 22, lg: 40 }` scale (the FogMark's own size is `size * 1.25`, per the source):

```tsx
import { cn } from "@/lib/utils";

const SIZES = { sm: 18, md: 22, lg: 40 } as const;

export function Logo({
  size = "md",
  className,
}: {
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const px = SIZES[size];
  const markSize = px * 1.25;
  return (
    <span
      role="img"
      aria-label="MORANO"
      className={cn("inline-flex items-center gap-[7px]", className)}
    >
      <span style={{ position: "relative", width: markSize, height: markSize, display: "block", flexShrink: 0 }}>
        <i style={{ position: "absolute", left: 0, top: markSize * 0.12, width: markSize * 0.62, height: markSize * 0.62, borderRadius: "50%", background: "var(--fog-lilac)", mixBlendMode: "multiply" }} />
        <i style={{ position: "absolute", left: markSize * 0.2, top: markSize * 0.3, width: markSize * 0.66, height: markSize * 0.66, borderRadius: "50%", background: "var(--fog-rose)", mixBlendMode: "multiply" }} />
        <i style={{ position: "absolute", left: markSize * 0.42, top: markSize * 0.04, width: markSize * 0.58, height: markSize * 0.58, borderRadius: "50%", background: "var(--fog-butter)", mixBlendMode: "multiply" }} />
      </span>
      <span
        style={{
          fontFamily: "var(--font-display)",
          fontWeight: 600,
          fontSize: px,
          letterSpacing: "-.055em",
          lineHeight: 1,
          color: "var(--ink)",
        }}
      >
        morano
      </span>
    </span>
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/brand/logo.test.tsx`
Expected: PASS

- [ ] **Step 5: Write the failing test for `TabBar`**

```tsx
// src/components/layout/tab-bar.test.tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TabBar } from "./tab-bar";

const ITEMS = [
  { id: "home", label: "Início" },
  { id: "rotina", label: "Rotina" },
  { id: "compras", label: "Compras" },
  { id: "casa", label: "Casa" },
  { id: "perfil", label: "Perfil" },
] as const;

describe("TabBar", () => {
  it("renderiza os 5 itens recebidos", () => {
    render(<TabBar active="home" items={ITEMS} />);
    for (const item of ITEMS) expect(screen.getByText(item.label)).toBeInTheDocument();
  });

  it("marca o item ativo com data-on=1", () => {
    render(<TabBar active="rotina" items={ITEMS} />);
    const activeButton = screen.getByText("Rotina").closest("button");
    expect(activeButton).toHaveAttribute("data-on", "1");
    const inactiveButton = screen.getByText("Início").closest("button");
    expect(inactiveButton).toHaveAttribute("data-on", "0");
  });

  it("chama onNavigate com o id do item clicado", async () => {
    let clicked: string | null = null;
    render(<TabBar active="home" items={ITEMS} onNavigate={(id) => (clicked = id)} />);
    await userEvent.setup().click(screen.getByText("Casa"));
    expect(clicked).toBe("casa");
  });
});
```

- [ ] **Step 6: Run test to verify it fails**

Run: `npx vitest run src/components/layout/tab-bar.test.tsx`
Expected: FAIL — `tab-bar.tsx` doesn't exist yet.

- [ ] **Step 7: Implement `TabBar` in `src/components/layout/tab-bar.tsx`**

Takes `items` as a prop (does **not** hardcode the 5-tab Início/Rotina/Compras/Casa/Perfil list itself, and does **not** import `PRIMARY_NAV`) so this component stays decoupled from the live nav it isn't wired into yet:

```tsx
"use client";

type TabBarItem = { id: string; label: string; icon?: React.ReactNode };

export function TabBar({
  active,
  items,
  onNavigate,
}: {
  active: string;
  items: readonly TabBarItem[];
  onNavigate?: (id: string) => void;
}) {
  return (
    <div className="tabbar">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className="tab-item"
          data-on={active === item.id ? "1" : "0"}
          onClick={() => onNavigate?.(item.id)}
        >
          {item.icon && <span className="tab-ico">{item.icon}</span>}
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 8: Run test to verify it passes**

Run: `npx vitest run src/components/layout/tab-bar.test.tsx`
Expected: PASS

- [ ] **Step 9: Run the full suite and typecheck**

Run: `npx vitest run`
Expected: all pass (confirms `Logo`'s unchanged signature didn't break `(auth)`/`(public)`/onboarding layouts, `app-header.tsx`, `sidebar.tsx`, which all call `<Logo size="..." />` with no other props).
Run: `npm run typecheck`
Expected: no new errors.

- [ ] **Step 10: Manual verification**

Run the dev server (`run` skill). Open every page that renders `Logo` (`/entrar`, `/`, `/onboarding`, any `(app)` page for the header) and confirm the new fog-circle mark renders correctly at each of the three sizes used in practice. Then add a "TabBar" demo section to `/estilo` (passing the same 5-item array manually, not from `PRIMARY_NAV`) and screenshot it — this is the only place `TabBar` renders in this plan.

- [ ] **Step 11: Commit**

```bash
git add src/components/brand/logo.tsx src/components/brand/logo.test.tsx src/components/layout/tab-bar.tsx src/components/layout/tab-bar.test.tsx "src/app/(dev)/estilo/page.tsx"
git commit -m "feat(design-system): Wordmark em névoa (FogMark) e novo componente TabBar (ainda não ligado à nav)" \
  -m "Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

---

## Task 10: Sheet (new component, Radix-based bottom sheet)

**Files:**
- Create: `src/components/ui/sheet.tsx`
- Test: `src/components/ui/sheet.test.tsx`
- Modify: `src/app/(dev)/estilo/page.tsx` (new "Sheet" section, client-side trigger)

**Interfaces:**
- Consumes: `.ov`, `.sheet`, `.grab` from Task 3; `radix-ui`'s `Dialog` primitive (already a project dependency, same package `AlertDialog` in `src/components/ui/alert-dialog.tsx` already imports from).
- Produces: `Sheet`, `SheetTrigger`, `SheetContent`, `SheetClose` — new exports, nothing else in this plan consumes them.

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/ui/sheet.test.tsx
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Sheet, SheetContent, SheetTrigger } from "./sheet";

describe("Sheet", () => {
  it("abre o conteúdo ao clicar no trigger", async () => {
    render(
      <Sheet>
        <SheetTrigger>Abrir</SheetTrigger>
        <SheetContent>Conteúdo da folha</SheetContent>
      </Sheet>,
    );
    expect(screen.queryByText("Conteúdo da folha")).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByText("Abrir"));
    expect(screen.getByText("Conteúdo da folha")).toBeInTheDocument();
  });

  it("o conteúdo aberto usa a classe sheet", async () => {
    render(
      <Sheet>
        <SheetTrigger>Abrir</SheetTrigger>
        <SheetContent data-testid="painel">Conteúdo</SheetContent>
      </Sheet>,
    );
    await userEvent.setup().click(screen.getByText("Abrir"));
    expect(screen.getByTestId("painel")).toHaveClass("sheet");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/ui/sheet.test.tsx`
Expected: FAIL — `sheet.tsx` doesn't exist yet.

- [ ] **Step 3: Implement `Sheet` in `src/components/ui/sheet.tsx`**

Wrap Radix's `Dialog` primitive (same `radix-ui` import style as `AlertDialog`, `src/components/ui/alert-dialog.tsx:5`), styling `Dialog.Overlay` with `.ov` and `Dialog.Content` with `.sheet` + a `.grab` handle, matching `design.versao final/ui.jsx:232-242`'s `Sheet` shape:

```tsx
"use client";

import * as React from "react";
import { cn } from "cn";
import { Dialog as DialogPrimitive } from "radix-ui";

function Sheet(props: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="sheet" {...props} />;
}

function SheetTrigger(props: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose(props: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetContent({
  className,
  children,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="ov" />
      <DialogPrimitive.Content data-slot="sheet-content" className={cn("sheet", className)} {...props}>
        <div className="grab" />
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export { Sheet, SheetTrigger, SheetClose, SheetContent };
```

(`DialogPrimitive.Content` needs `DialogPrimitive.Title`/a labelled-by association for a11y in real usage — out of scope for this generic primitive; whichever future screen-frente adopts `Sheet` for a real bottom sheet adds its own `Dialog.Title` inside `SheetContent`'s children, same as any Radix dialog consumer does today.)

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/ui/sheet.test.tsx`
Expected: PASS

- [ ] **Step 5: Run the full suite and typecheck**

Run: `npx vitest run`
Run: `npm run typecheck`
Expected: both clean.

- [ ] **Step 6: Manual verification**

Add a "Sheet" section to `/estilo` with a button that opens a `Sheet`/`SheetContent` with some placeholder text and a close button. Run the dev server (`run` skill), click it, screenshot the open state — confirm it slides up from the bottom with the grab handle, not centered like a modal.

- [ ] **Step 7: Commit**

```bash
git add src/components/ui/sheet.tsx src/components/ui/sheet.test.tsx "src/app/(dev)/estilo/page.tsx"
git commit -m "feat(design-system): novo componente Sheet (bottom sheet via Radix Dialog)" \
  -m "Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

---

## Task 11: TabLoader (new, unwired shimmer skeleton)

**Files:**
- Create: `src/components/ui/tab-loader.tsx`
- Test: `src/components/ui/tab-loader.test.tsx`
- Modify: `src/app/(dev)/estilo/page.tsx` (new "TabLoader" section)

**Interfaces:**
- Consumes: `.tabload`, `.tl-bar`, `.sk` from Task 3.
- Produces: `TabLoader({label})` — new export, **not wired into any route/`loading.tsx`/Suspense boundary** (see Global Constraints — the project already has `src/components/loading/loading-screen.tsx` for that, and reconciling the two is a future frente's decision).

- [ ] **Step 1: Write the failing test**

```tsx
// src/components/ui/tab-loader.test.tsx
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TabLoader } from "./tab-loader";

describe("TabLoader", () => {
  it("renderiza a barra de progresso e a mensagem com o label", () => {
    const { container } = render(<TabLoader label="compras" />);
    expect(container.querySelector(".tl-bar")).not.toBeNull();
    expect(screen.getByText("abrindo compras…")).toBeInTheDocument();
  });

  it("renderiza os blocos de esqueleto shimmer", () => {
    const { container } = render(<TabLoader label="rotina" />);
    expect(container.querySelectorAll(".sk").length).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/components/ui/tab-loader.test.tsx`
Expected: FAIL — `tab-loader.tsx` doesn't exist yet.

- [ ] **Step 3: Implement `TabLoader` in `src/components/ui/tab-loader.tsx`**

Port the shape from `design.versao final/ui.jsx:91-108`:

```tsx
function TabLoader({ label }: { label: string }) {
  return (
    <div className="tabload">
      <div className="tl-bar">
        <i />
      </div>
      <div className="sk" style={{ height: 10, width: 84, marginBottom: 9 }} />
      <div className="sk" style={{ height: 26, width: 190, marginBottom: 20, borderRadius: 8 }} />
      <div className="row g8" style={{ marginBottom: 14 }}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="sk" style={{ height: 58, flex: 1, borderRadius: 14, animationDelay: `${i * 0.12}s` }} />
        ))}
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className="sk" style={{ height: 62, borderRadius: 16, marginBottom: 9, animationDelay: `${i * 0.1}s` }} />
      ))}
      <p className="tiny" style={{ marginTop: 14 }}>abrindo {label}…</p>
    </div>
  );
}

export { TabLoader };
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/components/ui/tab-loader.test.tsx`
Expected: PASS

- [ ] **Step 5: Manual verification**

Add a "TabLoader" section to `/estilo` (inside a fixed-height bordered box, since `.tabload` is `position:absolute;inset:0` — give its wrapper `position: relative` so it doesn't take over the whole page). Run the dev server (`run` skill), screenshot, confirm the shimmer animation runs and the staggered skeleton blocks render.

- [ ] **Step 6: Commit**

```bash
git add src/components/ui/tab-loader.tsx src/components/ui/tab-loader.test.tsx "src/app/(dev)/estilo/page.tsx"
git commit -m "feat(design-system): novo componente TabLoader (shimmer, não ligado a rotas)" \
  -m "Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```

---

## Task 12: Rewrite `design/DESIGN.md`

**Files:**
- Modify: `design/DESIGN.md`

**Interfaces:**
- Consumes: the final state of every token/component decision from Tasks 1–11 (this task is last on purpose — it documents what actually shipped, not what the spec proposed).

- [ ] **Step 1: Rewrite the foundational sections (Princípios/Tipografia/Cores/Forma e espaçamento/Ícones) at the top of `design/DESIGN.md`**

Replace the current brown/amber DM-Sans description (`design/DESIGN.md:1-57`) with the new tokens: the fog pastel palette and ink/surface/wash neutrals (Task 2's table), the four fonts and the type scale (Task 1 + spec's scale table — display 34/600, h1 30/600, h2 23/600, t 14.5/600, body 14/1.52, tiny 11/500, eyebrow 10/700 uppercase), the `--r-*`/`--pad`/`--gap`/`--row` spacing/radius scale (Task 2), and the icon rule **as actually scoped in this plan**: bare Lucide icons stay traço-só/stroke 1.75 (unchanged, per project memory) outside of `Tile`, which is the one place "com massa" (pastel fill + 1.7–1.95px ink stroke) actually ships in this frente — don't claim a global icon-system swap that didn't happen.

- [ ] **Step 2: Add a short "Fundação do rebrand — o que já existe" note**

State plainly, so a future reader (or future frente) doesn't have to reverse-engineer it from git history: `TabBar` and `Logo`'s new mark exist as components but `TabBar` is not wired into the live nav yet (`/manutencao` still has its own tab, per the spec's Anti-goals); `Sheet`/`Card`/`Pill`/`Tile`/`Av`/`TabLoader` exist and are demoed on `/estilo` but are not used by any real screen yet; `Toast`/`Modal` were not rebuilt because the existing `sonner`/`AlertDialog` already re-themed automatically; ações de "adicionar" use `--magenta` instead of a 6th accent color.

- [ ] **Step 3: Leave every screen-specific section untouched**

Don't edit the "Telas" (1–4), "Componentes reutilizáveis", "Dados e comportamento", "Tela Casa", "Conta × Casa", "Compras: lista compartilhada", "Card 'Olá' do Início", or "Seção de detalhes expansível" sections (`design/DESIGN.md:59-116`) — none of them were redesigned by this plan (Non-goals), and they still describe the live screens accurately.

- [ ] **Step 4: Commit**

```bash
git add design/DESIGN.md
git commit -m "docs(design-system): atualiza DESIGN.md com os tokens e componentes da Frente 0" \
  -m "Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>"
```
