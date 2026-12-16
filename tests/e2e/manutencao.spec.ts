/**
 * Validação funcional — Módulo Manutenção (/manutencao)
 * Cenários cobrindo o ciclo de vida de itens de manutenção. O cartão do item é localizado por
 * data-testid="maintenance-card" (o visual novo não usa mais a classe .bg-card).
 */
import { expect, test, type Page } from "@playwright/test";
import { ensureConfirmedUser, createTestAdminClient } from "./helpers/admin";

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
  await page.getByLabel("Nome da residência").fill("Casa Manutenção E2E");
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

/** Adiciona item e aguarda aparecer em "Em aberto". */
async function addItem(page: Page, title: string) {
  await page.getByLabel("Título").fill(title);
  await page.getByRole("button", { name: "Adicionar" }).click();
  await expect(
    page.locator("section").filter({ hasText: "Em aberto" }).getByText(title),
  ).toBeVisible({ timeout: 10_000 });
}

/**
 * Cria uma ocorrência via formulário de `/manutencao` (home), abrindo "Mais opções"
 * e o bloco de itens quando necessário. Não navega — quem chama já deve estar em
 * `/manutencao`. Aguarda o item aparecer em "Em aberto".
 */
async function createMaintenanceOccurrence(
  page: Page,
  title: string,
  opts: {
    priority?: "Baixa" | "Média" | "Alta";
    type?: string;
    assignedToLabel?: string;
    product?: string;
  } = {},
) {
  await page.getByLabel("Título").fill(title);

  if (opts.priority || opts.type || opts.assignedToLabel || opts.product) {
    await page
      .getByRole("button", { name: "Mais opções (descrição, cômodo, prioridade, tipo, responsável)" })
      .click();
  }

  if (opts.priority) {
    await page.getByRole("group", { name: "Prioridade" }).getByRole("button", { name: opts.priority }).click();
  }
  if (opts.type) {
    await page.locator("select[name='type']").selectOption({ label: opts.type });
  }
  if (opts.assignedToLabel) {
    await page.locator("select[name='assigned_to']").selectOption({ label: opts.assignedToLabel });
  }
  if (opts.product) {
    await page.getByRole("button", { name: "Precisa comprar alguma peça?" }).click();
    await page.getByLabel("Produto da manutenção").fill(opts.product);
    await page.getByLabel("Produto da manutenção").press("Enter");
    await expect(page.getByText(`${opts.product} · 1 un`)).toBeVisible();
  }

  await page.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(
    page.locator("section").filter({ hasText: "Em aberto" }).getByText(title),
  ).toBeVisible({ timeout: 10_000 });
}

/** Cria um evento com 1 item vinculado (ver `createEventWithItem` em eventos-compras.spec.ts). */
async function createEventWithItem(page: Page, title: string, product: string) {
  await page.goto("/rotina?novo=evento");
  await expect(page.getByLabel("Nome", { exact: true })).toBeVisible({ timeout: 10_000 });
  await page.getByLabel("Nome", { exact: true }).fill(title);
  await page.getByLabel("Produto do evento").fill(product);
  await page.getByLabel("Produto do evento").press("Enter");
  await expect(page.getByText(`${product} · 1 un`)).toBeVisible();
  await page.getByRole("button", { name: "Criar evento" }).click();
  await expect(page.getByText(title).first()).toBeVisible({ timeout: 15_000 });
}

// ---------------------------------------------------------------------------
// 1. Adicionar item simples — badge "Pendente" em "Em aberto"
// ---------------------------------------------------------------------------
test("1. adicionar item aparece em Em aberto com badge Pendente", async ({ page }) => {
  const email = uniqueEmail("man-1-add");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.goto("/manutencao");
  const title = `Vazamento ${Date.now()}`;
  await addItem(page, title);

  const card = page.getByTestId("maintenance-card").filter({ hasText: title });
  await expect(card).toBeVisible();
  await expect(card.getByText("Pendente")).toBeVisible();
});

