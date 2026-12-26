import { beforeEach, describe, expect, it, vi } from "vitest";

const { signInWithPassword, updateUser, beginLoginAttempt, clearLoginAttempts } = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  updateUser: vi.fn(),
  beginLoginAttempt: vi.fn(),
  clearLoginAttempts: vi.fn(),
}));

vi.mock("@/lib/auth/require-user", () => ({
  requireUser: async () => ({ id: "u1", email: "ana@x.com" }),
  hasRecoverySession: async () => false,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { signInWithPassword, updateUser } }),
}));
vi.mock("./login-throttle", () => ({
  beginLoginAttempt,
  clearLoginAttempts,
  LOGIN_LOCKED_MESSAGE: "travado",
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ delete: vi.fn() }) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

import { changePassword } from "./actions";
import { initialFormState } from "./form-state";

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};
const valid = { currentPassword: "atual123", password: "nova12345", confirmPassword: "nova12345" };

beforeEach(() => {
  [signInWithPassword, updateUser, beginLoginAttempt, clearLoginAttempts].forEach((f) => f.mockReset());
  beginLoginAttempt.mockResolvedValue(true);
  signInWithPassword.mockResolvedValue({ error: null });
  updateUser.mockResolvedValue({ error: null });
});

describe("changePassword exige a senha atual (SEC-AUTH-02)", () => {
  it("sem a senha atual: recusa e não troca nada", async () => {
    const r = await changePassword(initialFormState, form({ ...valid, currentPassword: "" }));
    expect(r.status).toBe("error");
    expect(r.fieldErrors?.currentPassword).toBeTruthy();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("senha atual errada: recusa no campo certo e não troca", async () => {
    signInWithPassword.mockResolvedValue({ error: { code: "invalid_credentials", status: 400 } });
    const r = await changePassword(initialFormState, form(valid));
    expect(r.status).toBe("error");
    expect(r.fieldErrors?.currentPassword).toBe("A senha atual está incorreta.");
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("confere a senha atual contra o e-mail da sessão, nunca um e-mail vindo do formulário", async () => {
    await changePassword(initialFormState, form({ ...valid, email: "outra@x.com" }));
    expect(signInWithPassword).toHaveBeenCalledWith({ email: "ana@x.com", password: "atual123" });
  });

  it("conta travada por tentativas: não confere a senha nem troca", async () => {
    beginLoginAttempt.mockResolvedValue(false);
    const r = await changePassword(initialFormState, form(valid));
    expect(r).toMatchObject({ status: "error", message: "travado" });
    expect(beginLoginAttempt).toHaveBeenCalledWith("ana@x.com");
    expect(signInWithPassword).not.toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("senha atual certa: troca, zera o contador e confirma", async () => {
    const r = await changePassword(initialFormState, form(valid));
    expect(updateUser).toHaveBeenCalledWith({ password: "nova12345" });
    expect(clearLoginAttempts).toHaveBeenCalledWith("ana@x.com");
    expect(r.status).toBe("success");
  });

  it("falha de rede ao conferir (não é senha errada): não troca e não acusa a senha", async () => {
    signInWithPassword.mockResolvedValue({ error: { code: "unexpected_failure", status: 500 } });
    const r = await changePassword(initialFormState, form(valid));
    expect(r.status).toBe("error");
    expect(r.fieldErrors?.currentPassword).toBeUndefined();
    expect(updateUser).not.toHaveBeenCalled();
  });
});
