/**
 * Validação funcional — Edição de tarefas a partir da /rotina
 * (folha da tarefa → "Editar tarefa" → página de edição; o editor inline saiu).
 * 4 cenários: editar título, editar prioridade, marcar essencial, sair sem salvar.
 */
import { expect, test, type Page } from "@playwright/test";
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
  await page.getByLabel("Nome da residência").fill("Casa Edit E2E");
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

async function createTaskViaUI(page: Page, title: string) {
  await page.goto("/rotina");
  await page.getByRole("button", { name: "Criar tarefa ou compromisso" }).click();
  await page.getByRole("menuitem", { name: /Nova tarefa/ }).click();
  await page.getByLabel("Título").fill(title);
  await page.getByRole("button", { name: "Criar tarefa", exact: true }).click();
  await expect(page.getByRole("button", { name: "Criar tarefa ou compromisso" })).toBeVisible({ timeout: 10_000 });
}

/** Abre a folha da tarefa pelo título e segue "Editar tarefa" até a página de edição. */
async function openEditPanel(page: Page, title: string) {
  await page.getByRole("button", { name: `Abrir tarefa: ${title}` }).click();
  await page.getByRole("dialog", { name: title }).getByRole("link", { name: "Editar tarefa" }).click();
  await expect(page).toHaveURL(/\/rotina\/tarefas\/.+\/editar$/, { timeout: 10_000 });
}

// ---------------------------------------------------------------------------
// 1. Editar título da tarefa → novo título aparece na rotina
// ---------------------------------------------------------------------------
test("1. editar título da tarefa exibe o novo nome na rotina", async ({ page }) => {
  const email = uniqueEmail("tedit-1-title");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  const original = `Tarefa Original ${Date.now()}`;
  const updated = `Tarefa Editada ${Date.now()}`;
  await createTaskViaUI(page, original);

  await page.goto("/rotina");
  await expect(page.getByText(original)).toBeVisible({ timeout: 10_000 });

  await openEditPanel(page, original);

  // Painel de edição deve estar visível
  const titleInput = page.getByLabel("Título");
  await expect(titleInput).toBeVisible({ timeout: 5_000 });

  // Limpa e digita novo título
  await titleInput.fill(updated);
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Tarefa atualizada.")).toBeVisible({ timeout: 10_000 });

  // Após salvar, o novo título deve aparecer na rotina
  await page.goto("/rotina");
  await expect(page.getByText(updated)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText(original)).not.toBeVisible();
});

// ---------------------------------------------------------------------------
// 2. Editar prioridade → badge de prioridade atualizado na linha
// ---------------------------------------------------------------------------
test("2. editar prioridade para alta marca a linha da tarefa", async ({ page }) => {
  const email = uniqueEmail("tedit-2-prio");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  const title = `Tarefa Prioridade ${Date.now()}`;
  await createTaskViaUI(page, title);

  await page.goto("/rotina");
  await openEditPanel(page, title);

  const prioSelect = page.locator("#edit-task-priority");
  await expect(prioSelect).toBeVisible({ timeout: 5_000 });
  await prioSelect.selectOption("alta");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Tarefa atualizada.")).toBeVisible({ timeout: 10_000 });

  // Na rotina, a linha marca a prioridade alta (ponto visual + descrição acessível do gatilho)
  await page.goto("/rotina");
  await expect(page.getByRole("button", { name: `Abrir tarefa: ${title}` })).toHaveAccessibleDescription(
    /Prioridade alta/,
    { timeout: 10_000 },
  );
});

// ---------------------------------------------------------------------------
// 3. Marcar como essencial → continua marcada depois de salvar
// ---------------------------------------------------------------------------
test("3. marcar tarefa como essencial fica salvo", async ({ page }) => {
  const email = uniqueEmail("tedit-3-essential");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  const title = `Tarefa Essencial ${Date.now()}`;
  await createTaskViaUI(page, title);

  await page.goto("/rotina");
  await openEditPanel(page, title);

  const checkbox = page.locator("#edit-task-essential");
  await expect(checkbox).toBeVisible({ timeout: 5_000 });
  if (!(await checkbox.isChecked())) {
    await checkbox.check();
  }
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Tarefa atualizada.")).toBeVisible({ timeout: 10_000 });

  // Continua marcada depois de recarregar a página de edição
  await page.reload();
  await expect(page.locator("#edit-task-essential")).toBeChecked({ timeout: 10_000 });
});

// ---------------------------------------------------------------------------
// 4. Sair da edição sem salvar → o título não muda
// ---------------------------------------------------------------------------
test("4. sair da edição sem salvar não altera a tarefa", async ({ page }) => {
  const email = uniqueEmail("tedit-4-cancel");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  const title = `Tarefa Cancelar ${Date.now()}`;
  await createTaskViaUI(page, title);

  await page.goto("/rotina");
  await openEditPanel(page, title);

  const titleInput = page.getByLabel("Título");
  await expect(titleInput).toBeVisible({ timeout: 5_000 });

  // Muda o título mas volta para a Rotina sem salvar
  await titleInput.fill("Título que não deve ser salvo");
  await page.getByRole("link", { name: "Rotina", exact: true }).first().click();
  await expect(page).toHaveURL(/\/rotina$/, { timeout: 10_000 });

  // O título original deve persistir
  await expect(page.getByText(title)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText("Título que não deve ser salvo")).toHaveCount(0);
});