// ---------------------------------------------------------------------------
// 2. Iniciar item — badge muda para "Em andamento"
// ---------------------------------------------------------------------------
test("2. iniciar item muda badge para Em andamento", async ({ page }) => {
  const email = uniqueEmail("man-2-iniciar");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.goto("/manutencao");
  const title = `Pintura ${Date.now()}`;
  await addItem(page, title);

  const card = page.getByTestId("maintenance-card").filter({ hasText: title });
  await card.getByRole("button", { name: "Iniciar" }).click();

  await expect(card.getByText("Em andamento")).toBeVisible({ timeout: 10_000 });
  // Botão "Iniciar" desaparece; agora deve ter "Concluir"
  await expect(card.getByRole("button", { name: "Concluir" })).toBeVisible();
});

// ---------------------------------------------------------------------------
// 3. Concluir item — aparece em Histórico com badge "Concluído"
// ---------------------------------------------------------------------------
test("3. concluir item move para Histórico com badge Concluído", async ({ page }) => {
  const email = uniqueEmail("man-3-concluir");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.goto("/manutencao");
  const title = `Hidráulica ${Date.now()}`;
  await addItem(page, title);

  // Iniciar → Concluir
  const card = page.getByTestId("maintenance-card").filter({ hasText: title });
  await card.getByRole("button", { name: "Iniciar" }).click();
  await expect(card.getByRole("button", { name: "Concluir" })).toBeVisible({ timeout: 10_000 });
  await card.getByRole("button", { name: "Concluir" }).click();

  // O CelebrationOverlay aparece — dispensa ele se aparecer
  const celebration = page.locator("[role='dialog'], .fixed").filter({ hasText: /concluído/i });
  if (await celebration.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await page.keyboard.press("Escape");
  }

  // Item deve estar no Histórico com badge "Concluído"
  const history = page.locator("details").filter({ hasText: "Histórico" });
  await history.locator("summary").click(); // o Histórico fica recolhido por padrão
  await expect(history.getByText(title)).toBeVisible({ timeout: 10_000 });
  await expect(history.getByTestId("maintenance-card").filter({ hasText: title }).getByText("Concluído", { exact: true })).toBeVisible();
});

// ---------------------------------------------------------------------------
// 4. Cancelar item — aparece em Histórico com badge "Cancelado"
// ---------------------------------------------------------------------------
test("4. cancelar item move para Histórico com badge Cancelado", async ({ page }) => {
  const email = uniqueEmail("man-4-cancelar");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.goto("/manutencao");
  const title = `Elétrica ${Date.now()}`;
  await addItem(page, title);

  const card = page.getByTestId("maintenance-card").filter({ hasText: title });
  await card.getByRole("button", { name: "Cancelar" }).click();

  const history = page.locator("details").filter({ hasText: "Histórico" });
  await history.locator("summary").click(); // o Histórico fica recolhido por padrão
  await expect(history.getByText(title)).toBeVisible({ timeout: 10_000 });
  await expect(history.getByTestId("maintenance-card").filter({ hasText: title }).getByText("Cancelado", { exact: true })).toBeVisible();
});

// ---------------------------------------------------------------------------
// 5. Editar título do item
// ---------------------------------------------------------------------------
test("5. editar item atualiza o título", async ({ page }) => {
  const email = uniqueEmail("man-5-edit");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.goto("/manutencao");
  const title = `Infiltração ${Date.now()}`;
  const newTitle = `Infiltração Corrigida ${Date.now()}`;
  await addItem(page, title);

  const card = page.getByTestId("maintenance-card").filter({ hasText: title });
  await card.getByRole("button", { name: "Editar" }).click();

  // O card vira formulário de edição — usa locator de página pois o valor
  // de input não conta como texto visível para o filter
  const editing = page.getByTestId("maintenance-card").filter({ has: page.locator("input[name='title']") });
  const titleInput = editing.locator("input[name='title']");
  await expect(titleInput).toBeVisible({ timeout: 5_000 });
  await titleInput.clear();
  await titleInput.fill(newTitle);
  await editing.getByRole("button", { name: "Salvar" }).click();

  // Novo título visível em "Em aberto"
  await expect(
    page.locator("section").filter({ hasText: "Em aberto" }).getByText(newTitle),
  ).toBeVisible({ timeout: 10_000 });
  // Título antigo sumiu
  await expect(
    page.locator("section").filter({ hasText: "Em aberto" }).getByText(title, { exact: true }),
  ).not.toBeVisible({ timeout: 5_000 });
});

