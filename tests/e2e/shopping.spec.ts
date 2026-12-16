/**
 * Validação funcional — Compras (segmentos Listas e Mercado, gaveta "Novo item")
 * 8 cenários cobrindo o fluxo principal da lista de compras.
 *
 * Em /compras: a aba Listas traz as listas inteligentes; a aba Mercado traz os itens
 * (pendentes e comprados). Itens novos entram pela gaveta do botão "+" (Adicionar item),
 * que continua aberta depois de cada item.
 */
import { expect, test, type Locator, type Page } from "@playwright/test";
import { ensureConfirmedUser } from "./helpers/admin";

const PASSWORD = "Morano123";

function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@morano.test`;
}

async function signIn(page: Page, email: string, password: string) {
  await page.context().clearCookies();
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

async function completeOnboarding(page: Page) {
  await expect(page).toHaveURL(/\/onboarding\/residencia$/, { timeout: 15_000 });
  await page.getByLabel("Nome da residência").fill("Casa Compras E2E");
  await page.getByLabel("Tipo de imóvel").selectOption("apartamento");
  await page.getByLabel("Situação do imóvel").selectOption("proprio");
  await page.getByLabel("Composição do lar").selectOption("sozinho");
  await page.getByLabel("Número de moradores").fill("1");
  await page.getByRole("button", { name: "Continuar" }).click();

  await expect(page).toHaveURL(/\/onboarding\/comodos$/);
  const salaButton = page.getByRole("button", { name: "Sala", exact: true });
  if ((await salaButton.getAttribute("aria-pressed")) !== "true") {
    await salaButton.click();
  }
  await page.getByRole("button", { name: "Continuar" }).click();

  await expect(page).toHaveURL(/\/onboarding\/rotina$/);
  await page.getByRole("button", { name: "Equilibrada" }).click();
  await page.getByRole("button", { name: "Ver sugestões" }).click();

  await expect(page).toHaveURL(/\/onboarding\/revisao$/);
  await page.getByRole("button", { name: "Aprovar rotina" }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: 20_000 });
}

/** Abre a aba Mercado, onde ficam os itens pendentes e comprados. */
async function showMercado(page: Page) {
  const mercado = page.getByRole("button", { name: "Mercado" });
  if ((await mercado.getAttribute("aria-pressed")) !== "true") await mercado.click();
  return page.getByTestId("compras-mercado");
}

/** Adiciona um item pela gaveta, fecha a gaveta e confere que ele apareceu no Mercado. */
async function addItem(page: Page, name: string) {
  await page.getByRole("button", { name: "Adicionar item" }).click();
  await page.getByLabel("Nome do produto", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Adicionar à lista" }).click();
  // A gaveta fica aberta e limpa, pronta para o próximo item.
  await expect(page.getByLabel("Nome do produto", { exact: true })).toHaveValue("", { timeout: 10_000 });
  await page.keyboard.press("Escape");
  const mercado = await showMercado(page);
  await expect(mercado.getByText(name, { exact: true })).toBeVisible({ timeout: 10_000 });
  return mercado;
}

/** A linha do item dentro do Mercado. */
function rowOf(mercado: Locator, name: string) {
  return mercado.getByTestId("shopping-item-row").filter({ hasText: name });
}

async function newUser(page: Page, prefix: string) {
  const email = uniqueEmail(prefix);
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);
}

// ---------------------------------------------------------------------------
// 1. Adicionar item simples
// ---------------------------------------------------------------------------
test("1. adicionar item simples aparece como pendente no Mercado", async ({ page }) => {
  await newUser(page, "cmp-1-add");

  await page.goto("/compras");
  const name = `Item ${Date.now()}`;
  const mercado = await addItem(page, name);

  await expect(mercado.getByText("1 pendente")).toBeVisible();
  await expect(rowOf(mercado, name).getByRole("button", { name: "Marcar como comprado" })).toBeVisible();
});

// ---------------------------------------------------------------------------
// 2. Autocomplete do catálogo preenche o campo
// ---------------------------------------------------------------------------
test("2. autocomplete preenche o campo ao selecionar sugestão", async ({ page }) => {
  await newUser(page, "cmp-2-autocomplete");

  await page.goto("/compras");
  await page.getByRole("button", { name: "Adicionar item" }).click();
  const input = page.getByLabel("Nome do produto", { exact: true });
  await input.fill("arr");

  const options = page.getByRole("listbox").getByRole("option");
  await expect(options.first()).toBeVisible({ timeout: 5_000 });
  const suggested = (await options.first().innerText()).trim();
  await options.first().click();

  // O campo fica com o nome da sugestão escolhida.
  await expect(input).not.toHaveValue("arr");
  const val = await input.inputValue();
  expect(val.length).toBeGreaterThan(0);
  expect(suggested).toContain(val);
});

// ---------------------------------------------------------------------------
// 3. Marcar item como comprado
// ---------------------------------------------------------------------------
test("3. marcar item como comprado move para Comprados", async ({ page }) => {
  await newUser(page, "cmp-3-toggle");

  await page.goto("/compras");
  const name = `Comprar ${Date.now()}`;
  const mercado = await addItem(page, name);

  await rowOf(mercado, name).getByRole("button", { name: "Marcar como comprado" }).click();

  await expect(mercado.getByRole("heading", { name: /Comprados \(1\)/ })).toBeVisible({ timeout: 10_000 });
  await expect(rowOf(mercado, name).getByRole("button", { name: "Desmarcar como comprado" })).toBeVisible();
});

// ---------------------------------------------------------------------------
// 4. Desmarcar item comprado volta para pendente
// ---------------------------------------------------------------------------
test("4. desmarcar item comprado volta para pendente", async ({ page }) => {
  await newUser(page, "cmp-4-uncheck");

  await page.goto("/compras");
  const name = `Desmarcar ${Date.now()}`;
  const mercado = await addItem(page, name);

  await rowOf(mercado, name).getByRole("button", { name: "Marcar como comprado" }).click();
  await expect(mercado.getByRole("heading", { name: /Comprados \(1\)/ })).toBeVisible({ timeout: 10_000 });

  await rowOf(mercado, name).getByRole("button", { name: "Desmarcar como comprado" }).click();

  await expect(mercado.getByRole("heading", { name: /Comprados/ })).toHaveCount(0, { timeout: 10_000 });
  await expect(mercado.getByText("1 pendente")).toBeVisible();
  await expect(rowOf(mercado, name).getByRole("button", { name: "Marcar como comprado" })).toBeVisible();
});

// ---------------------------------------------------------------------------
// 5. Editar nome do item
// ---------------------------------------------------------------------------
test("5. editar item atualiza o nome na lista", async ({ page }) => {
  await newUser(page, "cmp-5-edit");

  await page.goto("/compras");
  const name = `Editar ${Date.now()}`;
  const newName = `Editado ${Date.now()}`;
  const mercado = await addItem(page, name);

  await rowOf(mercado, name).getByRole("button", { name: "Mais opções" }).click();
  await page.getByRole("menuitem", { name: "Editar" }).click();

  // A linha vira formulário de edição (o nome passa a ser valor do campo, não texto).
  const nameInput = mercado.locator("input[name='name']");
  await expect(nameInput).toBeVisible();
  await nameInput.clear();
  await nameInput.fill(newName);
  await mercado.getByRole("button", { name: "Salvar" }).click();

  await expect(mercado.getByText(newName, { exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(mercado.getByText(name, { exact: true })).toHaveCount(0);
});

// ---------------------------------------------------------------------------
// 6. Deletar item com confirmação
// ---------------------------------------------------------------------------
test("6. excluir item remove da lista", async ({ page }) => {
  await newUser(page, "cmp-6-delete");

  await page.goto("/compras");
  const name = `Excluir ${Date.now()}`;
  const mercado = await addItem(page, name);

  await rowOf(mercado, name).getByRole("button", { name: "Mais opções" }).click();
  await page.getByRole("menuitem", { name: "Excluir" }).click();

  // Confirma no diálogo
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir" }).click();

  await expect(mercado.getByText(name, { exact: true })).toHaveCount(0, { timeout: 10_000 });
});

// ---------------------------------------------------------------------------
// 7. Criar lista nomeada
// ---------------------------------------------------------------------------
test("7. criar lista nomeada aparece em Listas inteligentes", async ({ page }) => {
  await newUser(page, "cmp-7-list");

  await page.goto("/compras");
  const listName = `Lista ${Date.now()}`;

  await page.getByRole("button", { name: "Nova lista" }).click();
  await page.getByLabel("Nome da nova lista").fill(listName);
  await page.getByRole("button", { name: "Criar lista", exact: true }).click();

  const card = page.locator("details", { hasText: listName }).first();
  await expect(card).toBeVisible({ timeout: 10_000 });
  await expect(card.getByText("0 itens")).toBeVisible();
});

// ---------------------------------------------------------------------------
// 8. Adicionar item a uma lista nomeada
// ---------------------------------------------------------------------------
test("8. adicionar item a lista nomeada aparece na lista", async ({ page }) => {
  await newUser(page, "cmp-8-listitem");

  await page.goto("/compras");
  const listName = `Lista Item ${Date.now()}`;
  const itemName = `Item Lista ${Date.now()}`;

  await page.getByRole("button", { name: "Nova lista" }).click();
  await page.getByLabel("Nome da nova lista").fill(listName);
  await page.getByRole("button", { name: "Criar lista", exact: true }).click();

  const card = page.locator("details", { hasText: listName }).first();
  await expect(card).toBeVisible({ timeout: 10_000 });
  if (!(await card.evaluate((el) => (el as HTMLDetailsElement).open))) await card.locator("summary").click();

  await card.getByLabel("Nome do item").fill(itemName);
  await card.getByRole("button", { name: "Adicionar", exact: true }).click();

  await expect(card.getByText(itemName, { exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(card.getByText("1 item", { exact: true })).toBeVisible();
});
