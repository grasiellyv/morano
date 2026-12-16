/**
 * Excluir a própria conta: a pessoa vê o que vai acontecer, confirma e deixa de existir.
 */
import { expect, test } from "@playwright/test";
import { createTestAdminClient, ensureConfirmedUser } from "./helpers/admin";

const PASSWORD = "Morano123";

test("excluir a conta apaga o login e a casa em que a pessoa morava sozinha", async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => window.localStorage.setItem("assistant-tour-seen", "1"));
  const email = `excluir-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@morano.test`;
  await ensureConfirmedUser(email, PASSWORD);

  await page.context().clearCookies();
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/onboarding\/residencia$/, { timeout: 15_000 });
  await page.getByLabel("Nome da residência").fill("Casa que vai sumir");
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

  const admin = createTestAdminClient();
  const { data: before } = await admin.from("homes").select("id, created_by").eq("name", "Casa que vai sumir").order("created_at", { ascending: false }).limit(1).single();
  const homeId = before!.id as string;
  const userId = before!.created_by as string;

  await page.goto("/perfil");
  await page.getByRole("link", { name: "Excluir minha conta" }).click();
  await expect(page.getByRole("heading", { name: "Excluir conta" })).toBeVisible();
  await expect(page.getByText("Só você mora aqui. A casa é apagada")).toBeVisible();

  const button = page.getByRole("button", { name: "Excluir minha conta para sempre" });
  await expect(button).toBeDisabled();
  await page.getByLabel("Para confirmar, digite EXCLUIR").fill("EXCLUIR");
  await button.click();
  await expect(page).not.toHaveURL(/\/perfil/, { timeout: 30_000 });

  const { data: user } = await admin.auth.admin.getUserById(userId);
  expect(user.user).toBeNull();
  const { count } = await admin.from("homes").select("id", { count: "exact", head: true }).eq("id", homeId);
  expect(count).toBe(0);

  await page.goto("/inicio");
  await expect(page).toHaveURL(/\/entrar/, { timeout: 20_000 });
});