// ---------------------------------------------------------------------------
// 6. Excluir item com confirmação
// ---------------------------------------------------------------------------
test("6. excluir item remove da lista", async ({ page }) => {
  const email = uniqueEmail("man-6-delete");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.goto("/manutencao");
  const title = `Telha ${Date.now()}`;
  await addItem(page, title);

  const card = page.getByTestId("maintenance-card").filter({ hasText: title });
  await card.getByRole("button", { name: "Excluir" }).click();

  // Confirm dialog
  await page.getByRole("button", { name: "Excluir" }).last().click();

  // Item não deve mais aparecer
  await expect(
    page.locator("section").filter({ hasText: "Em aberto" }).getByText(title),
  ).not.toBeVisible({ timeout: 10_000 });
});

// ---------------------------------------------------------------------------
// 7. Adicionar item com descrição (expandir "Mais opções")
// ---------------------------------------------------------------------------
test("7. adicionar item com descrição exibe descrição no card", async ({ page }) => {
  const email = uniqueEmail("man-7-desc");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.goto("/manutencao");
  const title = `Manchas ${Date.now()}`;
  const description = "Manchas de umidade no teto do quarto";

  await page.getByLabel("Título").fill(title);
  await page
    .getByRole("button", { name: "Mais opções (descrição, cômodo, prioridade, tipo, responsável)" })
    .click();
  await page.locator("textarea[name='description']").fill(description);
  await page.getByRole("button", { name: "Adicionar" }).click();

  // Card deve exibir descrição
  const card = page.getByTestId("maintenance-card").filter({ hasText: title });
  await expect(card).toBeVisible({ timeout: 10_000 });
  await expect(card.getByText(description)).toBeVisible();
});

// ---------------------------------------------------------------------------
// 8. Criar ocorrência com prioridade, tipo e responsável
// ---------------------------------------------------------------------------
test("8. criar ocorrência com prioridade, tipo e responsável", async ({ page }) => {
  const email = uniqueEmail("man-8-prio");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.goto("/manutencao");
  const title = `Rachadura ${Date.now()}`;

  await createMaintenanceOccurrence(page, title, {
    priority: "Alta",
    type: "Elétrica",
    assignedToLabel: "Pessoa Teste",
  });

  // O card em "Em aberto" exibe prioridade e responsável.
  const openSection = page.locator("section").filter({ hasText: "Em aberto" });
  await expect(openSection.getByText("Alta", { exact: true })).toBeVisible();
  await expect(openSection.getByText("Responsável: Pessoa Teste")).toBeVisible();

  // O tipo não aparece no card da lista — confere na página de detalhe, aberta a
  // partir da seção "Precisa de atenção" (ocorrência pendente).
  await page.locator("section").filter({ hasText: "Precisa de atenção" }).getByText(title).click();
  await expect(page).toHaveURL(/\/manutencao\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1, name: title, exact: true })).toBeVisible();
  await expect(page.getByText("Elétrica")).toBeVisible();
  await expect(page.getByText("Responsável atual: Pessoa Teste")).toBeVisible();
});

