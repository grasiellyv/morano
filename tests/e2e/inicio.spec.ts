import { expect, test, type Page } from "@playwright/test";
import { createTestAdminClient, ensureConfirmedUser } from "./helpers/admin";

const PASSWORD = "Morano123";

// O tour do assistente abre por cima do Início na primeira visita e bloquearia os cliques.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("assistant-tour-seen", "1"));
});

function uniqueEmail(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@morano.test`;
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

async function completeOnboarding(page: Page) {
  await expect(page).toHaveURL(/\/onboarding\/residencia$/);
  await page.getByLabel("Nome da residência").fill("Casa Início E2E");
  await page.getByLabel("Tipo de imóvel").selectOption("apartamento");
  await page.getByLabel("Situação do imóvel").selectOption("proprio");
  await page.getByLabel("Composição do lar").selectOption("sozinho");
  await page.getByLabel("Número de moradores").fill("1");
  await page.getByRole("button", { name: "Continuar" }).click();

  await expect(page).toHaveURL(/\/onboarding\/comodos$/);
  const salaButton = page.getByRole("button", { name: "Sala", exact: true });
  if ((await salaButton.getAttribute("aria-pressed")) !== "true") await salaButton.click();
  await page.getByRole("button", { name: "Continuar" }).click();

  await expect(page).toHaveURL(/\/onboarding\/rotina$/);
  await page.getByRole("button", { name: "Equilibrada" }).click();
  await page.getByRole("button", { name: "Ver sugestões" }).click();

  await expect(page).toHaveURL(/\/onboarding\/revisao$/);
  await page.getByRole("button", { name: "Aprovar rotina" }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: 20_000 });
}

/** Cria uma tarefa de hoje direto no banco (o onboarding nem sempre gera tarefa para o dia). */
async function seedTodayTask(email: string, title: string) {
  const admin = createTestAdminClient();
  let userId: string | null = null;
  for (let pg = 1; pg < 20 && !userId; pg++) {
    const { data, error } = await admin.auth.admin.listUsers({ page: pg, perPage: 200 });
    if (error) throw error;
    userId = data.users.find((u) => u.email === email)?.id ?? null;
    if (data.users.length < 200) break;
  }
  if (!userId) throw new Error(`Usuário não encontrado: ${email}`);
  const { data: profile } = await admin.from("profiles").select("current_home_id").eq("id", userId).single();
  const homeId = profile!.current_home_id as string;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const { data: task, error } = await admin.from("tasks").insert({ home_id: homeId, title, created_by: userId }).select("id").single();
  if (error) throw error;
  const { error: occErr } = await admin
    .from("task_occurrences")
    .insert({ task_id: task.id, home_id: homeId, original_date: today, scheduled_for: today });
  if (occErr) throw occErr;
}

test("1. início mostra cartão do dia, avisos, atalhos e Hoje após onboarding", async ({ page }) => {
  const email = uniqueEmail("inicio-tiles");
  await ensureConfirmedUser(email, PASSWORD);
  await page.context().clearCookies();

  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await expect(page.getByRole("heading", { name: /Comece leve hoje\.|Tudo feito por hoje\.|Dia livre\./ })).toBeVisible();
  await expect(page.getByRole("region", { name: "Avisos" })).toBeVisible();
  const atalhos = page.getByRole("navigation", { name: "Atalhos" });
  await expect(atalhos.getByRole("link", { name: /^Manutenção/ })).toBeVisible();
  await expect(atalhos.getByRole("link", { name: /^Moradores/ })).toBeVisible();
  await expect(atalhos.getByRole("link", { name: /^Compras/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Hoje", exact: true })).toBeVisible();
});

test("2. 'ver rotina' linka para /rotina", async ({ page }) => {
  const email = uniqueEmail("inicio-link");
  await ensureConfirmedUser(email, PASSWORD);
  await page.context().clearCookies();

  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.getByRole("link", { name: "ver rotina" }).click();
  await expect(page).toHaveURL(/\/rotina$/);
});

test("3. atalho de compras linka para /compras", async ({ page }) => {
  const email = uniqueEmail("inicio-compras");
  await ensureConfirmedUser(email, PASSWORD);
  await page.context().clearCookies();

  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.getByRole("navigation", { name: "Atalhos" }).getByRole("link", { name: /^Compras/ }).click();
  await expect(page).toHaveURL(/\/compras$/);
});

test("4. 'Hoje' mostra as próximas pendentes ou o estado vazio", async ({ page }) => {
  const email = uniqueEmail("inicio-pending");
  await ensureConfirmedUser(email, PASSWORD);
  await page.context().clearCookies();

  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  // Com "Equilibrada" pode ou não haver tarefa hoje: cartões com a folha da tarefa, ou o vazio.
  const hoje = page.getByRole("region", { name: "Hoje" });
  const cards = hoje.getByRole("button", { name: /^Abrir tarefa: / });
  const empty = hoje.getByText("Nada pendente para hoje");
  await expect(cards.or(empty).first()).toBeVisible({ timeout: 10_000 });
  if ((await cards.count()) > 0) {
    expect(await cards.count()).toBeLessThanOrEqual(2);
  } else {
    await expect(hoje.getByRole("link", { name: "criar tarefa" })).toHaveAttribute("href", "/rotina?novo=tarefa");
  }
});

test("5. concluir tarefa em /rotina atualiza o progresso em /inicio", async ({ page }) => {
  const email = uniqueEmail("inicio-complete");
  await ensureConfirmedUser(email, PASSWORD);
  await page.context().clearCookies();

  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  // Uma tarefa de hoje para garantir algo a concluir
  const title = `Tarefa BT11 ${Date.now()}`;
  await seedTodayTask(email, title);
  await page.goto("/rotina");
  await expect(page.getByRole("button", { name: `Concluir: ${title}` })).toBeVisible({ timeout: 10_000 });

  const progress = page.getByRole("progressbar", { name: "Tarefas de hoje concluídas" });
  await page.goto("/inicio");
  const before = Number(await progress.getAttribute("aria-valuenow"));

  await page.goto("/rotina");
  await page.getByRole("button", { name: `Concluir: ${title}` }).click();
  await expect(page.getByRole("button", { name: `Concluir: ${title}` })).toHaveCount(0, { timeout: 10_000 });

  await expect(async () => {
    await page.goto("/inicio");
    expect(Number(await progress.getAttribute("aria-valuenow"))).toBe(before + 1);
  }).toPass({ timeout: 15_000 });
});
