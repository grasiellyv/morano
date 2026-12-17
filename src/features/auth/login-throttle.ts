import "server-only";
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export const LOGIN_LOCKED_MESSAGE = "Muitas tentativas. Aguarde 15 minutos ou redefina a senha.";

const hashEmail = (email: string) =>
  createHash("sha256").update(email.trim().toLowerCase()).digest("hex");

/**
 * Conta uma tentativa de login para este e-mail. `false` = conta travada por alguns minutos.
 * Se o contador estiver indisponível, deixa passar: ele não pode derrubar o login de todo mundo.
 */
export async function beginLoginAttempt(email: string): Promise<boolean> {
  try {
    const { data, error } = await createAdminClient().rpc("login_attempt_begin", {
      p_email_hash: hashEmail(email),
    });
    if (error) throw error;
    return data !== false;
  } catch {
    console.error("[auth:login-throttle] contador indisponível");
    return true;
  }
}

export async function clearLoginAttempts(email: string): Promise<void> {
  try {
    await createAdminClient().rpc("login_attempt_clear", { p_email_hash: hashEmail(email) });
  } catch {
    console.error("[auth:login-throttle] não foi possível zerar o contador");
  }
}