// ---------------------------------------------------------------------------
// 9. Timeline — created, assigned, status_changed, note_added em ordem
// ---------------------------------------------------------------------------
test("9. timeline mostra created, assigned, status_changed e note_added em ordem", async ({ page }) => {
  const email = uniqueEmail("man-9-timeline");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.goto("/manutencao");
  const title = `Caixa d'agua ${Date.now()}`;
  await createMaintenanceOccurrence(page, title);

  // Abre o detalhe a partir de "Precisa de atenção" (pendente, sem responsável ainda).
  await page.locator("section").filter({ hasText: "Precisa de atenção" }).getByText(title).click();
  await expect(page).toHaveURL(/\/manutencao\/[0-9a-f-]{36}$/);
  const itemUrl = page.url();

  // 1) assigned
  await page.getByLabel("Responsável").selectOption({ label: "Pessoa Teste" });
  await page.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Responsável atual: Pessoa Teste")).toBeVisible({ timeout: 10_000 });

  // 2) status_changed — volta à lista para clicar "Iniciar"
  await page.goto("/manutencao");
  await page.getByRole("button", { name: "Iniciar" }).click();
  await expect(page.getByText("Em andamento")).toBeVisible({ timeout: 10_000 });

  // 3) note_added
  await page.goto(itemUrl);
  const note = `Nota ${Date.now()}`;
  await page.getByLabel("Nova nota").fill(note);
  await page.getByRole("button", { name: "Adicionar nota" }).click();

  // Confere a trilha completa, mais antigo primeiro.
  const timelineItems = page.locator("section").filter({ hasText: "Histórico" }).getByRole("listitem");
  await expect(timelineItems).toHaveCount(4, { timeout: 10_000 });
  await expect(timelineItems.nth(0)).toContainText("Ocorrência registrada");
  await expect(timelineItems.nth(1)).toContainText("Responsável definido");
  await expect(timelineItems.nth(1)).toContainText("Pessoa Teste");
  await expect(timelineItems.nth(2)).toContainText("Status alterado");
  await expect(timelineItems.nth(2)).toContainText("Em andamento");
  await expect(timelineItems.nth(3)).toContainText("Nota adicionada");
  await expect(timelineItems.nth(3)).toContainText(note);
});

// ---------------------------------------------------------------------------
// 10. Vínculo com compras — aparece em /compras e some ao excluir (só se pendente)
// ---------------------------------------------------------------------------
test("10. vínculo com compras aparece em /compras e some ao excluir (só se pendente)", async ({ page }) => {
  const email = uniqueEmail("man-10-compras");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  // --- Cenário A: item pendente some de /compras ao excluir a ocorrência ---
  await page.goto("/manutencao");
  const titleA = `Torneira ${Date.now()}`;
  const productA = `PecaTorneira ${Date.now()}`;
  await createMaintenanceOccurrence(page, titleA, { product: productA });

  // Itens de manutenção entram direto em `shopping_items` (sem lista nomeada):
  // só aparecem no segmento "Mercado" de /compras, não no segmento "Listas"
  // (padrão da tela).
  await page.goto("/compras");
  await page.getByRole("button", { name: "Mercado" }).click();
  await expect(page.getByText(productA)).toBeVisible({ timeout: 10_000 });

  await page.goto("/manutencao");
  await page.getByRole("button", { name: "Excluir" }).click();
  await page.getByRole("button", { name: "Excluir" }).last().click();
  await expect(
    page.locator("section").filter({ hasText: "Em aberto" }).getByText(titleA),
  ).not.toBeVisible({ timeout: 10_000 });

  await page.goto("/compras");
  await page.getByRole("button", { name: "Mercado" }).click();
  await expect(page.getByText(productA)).toHaveCount(0, { timeout: 10_000 });

  // --- Cenário B: item já comprado continua em /compras (histórico) ---
  await page.goto("/manutencao");
  const titleB = `Chuveiro ${Date.now()}`;
  const productB = `PecaChuveiro ${Date.now()}`;
  await createMaintenanceOccurrence(page, titleB, { product: productB });

  await page.goto("/compras");
  await page.getByRole("button", { name: "Mercado" }).click();
  await expect(page.getByText(productB)).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Marcar como comprado" }).click();
  await expect(
    page.locator("section").filter({ hasText: "Comprados" }).getByText(productB),
  ).toBeVisible({ timeout: 10_000 });

  await page.goto("/manutencao");
  await page.getByRole("button", { name: "Excluir" }).click();
  await page.getByRole("button", { name: "Excluir" }).last().click();
  await expect(
    page.locator("section").filter({ hasText: "Em aberto" }).getByText(titleB),
  ).not.toBeVisible({ timeout: 10_000 });

  await page.goto("/compras");
  await page.getByRole("button", { name: "Mercado" }).click();
  await expect(
    page.locator("section").filter({ hasText: "Comprados" }).getByText(productB),
  ).toBeVisible({ timeout: 10_000 });
});

