/**
 * Várias casas: quem é membro de duas troca pelo cabeçalho do Início, e os dados acompanham.
 */
import { expect, test, type Page } from "@playwright/test";
import { createTestAdminClient, ensureConfirmedUser } from "./helpers/admin";

const PASSWORD = "Morano123";
const uniqueEmail = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@morano.test`;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("assistant-tour-seen", "1"));
});

async function signInAndOnboard(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/onboarding\/residencia$/, { timeout: 15_000 });
  await page.getByLabel("Nome da residência").fill("Apartamento E2E");
  await page.getByLabel("Tipo de imóvel").selectOption("apartamento");
  await page.getByLabel("Situação do imóvel").selectOption("proprio");
  await page.getByLabel("Composição do lar").selectOption("sozinho");
  await page.getByLabel("Número de moradores").fill("1");
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page).toHaveURL(/\/onboarding\/comodos$/);
  const sala = page.getByRole("button", { name: "Sala", exact: true });
  if ((await sala.getAttribute("aria-pressed")) !== "true") await sala.click();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page).toHaveURL(/\/onboarding\/rotina$/);
  await page.getByRole("button", { name: "Equilibrada" }).click();
  await page.getByRole("button", { name: "Ver sugestões" }).click();
  await expect(page).toHaveURL(/\/onboarding\/revisao$/);
  await page.getByRole("button", { name: "Aprovar rotina" }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: 20_000 });
}

async function findUserId(email: string) {
  const admin = createTestAdminClient();
  for (let pg = 1; pg < 30; pg++) {
    const { data, error } = await admin.auth.admin.listUsers({ page: pg, perPage: 200 });
    if (error) throw error;
    const found = data.users.find((u) => u.email === email);
    if (found) return found.id;
    if (data.users.length < 200) break;
  }
  throw new Error(`Usuário não encontrado: ${email}`);
}

/** Cria uma casa de outra pessoa, com um item de compras, e põe o usuário nela como morador. */
async function seedSecondHome(memberEmail: string, itemName: string) {
  const admin = createTestAdminClient();
  const ownerEmail = uniqueEmail("troca-dono");
  await ensureConfirmedUser(ownerEmail, PASSWORD);
  const ownerId = await findUserId(ownerEmail);
  const memberId = await findUserId(memberEmail);

  const { data: home, error } = await admin
    .from("homes")
    .insert({ name: "Casa da praia E2E", created_by: ownerId })
    .select("id")
    .single();
  if (error) throw error;
  const { error: memberError } = await admin
    .from("home_members")
    .insert({ home_id: home.id, user_id: memberId, role: "member" });
  if (memberError) throw memberError;
  const { error: itemError } = await admin
    .from("shopping_items")
    .insert({ home_id: home.id, name: itemName, mission: "abastecimento" });
  if (itemError) throw itemError;
}

async function itemsInMercado(page: Page) {
  await page.goto("/compras");
  const mercado = page.getByRole("button", { name: "Mercado" });
  if ((await mercado.getAttribute("aria-pressed")) !== "true") await mercado.click();
  return page.getByTestId("compras-mercado");
}

test("com uma casa só não há seletor; com duas, a troca muda a casa e as compras", async ({ page }) => {
  test.setTimeout(120_000);
  const email = uniqueEmail("troca");
  await ensureConfirmedUser(email, PASSWORD);
  await signInAndOnboard(page, email);

  await expect(page.getByText("Apartamento E2E")).toBeVisible();
  await expect(page.getByRole("button", { name: /Trocar de casa/ })).toHaveCount(0);

  const item = `Protetor solar ${Date.now()}`;
  await seedSecondHome(email, item);

  await expect((await itemsInMercado(page)).getByText(item)).toHaveCount(0);

  await page.goto("/inicio");
  await page.getByRole("button", { name: "Casa atual: Apartamento E2E. Trocar de casa" }).click();
  await page.getByRole("button", { name: /Casa da praia E2E/ }).click();
  await expect(page.getByRole("button", { name: "Casa atual: Casa da praia E2E. Trocar de casa" })).toBeVisible({ timeout: 20_000 });

  await expect((await itemsInMercado(page)).getByText(item)).toBeVisible();

  await page.goto("/inicio");
  await page.getByRole("button", { name: "Casa atual: Casa da praia E2E. Trocar de casa" }).click();
  await page.getByRole("button", { name: /Apartamento E2E/ }).click();
  await expect(page.getByRole("button", { name: "Casa atual: Apartamento E2E. Trocar de casa" })).toBeVisible({ timeout: 20_000 });

  await expect((await itemsInMercado(page)).getByText(item)).toHaveCount(0);
});
