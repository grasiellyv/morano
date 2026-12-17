import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const callParser = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: "u1" } } }) },
    rpc,
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { current_home_id: "h1", timezone: "America/Sao_Paulo" } }),
        }),
      }),
    }),
  }),
}));
vi.mock("@/features/assistant/load-context", () => ({
  loadContext: async () => ({ text: "", aliases: new Map(), counts: {} }),
}));
vi.mock("@/features/assistant/execute", () => ({ executeActions: async () => [] }));
vi.mock("@/features/assistant/llm", () => ({
  LlmFailedError: class extends Error {},
  LlmNotConfiguredError: class extends Error {},
  callParser,
}));

const { POST } = await import("./route");

function ask() {
  return POST(
    new Request("http://localhost/api/assistant", {
      method: "POST",
      body: JSON.stringify({ text: "comprar leite" }),
    }),
  );
}

describe("POST /api/assistant: limite antes da chamada paga", () => {
  beforeEach(() => {
    vi.stubEnv("ANTHROPIC_API_KEY", "teste");
    rpc.mockReset();
    callParser.mockReset();
    callParser.mockResolvedValue('{"actions":[],"unrecognized":null}');
  });
  afterEach(() => vi.unstubAllEnvs());

  it("chama o modelo quando o banco libera", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    expect((await ask()).status).toBe(200);
    expect(callParser).toHaveBeenCalledOnce();
  });

  it("responde 429 e não chama o modelo quando o banco nega", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    expect((await ask()).status).toBe(429);
    expect(callParser).not.toHaveBeenCalled();
  });

  it("não chama o modelo quando a checagem do limite falha", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "timeout" } });
    expect((await ask()).status).toBe(503);
    expect(callParser).not.toHaveBeenCalled();
  });
});
