"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { RECOVERY_COOKIE } from "@/lib/auth/recovery";
import { hasRecoverySession } from "@/lib/auth/require-user";
import { safeNextPath } from "@/lib/auth/safe-next";
import { publicEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import {
  authErrorMessage,
  LINK_INVALID_MESSAGE,
  PASSWORD_RESET_NEUTRAL_MESSAGE,
  unconfirmedSignInMessage,
} from "./errors";
import { captchaTokenFrom } from "./captcha";
import { fieldErrorsFrom, textField, type FormState } from "./form-state";
import { beginLoginAttempt, clearLoginAttempts, LOGIN_LOCKED_MESSAGE } from "./login-throttle";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  updatePreferencesSchema,
} from "./schemas";

const confirmUrl = () => `${publicEnv.siteUrl}/auth/confirm`;

/** Só o código e o status vão para o log: nada de e-mail, senha ou token. */
function logAuthError(action: string, error: { code?: string; status?: number }) {
  console.error(`[auth:${action}]`, { code: error.code, status: error.status });
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse({
    email: textField(formData, "email"),
    password: textField(formData, "password"),
  });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };

  if (!(await beginLoginAttempt(parsed.data.email))) {
    return { status: "error", message: LOGIN_LOCKED_MESSAGE };
  }

  const captchaToken = captchaTokenFrom(formData);
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    ...parsed.data,
    options: { captchaToken },
  });
  if (error) {
    // O Supabase só devolve email_not_confirmed depois de validar a senha,
    // então reenviar o link não revela a existência da conta a quem não a conhece.
    if (error.code === "email_not_confirmed") {
      // O token do captcha vale uma vez e já foi gasto no login; sem ele o reenvio seria recusado.
      if (captchaToken) {
        return { status: "error", message: unconfirmedSignInMessage({ code: "captcha_spent" }) };
      }
      const resend = await supabase.auth.resend({
        type: "signup",
        email: parsed.data.email,
        options: { emailRedirectTo: confirmUrl() },
      });
      if (resend.error) logAuthError("resend", resend.error);
      return { status: "error", message: unconfirmedSignInMessage(resend.error) };
    }
    if (error.code !== "invalid_credentials") {
      logAuthError("signIn", error);
    }
    return { status: "error", message: authErrorMessage(error.code) };
  }

  await clearLoginAttempts(parsed.data.email);
  redirect(safeNextPath(textField(formData, "next")));
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const terms = textField(formData, "termsAccepted");
  const parsed = signUpSchema.safeParse({
    fullName: textField(formData, "fullName"),
    email: textField(formData, "email"),
    password: textField(formData, "password"),
    termsAccepted: terms === "on" || terms === "true",
  });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      captchaToken: captchaTokenFrom(formData),
      emailRedirectTo: confirmUrl(),
      data: { full_name: parsed.data.fullName, terms_accepted: "true" },
    },
  });
  // Conta existente e limite de envio de e-mail seguem o mesmo caminho do sucesso:
  // o GoTrue limita por usuário, então uma mensagem diferente revelaria contas existentes.
  const neutral =
    error?.code === "user_already_exists" || error?.code === "over_email_send_rate_limit";
  if (error) logAuthError("signUp", error);
  if (error && !neutral) {
    return { status: "error", message: authErrorMessage(error.code) };
  }

  redirect("/cadastro/confirme");
}

