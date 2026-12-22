import { beforeEach, describe, expect, it, vi } from "vitest";

const signInWithPassword = vi.fn();
const signUpMock = vi.fn();
const resetPasswordForEmail = vi.fn();
const resend = vi.fn();

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { signInWithPassword, signUp: signUpMock, resetPasswordForEmail, resend },
  }),
}));
vi.mock("./login-throttle", () => ({
  beginLoginAttempt: async () => true,
  clearLoginAttempts: async () => {},
  LOGIN_LOCKED_MESSAGE: "bloqueado",
}));

import { requestPasswordReset, signIn, signUp } from "./actions";
import { initialFormState } from "./form-state";

function form(fields: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

const login = { email: "ana@exemplo.com", password: "Morano123" };

beforeEach(() => {
  vi.clearAllMocks();
  resend.mockResolvedValue({ error: null });
});

describe("captcha nas ações de autenticação", () => {
  it("signIn repassa o token do Turnstile ao Supabase", async () => {
    signInWithPassword.mockResolvedValue({ error: null });
    await expect(
      signIn(initialFormState, form({ ...login, "cf-turnstile-response": "tok" })),
    ).rejects.toThrow("REDIRECT");
    expect(signInWithPassword).toHaveBeenCalledWith({ ...login, options: { captchaToken: "tok" } });
  });

  it("signIn sem token segue sem captchaToken (captcha desligado)", async () => {
    signInWithPassword.mockResolvedValue({ error: null });
    await expect(signIn(initialFormState, form(login))).rejects.toThrow("REDIRECT");
    expect(signInWithPassword).toHaveBeenCalledWith({ ...login, options: { captchaToken: undefined } });
  });

  it("signIn mostra mensagem própria quando o captcha falha", async () => {
    signInWithPassword.mockResolvedValue({ error: { code: "captcha_failed", status: 400 } });
    const r = await signIn(initialFormState, form({ ...login, "cf-turnstile-response": "tok" }));
    expect(r.message).toMatch(/verificação de segurança/);
  });

  it("e-mail não confirmado com captcha não tenta reenviar com o token já gasto", async () => {
    signInWithPassword.mockResolvedValue({ error: { code: "email_not_confirmed", status: 400 } });
    const r = await signIn(initialFormState, form({ ...login, "cf-turnstile-response": "tok" }));
    expect(resend).not.toHaveBeenCalled();
    expect(r.message).toMatch(/Confirme seu e-mail/);
  });

  it("e-mail não confirmado sem captcha continua reenviando o link", async () => {
    signInWithPassword.mockResolvedValue({ error: { code: "email_not_confirmed", status: 400 } });
    await signIn(initialFormState, form(login));
    expect(resend).toHaveBeenCalledTimes(1);
  });

  it("signUp repassa o token", async () => {
    signUpMock.mockResolvedValue({ error: null });
    await expect(
      signUp(
        initialFormState,
        form({
          fullName: "Ana Souza",
          ...login,
          termsAccepted: "on",
          "cf-turnstile-response": "tok",
        }),
      ),
    ).rejects.toThrow("REDIRECT");
    expect(signUpMock.mock.calls[0]![0].options.captchaToken).toBe("tok");
  });

  it("recuperar senha repassa o token", async () => {
    resetPasswordForEmail.mockResolvedValue({ error: null });
    await requestPasswordReset(
      initialFormState,
      form({ email: login.email, "cf-turnstile-response": "tok" }),
    );
    expect(resetPasswordForEmail.mock.calls[0]![1].captchaToken).toBe("tok");
  });
});
