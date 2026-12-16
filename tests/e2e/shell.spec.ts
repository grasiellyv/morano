import { expect, test } from "@playwright/test";

const LABELS = ["Início", "Rotina", "Compras", "Casa", "Perfil"];
const ROUTES = ["/inicio", "/rotina", "/casa", "/manutencao", "/compras", "/perfil"];

// O tour do assistente abre por cima do Início na primeira visita e bloquearia cliques e foco.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("assistant-tour-seen", "1"));
});

test("root redirects to /inicio when logged in", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/inicio$/);
});

test("mobile: bottom nav shows 5 items and marks the active one", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile");
  await page.goto("/inicio");
  const nav = page.getByRole("navigation", { name: "Navegação principal" });
  const buttons = nav.getByRole("button");
  await expect(buttons).toHaveCount(5);
  await expect(buttons).toHaveText(LABELS);
  await nav.getByRole("button", { name: "Rotina" }).click();
  await expect(page).toHaveURL(/\/rotina$/);
  await expect(page.getByRole("heading", { level: 1, name: "Rotina" })).toBeVisible();
  await expect(nav.getByRole("button", { name: "Rotina" })).toHaveAttribute("aria-current", "page");
});

test("mobile: avatar abre Minha conta (único ponto de entrada)", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile");
  await page.goto("/inicio");
  await expect(page.getByRole("link", { name: "Configurações" })).toHaveCount(0); // sem engrenagem
  await page.getByRole("link", { name: "Minha conta" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Minha conta" })).toBeVisible();
});

test("desktop: sidebar shows nav and settings", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop");
  await page.goto("/inicio");
  await expect(page.getByRole("navigation", { name: "Navegação principal" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Minha conta" }).first()).toBeVisible();
});

test("/configuracoes antiga redireciona para Minha conta", async ({ page }) => {
  await page.goto("/configuracoes");
  await expect(page).toHaveURL(/\/perfil$/);
  await expect(page.getByRole("heading", { level: 1, name: "Minha conta" })).toBeVisible();
});

test("no horizontal scroll at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const route of ROUTES) {
    await page.goto(route);
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, route).toBeLessThanOrEqual(320);
  }
  await page.goto("/inicio");
  const nav = page.getByRole("navigation", { name: "Navegação principal" });
  for (const label of LABELS) {
    const link = nav.getByRole("button", { name: label });
    const text = link.getByText(label, { exact: true });
    const linkBox = await link.boundingBox();
    const textBox = await text.boundingBox();
    expect(linkBox, label).not.toBeNull();
    expect(textBox, label).not.toBeNull();
    expect(textBox!.x, label).toBeGreaterThanOrEqual(linkBox!.x - 0.1);
    expect(textBox!.x + textBox!.width, label).toBeLessThanOrEqual(
      linkBox!.x + linkBox!.width + 0.1,
    );
  }
});

test("desktop: sidebar marks the active link", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop");
  await page.goto("/rotina");
  const nav = page.getByRole("navigation", { name: "Navegação principal" });
  await expect(nav.getByRole("link", { name: "Rotina" })).toHaveAttribute("aria-current", "page");
});

test("viewport meta has viewport-fit=cover", async ({ page }) => {
  await page.goto("/inicio");
  const content = await page.locator("meta[name=viewport]").getAttribute("content");
  expect(content).toContain("viewport-fit=cover");
});

test("focus ring visible on nav link", async ({ page }) => {
  await page.goto("/inicio");
  const nav = page.getByRole("navigation", { name: "Navegação principal" });
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press("Tab");
    const inNav = await page.evaluate(
      () => !!document.activeElement?.closest('nav[aria-label="Navegação principal"]'),
    );
    if (inNav) break;
  }
  // No mobile (TabBar) o item é um <button>; no desktop (Sidebar) é um <a> — aceita ambos.
  await expect(nav.locator("a:focus, button:focus")).toHaveCount(1);
  const focused = nav.locator("a:focus, button:focus");
  const style = await focused.evaluate((el) => {
    const s = getComputedStyle(el);
    return { boxShadow: s.boxShadow, outlineStyle: s.outlineStyle };
  });
  // O indicador de foco pode ser anel (box-shadow) ou contorno (outline); precisa haver um dos dois.
  const hasRing = /rgba?\((?!\s*0,\s*0,\s*0,\s*0\))/.test(style.boxShadow);
  expect(hasRing || style.outlineStyle !== "none", JSON.stringify(style)).toBe(true);
});

test("/estilo shows DEMONSTRAÇÃO badge in dev", async ({ page }) => {
  await page.goto("/estilo");
  await expect(page.getByText("DEMONSTRAÇÃO").first()).toBeVisible();
});

test("skip link is the first focusable element and jumps to main content", async ({ page }) => {
  await page.goto("/inicio");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Pular para o conteúdo" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#conteudo$/);
  await expect(page.locator("main#conteudo")).toBeFocused();
});

test("authenticated user is not bounced to /entrar", async ({ page }) => {
  await page.goto("/inicio");
  await expect(page).toHaveURL(/\/inicio$/);
  await expect(page.getByRole("region", { name: "Avisos" })).toBeVisible();
});
