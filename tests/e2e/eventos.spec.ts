/**
 * Validação funcional — Eventos
 * 6 cenários cobrindo criação, edição, exclusão e validação de eventos em /rotina.
 */
import { expect, test, type Page } from "@playwright/test";
import { ensureConfirmedUser } from "./helpers/admin";

const PASSWORD = "Morano123";

function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@morano.test`;
}

/** Data local em YYYY-MM-DD (`toISOString` daria o dia seguinte depois das 21h em Brasília). */
function dateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString("en-CA");
}

function today(): string {
  return dateOffset(0);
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
  await page.getByLabel("Nome da residência").fill("Casa Eventos E2E");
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

/** Abre o formulário de novo compromisso pelo menu de criação da rotina. */
async function openCreateForm(page: Page) {
  await page.getByRole("button", { name: "Criar tarefa ou compromisso" }).click();
  await page.getByRole("menuitem", { name: /Novo compromisso/ }).click();
  await expect(page.getByRole("heading", { name: "Novo compromisso" })).toBeVisible({
    timeout: 5_000,
  });
}

/** Clica no chip do evento na rotina e espera o formulário de edição. */
async function openEditForm(page: Page, title: string) {
  await page.getByRole("button", { name: new RegExp(title) }).click();
  await expect(page.getByRole("heading", { name: "Editar compromisso" })).toBeVisible({
    timeout: 5_000,
  });
}

// ---------------------------------------------------------------------------
// 1. Criar evento simples — chip aparece na rotina
// ---------------------------------------------------------------------------
test("1. criar evento simples aparece como chip na rotina", async ({ page }) => {
  const email = uniqueEmail("evt-1-create");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.goto("/rotina");
  await openCreateForm(page);

  const title = `Aniversário ${Date.now()}`;
  await page.getByLabel("Nome", { exact: true }).fill(title);
  await page.getByLabel("Data de início").fill(today());
  await page.getByRole("button", { name: "Criar evento" }).click();

  // Chip com o título deve aparecer na seção de eventos
  await expect(page.getByText(title)).toBeVisible({ timeout: 10_000 });
});

// ---------------------------------------------------------------------------
// 2. Criar evento com tipo específico — label aparece no chip
// ---------------------------------------------------------------------------
test("2. tipo do evento aparece no chip", async ({ page }) => {
  const email = uniqueEmail("evt-2-type");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.goto("/rotina");
  await openCreateForm(page);

  const title = `Churrasco ${Date.now()}`;
  await page.getByLabel("Nome", { exact: true }).fill(title);
  await page.getByRole("group", { name: "Tipo" }).getByRole("button", { name: "Festa" }).click();
  await page.getByLabel("Data de início").fill(today());
  await page.getByRole("button", { name: "Criar evento" }).click();

  // "Festa" no formulário é o tipo `jantar`, que o chip exibe como "Jantar"
  const chip = page.getByRole("button", { name: new RegExp(title) });
  await expect(chip).toBeVisible({ timeout: 10_000 });
  await expect(chip).toContainText("Jantar");
});

// ---------------------------------------------------------------------------
// 3. Editar evento — chip atualizado com novo título
// ---------------------------------------------------------------------------
test("3. editar evento atualiza o chip", async ({ page }) => {
  const email = uniqueEmail("evt-3-edit");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.goto("/rotina");
  await openCreateForm(page);

  const title = `Jantar ${Date.now()}`;
  const newTitle = `Jantar Editado ${Date.now()}`;
  await page.getByLabel("Nome", { exact: true }).fill(title);
  await page.getByLabel("Data de início").fill(today());
  await page.getByRole("button", { name: "Criar evento" }).click();
  await expect(page.getByText(title)).toBeVisible({ timeout: 10_000 });

  // Clica no chip para abrir formulário de edição
  await openEditForm(page, title);

  // Altera o título
  const titleInput = page.getByLabel("Nome", { exact: true });
  await titleInput.clear();
  await titleInput.fill(newTitle);
  await page.getByRole("button", { name: "Salvar" }).click();

  // Novo título visível, antigo sumiu
  await expect(page.getByText(newTitle)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(title, { exact: true })).not.toBeVisible({ timeout: 5_000 });
});

// ---------------------------------------------------------------------------
// 4. Excluir evento — chip some da rotina
// ---------------------------------------------------------------------------
test("4. excluir evento remove o chip da rotina", async ({ page }) => {
  const email = uniqueEmail("evt-4-delete");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.goto("/rotina");
  await openCreateForm(page);

  const title = `Visita ${Date.now()}`;
  await page.getByLabel("Nome", { exact: true }).fill(title);
  await page.getByLabel("Data de início").fill(today());
  await page.getByRole("button", { name: "Criar evento" }).click();
  await expect(page.getByText(title)).toBeVisible({ timeout: 10_000 });

  // Abre edição e exclui
  await openEditForm(page, title);
  await page.getByRole("button", { name: "Excluir", exact: true }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Excluir" }).click();

  // Chip deve desaparecer
  await expect(page.getByText(title)).toHaveCount(0, { timeout: 10_000 });
});

// ---------------------------------------------------------------------------
// 5. Data de fim anterior à inicial → erro de validação
// ---------------------------------------------------------------------------
test("5. data de fim anterior à inicial exibe erro", async ({ page }) => {
  const email = uniqueEmail("evt-5-invalid");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.goto("/rotina");
  await openCreateForm(page);

  await page.getByLabel("Nome", { exact: true }).fill(`Feriado ${Date.now()}`);
  await page.getByLabel("Data de início").fill(dateOffset(3));
  await page.getByLabel("Data de fim").fill(dateOffset(1));
  await page.getByRole("button", { name: "Criar evento" }).click();

  // Deve exibir mensagem de erro de validação
  await expect(
    page.getByText("Data de término deve ser igual ou posterior à data de início"),
  ).toBeVisible({ timeout: 10_000 });
});

// ---------------------------------------------------------------------------
// 6. Título vazio → campo obrigatório (validação nativa)
// ---------------------------------------------------------------------------
test("6. título vazio impede submissão", async ({ page }) => {
  const email = uniqueEmail("evt-6-empty");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.goto("/rotina");
  await openCreateForm(page);

  // Deixa o título vazio mas preenche a data
  await page.getByLabel("Data de início").fill(today());
  await page.getByRole("button", { name: "Criar evento" }).click();

  // Formulário não deve fechar — o heading "Novo compromisso" ainda deve estar visível
  await expect(page.getByRole("heading", { name: "Novo compromisso" })).toBeVisible({
    timeout: 5_000,
  });
});