export async function requestPasswordReset(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = forgotPasswordSchema.safeParse({ email: textField(formData, "email") });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${confirmUrl()}?next=/redefinir-senha`,
    captchaToken: captchaTokenFrom(formData),
  });
  // A resposta é sempre a mesma, exista a conta ou não (inclusive em erro).
  if (error) logAuthError("requestPasswordReset", error);
  return { status: "success", message: PASSWORD_RESET_NEUTRAL_MESSAGE };
}

export async function resetPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse({
    password: textField(formData, "password"),
    confirmPassword: textField(formData, "confirmPassword"),
  });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };

  // Só uma sessão aberta pelo link de recuperação pode trocar a senha por aqui.
  if (!(await hasRecoverySession())) {
    return { status: "error", message: LINK_INVALID_MESSAGE };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    logAuthError("resetPassword", error);
    return { status: "error", message: authErrorMessage(error.code) };
  }

  (await cookies()).delete(RECOVERY_COOKIE);
  redirect("/inicio");
}

export async function changePassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const { requireUser } = await import("@/lib/auth/require-user");
  const { email } = await requireUser();

  const parsed = changePasswordSchema.safeParse({
    currentPassword: textField(formData, "currentPassword"),
    password: textField(formData, "password"),
    confirmPassword: textField(formData, "confirmPassword"),
  });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };

  // Mesmo freio do login: este campo não pode virar outro jeito de testar senhas.
  if (!(await beginLoginAttempt(email))) {
    return { status: "error", message: LOGIN_LOCKED_MESSAGE };
  }

  const supabase = await createClient();
  // O e-mail vem da sessão, nunca do formulário.
  const { error: currentError } = await supabase.auth.signInWithPassword({
    email,
    password: parsed.data.currentPassword,
  });
  if (currentError) {
    if (currentError.code === "invalid_credentials") {
      return {
        status: "error",
        fieldErrors: { currentPassword: "A senha atual está incorreta." },
      };
    }
    logAuthError("changePassword:currentPassword", currentError);
    return { status: "error", message: authErrorMessage(currentError.code) };
  }
  await clearLoginAttempts(email);

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    logAuthError("changePassword", error);
    return { status: "error", message: authErrorMessage(error.code) };
  }

  return { status: "success", message: "Senha atualizada com sucesso." };
}

export async function updateDisplayName(_prev: FormState, formData: FormData): Promise<FormState> {
  const { requireUser } = await import("@/lib/auth/require-user");
  const { id: userId } = await requireUser();

  const name = textField(formData, "full_name").trim();
  if (!name || name.length < 2) {
    return { status: "error", fieldErrors: { full_name: "Nome deve ter pelo menos 2 caracteres." } };
  }
  if (name.length > 100) {
    return { status: "error", fieldErrors: { full_name: "Nome muito longo (máx. 100 caracteres)." } };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: name })
    .eq("id", userId);

  if (error) {
    return { status: "error", message: "Não foi possível atualizar o nome." };
  }

  const { revalidatePath } = await import("next/cache");
  revalidatePath("/perfil");
  return { status: "success", message: "Nome atualizado." };
}

/**
 * Preferências de exibição (tema, texto ampliado, alto contraste) — por
 * usuário, não por casa. Os três campos são enviados juntos a cada submit.
 */
export async function updatePreferences(_prev: FormState, formData: FormData): Promise<FormState> {
  const { requireUser } = await import("@/lib/auth/require-user");
  const { id: userId } = await requireUser();

  const parsed = updatePreferencesSchema.safeParse({
    theme: textField(formData, "theme"),
    large_text: textField(formData, "large_text") === "true",
    high_contrast: textField(formData, "high_contrast") === "true",
  });
  if (!parsed.success) {
    // PreferencesForm é feito de toggles, não de campos de texto com erro
    // inline por campo — por isso, diferente de outras actions deste
    // arquivo, sempre manda `message` junto com `fieldErrors` aqui: sem
    // isso, uma validação que falhasse (FormData adulterado, campo novo
    // ainda não coberto pela UI, bug) não mostraria feedback nenhum.
    return {
      status: "error",
      fieldErrors: fieldErrorsFrom(parsed.error),
      message: "Não foi possível salvar suas preferências.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(parsed.data).eq("id", userId);

  if (error) {
    return { status: "error", message: "Não foi possível atualizar suas preferências." };
  }

  const { revalidatePath } = await import("next/cache");
  revalidatePath("/perfil");
  return { status: "success", message: "Preferências atualizadas." };
}

/** Linhas por página ao montar o export: nenhuma query do export sai sem limite. */
const EXPORT_PAGE_SIZE = 500;

type ExportTable =
  | "shopping_items"
  | "tasks"
  | "pets"
  | "event_tasks"
  | "pet_care_items"
  | "recipes"
  | "pantry_items"
  | "reminders"
  | "feedback_submissions"
  | "appliances"
  | "maintenance_items"
  | "attachments";

const EXPORT_TABLE_SELECT: Record<ExportTable, string> = {
  shopping_items: "id, name, quantity, unit, is_purchased, priority, created_at",
  tasks: "id, title, priority, is_essential, status, created_at",
  pets: "id, name, species, notes, created_at",
  event_tasks: "id, event_id, title, status, created_at",
  pet_care_items: "id, pet_id, kind, name, dose, schedule, created_at",
  recipes: "id, title, favorite, created_at, recipe_steps(position, text), recipe_ingredients(position, name, quantity, unit)",
  pantry_items: "id, name, quantity, unit, low_threshold, created_at",
  reminders: "id, title, kind, due_at, lead_minutes, repeat_rule, created_at",
  feedback_submissions: "id, ticket_number, message, status, created_at",
  appliances:
    "id, name, category, brand, model, serial_number, purchase_date, warranty_until, notes, created_at",
  maintenance_items: "id, appliance_id, title, description, status, priority, type, created_at",
  attachments: "id, appliance_id, kind, file_name, mime_type, size_bytes, created_at",
};

/**
 * Busca todas as linhas de uma tabela da casa, paginando em blocos de
 * EXPORT_PAGE_SIZE (nunca uma única query sem limite — ver Review Focus do
 * brief da Task 2). RLS já restringe a leitura ao que o usuário pode ver.
 */
async function fetchAllRowsForExport(
  supabase: Awaited<ReturnType<typeof createClient>>,
  table: ExportTable,
  /** Dados da casa filtram pela casa; dados pessoais, pela pessoa; receitas, pelas duas. */
  scope: { homeId: string } | { userId: string } | { or: string },
): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  for (let offset = 0; ; offset += EXPORT_PAGE_SIZE) {
    const base = supabase.from(table).select(EXPORT_TABLE_SELECT[table]);
    const scoped =
      "or" in scope
        ? base.or(scope.or)
        : "userId" in scope
          ? base.eq("user_id" as never, scope.userId as never)
          : base.eq("home_id" as never, scope.homeId as never);
    const { data, error } = await scoped
      .order("created_at", { ascending: true })
      .range(offset, offset + EXPORT_PAGE_SIZE - 1);
    if (error) throw error;
    const page = (data ?? []) as unknown as Record<string, unknown>[];
    rows.push(...page);
    if (page.length < EXPORT_PAGE_SIZE) break;
  }
  return rows;
}

/**
 * Monta um JSON com os dados que o próprio usuário pode ver (perfil + dados
 * da casa atual: compras, tarefas, pets, equipamentos, consertos e a lista de anexos) e devolve como string para
 * download no cliente. Não grava nada novo no banco.
 */
export async function exportAccountData(): Promise<string> {
  const { requireUser } = await import("@/lib/auth/require-user");
  const { id: userId, email } = await requireUser();
  const supabase = await createClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, theme, large_text, high_contrast, current_home_id, created_at")
    .eq("id", userId)
    .maybeSingle();

  const homeId = profile?.current_home_id ?? null;

  let home: { id: string; name: string } | null = null;
  let pantryItems: Record<string, unknown>[] = [];
  const [recipes, reminders, feedback] = await Promise.all([
    fetchAllRowsForExport(supabase, "recipes", {
      or: homeId ? `home_id.eq.${homeId},author_id.eq.${userId}` : `author_id.eq.${userId}`,
    }),
    fetchAllRowsForExport(supabase, "reminders", { userId }),
    fetchAllRowsForExport(supabase, "feedback_submissions", { userId }),
  ]);
  let shoppingItems: Record<string, unknown>[] = [];
  let tasks: Record<string, unknown>[] = [];
  let pets: Record<string, unknown>[] = [];
  let eventTasks: Record<string, unknown>[] = [];
  let petCareItems: Record<string, unknown>[] = [];
  let appliances: Record<string, unknown>[] = [];
  let maintenanceItems: Record<string, unknown>[] = [];
  let attachments: Record<string, unknown>[] = [];

  if (homeId) {
    pantryItems = await fetchAllRowsForExport(supabase, "pantry_items", { homeId });
    const [
      homeResult,
      shoppingResult,
      tasksResult,
      petsResult,
      eventTasksResult,
      petCareItemsResult,
      appliancesResult,
      maintenanceResult,
      attachmentsResult,
    ] = await Promise.all([
        supabase.from("homes").select("id, name").eq("id", homeId).maybeSingle(),
        fetchAllRowsForExport(supabase, "shopping_items", { homeId }),
        fetchAllRowsForExport(supabase, "tasks", { homeId }),
        fetchAllRowsForExport(supabase, "pets", { homeId }),
        fetchAllRowsForExport(supabase, "event_tasks", { homeId }),
        fetchAllRowsForExport(supabase, "pet_care_items", { homeId }),
        fetchAllRowsForExport(supabase, "appliances", { homeId }),
        fetchAllRowsForExport(supabase, "maintenance_items", { homeId }),
        fetchAllRowsForExport(supabase, "attachments", { homeId }),
      ]);
    appliances = appliancesResult;
    maintenanceItems = maintenanceResult;
    attachments = attachmentsResult;
    home = homeResult.data;
    shoppingItems = shoppingResult;
    tasks = tasksResult;
    pets = petsResult;
    eventTasks = eventTasksResult;
    petCareItems = petCareItemsResult;
  }

  const exportData = {
    exported_at: new Date().toISOString(),
    profile: {
      email,
      full_name: profile?.full_name ?? null,
      theme: profile?.theme ?? "claro",
      large_text: profile?.large_text ?? false,
      high_contrast: profile?.high_contrast ?? false,
      created_at: profile?.created_at ?? null,
    },
    home,
    shopping_items: shoppingItems,
    tasks,
    pets,
    event_tasks: eventTasks,
    pet_care_items: petCareItems,
    pantry_items: pantryItems,
    recipes,
    reminders,
    feedback_submissions: feedback,
    appliances,
    maintenance_items: maintenanceItems,
    attachments,
  };

  return JSON.stringify(exportData, null, 2);
}

// Assinatura sem parâmetros: compatível com useActionState (estado e FormData são ignorados).
export async function signOut(): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) logAuthError("signOut", error);
  (await cookies()).delete(RECOVERY_COOKIE);
  redirect("/entrar");
}

export async function signInWithGoogle(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!publicEnv.googleAuthEnabled)
    return { status: "error", message: authErrorMessage(undefined) };

  const next = safeNextPath(textField(formData, "next"));
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${publicEnv.siteUrl}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error || !data.url) {
    if (error) logAuthError("signInWithGoogle", error);
    return { status: "error", message: authErrorMessage(error?.code) };
  }

  redirect(data.url);
}
