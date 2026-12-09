/**
 * Validação funcional — Notas em ocorrências de tarefas
 * Adicionar nota via menu ⋯ → aparece na linha e no histórico.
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
  await page.getByLabel("Nome da residência").fill("Casa Notas E2E");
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

// ---------------------------------------------------------------------------
// 1. Adicionar nota em uma ocorrência aparece na linha da tarefa
// ---------------------------------------------------------------------------
test("1. adicionar nota em ocorrência aparece na linha da tarefa", async ({ page }) => {
  const email = uniqueEmail("notas-1-add");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.goto("/rotina");

  // Aguarda ao menos uma tarefa e abre a folha pelo título
  const opener = page.getByRole("button", { name: /^Abrir tarefa: / }).first();
  await expect(opener).toBeVisible({ timeout: 10_000 });
  await opener.click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible({ timeout: 5_000 });

  // Clicar em "Adicionar nota"
  await sheet.getByRole("button", { name: "Adicionar nota" }).click();

  // Preencher a nota
  const noteText = `Nota de teste ${Date.now()}`;
  const textarea = sheet.getByRole("textbox", { name: "Nota da ocorrência" });
  await expect(textarea).toBeVisible({ timeout: 5_000 });
  await textarea.fill(noteText);

  // Salvar
  await sheet.getByRole("button", { name: "Salvar nota" }).click();
  await expect(sheet.getByText(noteText)).toBeVisible({ timeout: 10_000 });

  // Fechada a folha, a nota aparece em itálico na linha da tarefa
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(page.getByText(noteText)).toBeVisible({ timeout: 10_000 });
});

// ---------------------------------------------------------------------------
// 2. Nota aparece no histórico após concluir a ocorrência
// ---------------------------------------------------------------------------
test("2. nota aparece no histórico após concluir a ocorrência", async ({ page }) => {
  const email = uniqueEmail("notas-2-hist");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.goto("/rotina");

  const opener = page.getByRole("button", { name: /^Abrir tarefa: / }).first();
  await expect(opener).toBeVisible({ timeout: 10_000 });
  // Título da tarefa (o nome acessível do gatilho é "Abrir tarefa: {título}")
  const taskTitle = ((await opener.getAttribute("aria-label")) ?? "").replace(/^Abrir tarefa: /, "");

  // Adicionar nota pela folha
  await opener.click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Adicionar nota" }).click();

  const noteText = `Nota histórico ${Date.now()}`;
  await sheet.getByRole("textbox", { name: "Nota da ocorrência" }).fill(noteText);
  await sheet.getByRole("button", { name: "Salvar nota" }).click();
  await expect(sheet.getByText(noteText)).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(page.getByText(noteText)).toBeVisible({ timeout: 10_000 });

  // Concluir a ocorrência
  // (o onboarding pode gerar duas tarefas com o mesmo título, em cômodos diferentes)
  const concluir = page.getByRole("button", { name: `Concluir: ${taskTitle}` });
  const before = await concluir.count();
  await concluir.first().click();
  // a concluída vai para "Concluídas" (recolhida)
  await expect(concluir).toHaveCount(before - 1, { timeout: 10_000 });
  // dá tempo do servidor gravar antes de sair da página
  await expect(page.getByRole("button", { name: "Desfazer", exact: true })).toBeVisible({ timeout: 10_000 });

  // A nota deve aparecer no histórico
  await page.goto("/rotina/historico");
  await expect(page.getByText(noteText)).toBeVisible({ timeout: 10_000 });
});