// ---------------------------------------------------------------------------
// 11. Vínculo único entre evento e manutenção, nos dois sentidos (Review Focus)
// ---------------------------------------------------------------------------
test("11. vínculo único entre evento e manutenção nos dois sentidos", async ({ page }) => {
  const email = uniqueEmail("man-11-vinculo");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  const admin = createTestAdminClient();

  // --- Direção 1: evento → manutenção ---
  // Cria um evento com um item vinculado, depois uma ocorrência pedindo o MESMO
  // item (mesmo nome/unidade): soma de uma origem DIFERENTE desvincula os dois
  // (mesma regra já usada para evento↔evento, generalizada para as duas colunas —
  // nunca troca o vínculo pro novo chamador, só desvincula).
  const unique = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const eventTitle = `Visita Tecnica ${unique()}`;
  const productEM = `PecaEM ${unique()}`;
  await createEventWithItem(page, eventTitle, productEM);

  await page.goto("/manutencao");
  const maintenanceTitle1 = `Ocorrencia EM ${unique()}`;
  await createMaintenanceOccurrence(page, maintenanceTitle1, { product: productEM });

  const { data: rowEM, error: errorEM } = await admin
    .from("shopping_items")
    .select("event_id, maintenance_item_id")
    .eq("name", productEM)
    .maybeSingle();
  if (errorEM) throw errorEM;
  expect(rowEM?.maintenance_item_id).toBeNull();
  expect(rowEM?.event_id).toBeNull();

  // --- Direção 2: manutenção → evento ---
  // Cria uma ocorrência com um item vinculado, depois um evento pedindo o MESMO
  // item: mesma regra, mesmo resultado — soma de outra origem desvincula os dois.
  await page.goto("/manutencao");
  const maintenanceTitle2 = `Ocorrencia ME ${unique()}`;
  const productME = `PecaME ${unique()}`;
  await createMaintenanceOccurrence(page, maintenanceTitle2, { product: productME });

  const eventTitle2 = `Evento ME ${unique()}`;
  await createEventWithItem(page, eventTitle2, productME);

  const { data: rowME, error: errorME } = await admin
    .from("shopping_items")
    .select("event_id, maintenance_item_id")
    .eq("name", productME)
    .maybeSingle();
  if (errorME) throw errorME;
  expect(rowME?.event_id).toBeNull();
  expect(rowME?.maintenance_item_id).toBeNull();
});

// ---------------------------------------------------------------------------
// 12. "Precisa de atenção" não mostra item em_andamento
// ---------------------------------------------------------------------------
test("12. 'Precisa de atenção' não mostra item em_andamento", async ({ page }) => {
  const email = uniqueEmail("man-12-atencao");
  await ensureConfirmedUser(email, PASSWORD);
  await signIn(page, email, PASSWORD);
  await completeOnboarding(page);

  await page.goto("/manutencao");

  // Cria Y e inicia logo em seguida, enquanto é a única ocorrência aberta (botão
  // "Iniciar" sem ambiguidade).
  const titleY = `Interfone ${Date.now()}`;
  await createMaintenanceOccurrence(page, titleY);
  await page.getByRole("button", { name: "Iniciar" }).click();
  await expect(page.getByText("Em andamento")).toBeVisible({ timeout: 10_000 });

  // Cria X, que fica pendente.
  const titleX = `Fechadura ${Date.now()}`;
  await createMaintenanceOccurrence(page, titleX);

  // "Precisa de atenção" mostra só X (pendente); Y (em_andamento) continua em
  // "Em aberto", mas fora de "Precisa de atenção".
  const attention = page.locator("section").filter({ hasText: "Precisa de atenção" });
  await expect(attention.getByText(titleX)).toBeVisible({ timeout: 10_000 });
  await expect(attention.getByText(titleY)).not.toBeVisible();
  await expect(
    page.locator("section").filter({ hasText: "Em aberto" }).getByText(titleY),
  ).toBeVisible();
});
