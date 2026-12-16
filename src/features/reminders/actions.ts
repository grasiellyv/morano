"use server";

import { TZDate } from "@date-fns/tz";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/require-user";
import { reminderSchema, type ReminderInput } from "./schemas";

export type ActionResult = { ok: true } | { ok: false; message: string };

const uuid = z.uuid();
const NO_HOME: ActionResult = { ok: false, message: "Casa não encontrada. Tente novamente." };

async function context() {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();
  return { supabase, homeId: profile?.current_home_id ?? null };
}

type Ctx = Awaited<ReturnType<typeof context>>;

/** Valida e converte para as colunas, com a hora digitada lida no fuso da casa. */
async function toRow(
  { supabase }: Ctx,
  homeId: string,
  input: ReminderInput,
) {
  const parsed = reminderSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Confira os dados do lembrete." };

  const { data: home } = await supabase.from("homes").select("timezone").eq("id", homeId).maybeSingle();
  const [y, mo, d, h, mi] = parsed.data.dueLocal.split(/[-T:]/).map(Number) as [number, number, number, number, number];
  const due = new TZDate(y, mo - 1, d, h, mi, home?.timezone ?? "America/Sao_Paulo");
  const ms = due.getTime();
  if (Number.isNaN(ms)) return { error: "Escolha a data e a hora." };
  if (ms <= Date.now()) return { error: "Escolha uma data e hora no futuro." };

  return {
    row: {
      title: parsed.data.title,
      kind: parsed.data.kind,
      task_id: parsed.data.kind === "tarefa" ? parsed.data.taskId : null,
      due_at: new Date(ms).toISOString(),
      lead_minutes: parsed.data.leadMinutes,
      repeat_rule: parsed.data.repeat,
    },
  };
}

export async function createReminder(input: ReminderInput): Promise<ActionResult> {
  const ctx = await context();
  if (!ctx.homeId) return NO_HOME;
  const res = await toRow(ctx, ctx.homeId, input);
  if ("error" in res) return { ok: false, message: res.error! };

  const { error } = await ctx.supabase.from("reminders").insert({ home_id: ctx.homeId, ...res.row });
  if (error) return { ok: false, message: "Não foi possível salvar o lembrete. Tente novamente." };
  revalidatePath("/lembretes");
  return { ok: true };
}

export async function updateReminder(id: string, input: ReminderInput): Promise<ActionResult> {
  const ctx = await context();
  if (!ctx.homeId) return NO_HOME;
  if (!uuid.safeParse(id).success) return { ok: false, message: "Lembrete inválido." };
  const res = await toRow(ctx, ctx.homeId, input);
  if ("error" in res) return { ok: false, message: res.error! };

  const { data, error } = await ctx.supabase
    .from("reminders")
    .update({ ...res.row, notified_at: null })
    .eq("id", id)
    .eq("home_id", ctx.homeId)
    .select("id");
  if (error || !data?.length) return { ok: false, message: "Não foi possível salvar o lembrete." };
  revalidatePath("/lembretes");
  return { ok: true };
}

export async function deleteReminder(id: string): Promise<ActionResult> {
  const ctx = await context();
  if (!ctx.homeId) return NO_HOME;
  if (!uuid.safeParse(id).success) return { ok: false, message: "Lembrete inválido." };

  const { data, error } = await ctx.supabase
    .from("reminders")
    .delete()
    .eq("id", id)
    .eq("home_id", ctx.homeId)
    .select("id");
  if (error || !data?.length) return { ok: false, message: "Não foi possível excluir o lembrete." };
  revalidatePath("/lembretes");
  return { ok: true };
}
