// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let userId: string | null = "u1";
let perms: { bypass: boolean; can_manage_shopping?: boolean } = { bypass: true };
const rpc = vi.fn();
const fetchMock = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: userId ? { claims: { sub: userId } } : null }) },
    from: () => {
      const b: Record<string, unknown> = {};
      b.select = () => b;
      b.eq = () => b;
      b.maybeSingle = async () => ({ data: { current_home_id: "h1" } });
      return b;
    },
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));
vi.mock("@/features/members/permissions", () => ({ getMemberPermissions: async () => perms }));
vi.mock("@/features/shopping/queries-categories", () => ({
  getCategories: async () => [{ id: "c1", name: "Alimentação", default_slug: "alimentacao" }],
}));

import { POST } from "./route";

const call = (body: unknown) =>
  POST(new Request("http://t/api/compras/importar", { method: "POST", body: JSON.stringify(body) }));
const TEXT = { text: "2kg arroz" };
const PHOTO = { image: { data: "aGVsbG8=", mediaType: "image/jpeg" } };
const aiOk = () =>
  Response.json({
    content: [{ type: "text", text: '[{"n":"Arroz","q":2,"u":"kg","c":0}]' }],
    stop_reason: "end_turn",
    usage: { input_tokens: 1000, output_tokens: 200 },
  });
const settles = () => rpc.mock.calls.filter((c) => c[0] === "shopping_import_settle");

beforeEach(() => {
  userId = "u1";
  perms = { bypass: true };
  rpc.mockReset().mockImplementation(async (fn: string) =>
    fn === "shopping_import_begin" ? { data: { ok: true, id: 7 }, error: null } : { data: null, error: null },
  );
  fetchMock.mockReset().mockImplementation(async () => aiOk());
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("POST /api/compras/importar", () => {
  it("exige sessão", async () => {
    userId = null;
    expect((await call(TEXT)).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sem permissão de compras não reserva nem chama a IA", async () => {
    perms = { bypass: false, can_manage_shopping: false };
    expect((await call(TEXT)).status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([{}, { text: "  " }, { text: "a".repeat(6001) }, { image: { data: "x", mediaType: "text/html" } }])(
    "rejeita entrada inválida %#",
    async (body) => {
      expect((await call(body)).status).toBe(400);
      expect(rpc).not.toHaveBeenCalled();
    },
  );

  it("reserva com teto de R$ 2 e acerta pelo custo real", async () => {
    const res = await call(TEXT);
    expect(await res.json()).toEqual({
      ok: true,
      source: "ia",
      items: [{ name: "Arroz", quantity: 2, unit: "kg", categoryId: "c1", unsure: false }],
    });
    expect(rpc).toHaveBeenCalledWith("shopping_import_begin", {
      p_user: "u1", p_reserve: 30_000, p_budget: 333_333, p_user_limit: 10,
    });
    expect(settles()).toEqual([["shopping_import_settle", { p_id: 7, p_cost: 2000 }]]);
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body).model).toBe("claude-haiku-4-5");
  });

  describe.each([
    ["teto do mês", () => rpc.mockResolvedValue({ data: { ok: false, reason: "budget" }, error: null })],
    ["limite da pessoa", () => rpc.mockResolvedValue({ data: { ok: false, reason: "user_limit" }, error: null })],
    ["contabilidade fora do ar", () => rpc.mockResolvedValue({ data: null, error: { message: "x" } })],
    ["sem chave", () => vi.stubEnv("ANTHROPIC_API_KEY", "")],
  ])("%s", (_, arrange) => {
    it("texto cai no leitor simples, com aviso, sem chamar a IA", async () => {
      arrange();
      const body = await (await call(TEXT)).json();
      expect(body).toMatchObject({ ok: true, source: "simples", items: [{ name: "Arroz", quantity: 2 }] });
      expect(body.notice).toBeTruthy();
      expect(fetchMock).not.toHaveBeenCalled();
    });
    it("foto é recusada com mensagem, sem chamar a IA", async () => {
      arrange();
      const body = await (await call(PHOTO)).json();
      expect(body.ok).toBe(false);
      expect(body.message).toBeTruthy();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });

  it("HTTP de erro da IA devolve a reserva e cai no leitor simples", async () => {
    fetchMock.mockResolvedValue(new Response("nope", { status: 529 }));
    expect(await (await call(TEXT)).json()).toMatchObject({ ok: true, source: "simples" });
    expect(settles()).toEqual([["shopping_import_settle", { p_id: 7, p_cost: 0 }]]);
  });

  it("tempo esgotado mantém a reserva (não sabemos o que foi cobrado)", async () => {
    fetchMock.mockRejectedValue(new DOMException("timeout", "TimeoutError"));
    expect(await (await call(TEXT)).json()).toMatchObject({ ok: true, source: "simples" });
    expect(settles()).toEqual([]);
  });

  it("resposta ilegível da IA é cobrada e a foto pede nova tentativa", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ content: [{ type: "text", text: "[{" }], usage: { input_tokens: 100, output_tokens: 10 } }),
    );
    expect((await (await call(PHOTO)).json()).ok).toBe(false);
    expect(settles()).toEqual([["shopping_import_settle", { p_id: 7, p_cost: 150 }]]);
  });
});
