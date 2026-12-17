import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const signInWithPassword = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signInWithPassword } }),
}));
vi.mock("@/lib/env", () => ({ publicEnv: { siteUrl: "http://localhost:3000" } }));
vi.mock("@/lib/auth/require-user", () => ({ hasRecoverySession: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: () => {
    throw new Error("REDIRECT");
  },
}));

import { signIn } from "./actions";

const form = (email: string) => {
  const fd = new FormData();
  fd.set("email", email);
  fd.set("password", "senha-qualquer-123");
  return fd;
};
const idle = { status: "idle" } as never;

describe("signIn com freio por conta", () => {
  beforeEach(() => {
    rpc.mockReset();
    signInWithPassword.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("não confere a senha quando a conta está travada", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const state = await signIn(idle, form("ana@exemplo.test"));
    expect(state).toEqual({
      status: "error",
      message: "Muitas tentativas. Aguarde 15 minutos ou redefina a senha.",
    });
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it("usa o mesmo contador para o e-mail em maiúsculas e nunca manda o e-mail ao banco", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    await signIn(idle, form("Ana@Exemplo.test"));
    await signIn(idle, form("ana@exemplo.test"));
    const [first, second] = rpc.mock.calls.map((c) => c[1].p_email_hash);
    expect(first).toMatch(/^[0-9a-f]{64}$/);
    expect(first).toBe(second);
  });

  it("zera o contador quando a senha está certa", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    signInWithPassword.mockResolvedValue({ error: null });
    await expect(signIn(idle, form("ana@exemplo.test"))).rejects.toThrow("REDIRECT");
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(["login_attempt_begin", "login_attempt_clear"]);
  });

  it("não zera quando a senha está errada", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    signInWithPassword.mockResolvedValue({ error: { code: "invalid_credentials" } });
    await signIn(idle, form("ana@exemplo.test"));
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(["login_attempt_begin"]);
  });

  it("se o contador falhar, o login continua funcionando", async () => {
    rpc.mockRejectedValue(new Error("fora do ar"));
    signInWithPassword.mockResolvedValue({ error: null });
    await expect(signIn(idle, form("ana@exemplo.test"))).rejects.toThrow("REDIRECT");
  });
});
