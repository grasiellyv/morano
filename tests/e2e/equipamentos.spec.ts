/**
 * Casa → Equipamentos: cadastro, garantia, aviso no Início, conserto ligado e anexos por plano.
 */
import { expect, test, type Page } from "@playwright/test";
import { createTestAdminClient, ensureOnboardedUser } from "./helpers/admin";

const PASSWORD = "Morano123";

function dateInDays(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

async function signInFresh(page: Page, plan: "free" | "pro") {
  await page.addInitScript(() => window.localStorage.setItem("assistant-tour-seen", "1"));
  const email = `equip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@morano.test`;
  const user = await ensureOnboardedUser(email, PASSWORD);
  const admin = createTestAdminClient();
  const { error } = await admin.from("subscriptions").update({ plan }).eq("user_id", user.id);
  if (error) throw error;

  await page.context().clearCookies();
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: 30_000 });
  return user.id;
}

async function createAppliance(page: Page, name: string, warrantyUntil: string) {
  await page.goto("/casa/equipamentos/novo");
  await page.getByLabel("Nome").fill(name);
  await page.getByLabel("Garantia até").fill(warrantyUntil);
  await page.getByLabel("Marca").fill("Brastemp");
  await page.getByRole("button", { name: "Cadastrar equipamento" }).click();
  await expect(page).toHaveURL(/\/casa\/equipamentos\/[0-9a-f-]{36}$/, { timeout: 30_000 });
  await expect(page.getByRole("heading", { name })).toBeVisible();
  return page.url().split("/").pop()!;
}

test.describe("equipamentos", () => {
  test.describe.configure({ timeout: 120_000 });

  test("cadastrar, ver o aviso de garantia e registrar um conserto", async ({ page }) => {
    await signInFresh(page, "free");

    await page.goto("/casa");
    await page.getByRole("link", { name: /Equipamentos/ }).click();
    await expect(page.getByText("Nenhum equipamento ainda")).toBeVisible({ timeout: 20_000 });

    const id = await createAppliance(page, "Geladeira da cozinha", dateInDays(20));
    await expect(page.getByText(/Garantia acaba em/)).toBeVisible();
    await expect(page.getByText("Fotos e documentos são do plano PRO")).toBeVisible();
    await expect(page.getByRole("button", { name: "Adicionar foto ou PDF" })).toHaveCount(0);

    await page.goto("/inicio");
    await expect(page.getByRole("region", { name: "Avisos" }).getByText("Geladeira da cozinha")).toBeVisible();

    await page.goto(`/casa/equipamentos/${id}`);
    await page.getByRole("link", { name: "Registrar um problema" }).click();
    await expect(page.getByLabel("Equipamento")).toHaveValue(id, { timeout: 20_000 });
    await page.getByLabel("Título").fill("Não está gelando");
    await page.getByRole("button", { name: "Adicionar", exact: true }).click();
    await expect(page.getByText("Não está gelando").first()).toBeVisible({ timeout: 20_000 });

    await page.goto(`/casa/equipamentos/${id}`);
    await expect(page.getByRole("link", { name: /Não está gelando/ })).toBeVisible();
  });

  test("editar e excluir", async ({ page }) => {
    await signInFresh(page, "free");
    const id = await createAppliance(page, "Máquina de lavar", dateInDays(400));
    await expect(page.getByText(/Na garantia/)).toBeVisible();

    await page.goto(`/casa/equipamentos/${id}/editar`);
    await page.getByLabel("Garantia até").fill(dateInDays(-10));
    await page.getByRole("button", { name: "Salvar alterações" }).click();
    await expect(page).toHaveURL(new RegExp(`/casa/equipamentos/${id}$`), { timeout: 30_000 });
    await expect(page.getByText("Fora da garantia")).toBeVisible();

    await page.getByRole("button", { name: "Excluir equipamento" }).click();
    await page.getByRole("button", { name: "Excluir", exact: true }).click();
    await expect(page).toHaveURL(/\/casa\/equipamentos$/, { timeout: 30_000 });
    await expect(page.getByText("Nenhum equipamento ainda")).toBeVisible();
  });

  test("foto com localização GPS sobe sem os metadados", async ({ page }) => {
    const userId = await signInFresh(page, "pro");
    await createAppliance(page, "Fogão", dateInDays(100));
    await page.reload();
    await page.waitForLoadState("networkidle");

    // JPEG gerado no próprio navegador, com um bloco EXIF contendo um marcador de GPS.
    const bytes = await page.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 8;
      canvas.height = 8;
      const blob = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), "image/jpeg"));
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    });
    const payload = Buffer.concat([Buffer.from("Exif\0\0"), Buffer.from("II*\0\x08\0\0\0\0\0\0\0\0\0"), Buffer.from("GPS-23.5505,-46.6333")]);
    const header = Buffer.from([0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 0xff]);
    const jpeg = Buffer.from(bytes);
    const withGps = Buffer.concat([jpeg.subarray(0, 2), header, payload, jpeg.subarray(2)]);
    expect(withGps.includes("GPS-23.5505")).toBe(true);

    await page.getByLabel("Escolher arquivo").setInputFiles({ name: "etiqueta.jpg", mimeType: "image/jpeg", buffer: withGps });
    await expect(page.getByRole("link", { name: "etiqueta.jpg" })).toBeVisible({ timeout: 30_000 });

    const admin = createTestAdminClient();
    const { data: row } = await admin.from("attachments").select("file_path").eq("uploaded_by", userId).single();
    const path = row!.file_path as string;
    const stored = Buffer.from(await (await admin.storage.from("home-files").download(path)).data!.arrayBuffer());
    expect(stored.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
    expect(stored.includes("GPS-23.5505")).toBe(false);

    // O arquivo abre pela rota do app, com link assinado na hora.
    const href = await page.getByRole("link", { name: "etiqueta.jpg" }).getAttribute("href");
    const res = await page.request.get(href!, { maxRedirects: 0 });
    expect(res.status()).toBe(302);
    expect(res.headers()["location"]).toContain("/object/sign/home-files/");
    await admin.storage.from("home-files").remove([path]);
  });

  test("no PRO anexa um arquivo, e excluir a conta apaga o arquivo do Storage", async ({ page }) => {
    const userId = await signInFresh(page, "pro");
    const id = await createAppliance(page, "Ar da sala", dateInDays(200));

    await page.getByLabel("Escolher arquivo").setInputFiles({
      name: "nota-fiscal.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
    });
    await expect(page.getByRole("link", { name: "nota-fiscal.pdf" })).toBeVisible({ timeout: 30_000 });

    const admin = createTestAdminClient();
    const { data: profile } = await admin.from("profiles").select("current_home_id").eq("id", userId).single();
    const { data: rows } = await admin.from("attachments").select("file_path").eq("home_id", profile!.current_home_id);
    expect(rows).toHaveLength(1);
    const path = rows![0]!.file_path as string;
    expect((await admin.storage.from("home-files").download(path)).error).toBeNull();

    await page.goto("/perfil/excluir");
    await page.getByLabel("Para confirmar, digite EXCLUIR").fill("EXCLUIR");
    await page.getByRole("button", { name: "Excluir minha conta para sempre" }).click();
    await expect(page).not.toHaveURL(/\/perfil/, { timeout: 30_000 });

    expect((await admin.auth.admin.getUserById(userId)).data.user).toBeNull();
    expect((await admin.storage.from("home-files").download(path)).error).not.toBeNull();
    expect(id).toBeTruthy();
  });
});
