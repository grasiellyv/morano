"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/require-user";
import {
  EVENT_TASK_STATUSES,
  MAX_EVENT_TASKS,
  addEventTaskSchema,
  eventTaskIdSchema,
  nextEventTaskStatus,
  type EventTask,
  type EventTaskStatus,
} from "@/features/events/event-tasks";
import { getEventTasks } from "@/features/events/event-tasks-queries";
import { getMemberPermissions } from "@/features/members/permissions";

export type EventTaskResult =
  | { ok: true; tasks: EventTask[] }
  | { ok: false; message: string };

const NO_HOME = "Casa não encontrada. Tente novamente.";

type Ctx =
  | { ok: false; error: string }
  | { ok: true; supabase: SupabaseClient<Database>; homeId: string; canManage: boolean };

/** Usuário, casa atual e permissão de eventos — as três checagens de toda action daqui. */
async function context(): Promise<Ctx> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();
  const homeId = profile?.current_home_id;
  if (!homeId) return { ok: false, error: NO_HOME };

  const perms = await getMemberPermissions(supabase, userId, homeId);
  const canManage = perms.bypass || perms.can_manage_events;
  return { ok: true, supabase, homeId, canManage };
}

/** Lista as tarefas do evento (todo membro da casa pode ler). */
export async function loadEventTasks(eventId: string): Promise<EventTaskResult> {
  const parsed = eventTaskIdSchema.safeParse({ id: eventId });
  if (!parsed.success) return { ok: false, message: "Evento inválido." };
  const ctx = await context();
  if (!ctx.ok) return { ok: false, message: ctx.error };
  try {
    return { ok: true, tasks: await getEventTasks(ctx.supabase, parsed.data.id) };
  } catch {
    return { ok: false, message: "Não consegui carregar as tarefas." };
  }
}

export async function addEventTask(fd: FormData): Promise<EventTaskResult> {
  const parsed = addEventTaskSchema.safeParse({
    event_id: fd.get("event_id"),
    title: fd.get("title"),
  });
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Dados inválidos." };

  const ctx = await context();
  if (!ctx.ok) return { ok: false, message: ctx.error };
  if (!ctx.canManage) return { ok: false, message: "Sem permissão para gerenciar eventos." };

  const current = await getEventTasks(ctx.supabase, parsed.data.event_id);
  if (current.length >= MAX_EVENT_TASKS) {
    return { ok: false, message: `Um evento aceita até ${MAX_EVENT_TASKS} tarefas.` };
  }

  const { error } = await ctx.supabase.from("event_tasks").insert({
    home_id: ctx.homeId,
    event_id: parsed.data.event_id,
    title: parsed.data.title,
  });
  if (error) return { ok: false, message: "Não consegui adicionar a tarefa." };

  return { ok: true, tasks: await getEventTasks(ctx.supabase, parsed.data.event_id) };
}

/** Avança o status um passo (pendente → andamento → feito → pendente). */
export async function cycleEventTaskStatus(fd: FormData): Promise<EventTaskResult> {
  const parsed = eventTaskIdSchema.safeParse({ id: fd.get("id") });
  if (!parsed.success) return { ok: false, message: "Tarefa inválida." };

  const ctx = await context();
  if (!ctx.ok) return { ok: false, message: ctx.error };
  if (!ctx.canManage) return { ok: false, message: "Sem permissão para gerenciar eventos." };

  const { data: row } = await ctx.supabase
    .from("event_tasks")
    .select("event_id, status")
    .eq("id", parsed.data.id)
    .eq("home_id", ctx.homeId)
    .maybeSingle();
  if (!row || !(EVENT_TASK_STATUSES as readonly string[]).includes(row.status)) {
    return { ok: false, message: "Tarefa não encontrada." };
  }

  const next: EventTaskStatus = nextEventTaskStatus(row.status as EventTaskStatus);
  const { data: updated, error } = await ctx.supabase
    .from("event_tasks")
    .update({ status: next })
    .eq("id", parsed.data.id)
    .eq("home_id", ctx.homeId)
    .select("id");
  if (error || !updated?.length) return { ok: false, message: "Não consegui atualizar a tarefa." };

  return { ok: true, tasks: await getEventTasks(ctx.supabase, row.event_id) };
}

export async function removeEventTask(fd: FormData): Promise<EventTaskResult> {
  const parsed = eventTaskIdSchema.safeParse({ id: fd.get("id") });
  if (!parsed.success) return { ok: false, message: "Tarefa inválida." };

  const ctx = await context();
  if (!ctx.ok) return { ok: false, message: ctx.error };
  if (!ctx.canManage) return { ok: false, message: "Sem permissão para gerenciar eventos." };

  const { data: deleted, error } = await ctx.supabase
    .from("event_tasks")
    .delete()
    .eq("id", parsed.data.id)
    .eq("home_id", ctx.homeId)
    .select("event_id");
  if (error || !deleted?.length) return { ok: false, message: "Tarefa não encontrada." };

  return { ok: true, tasks: await getEventTasks(ctx.supabase, deleted[0]!.event_id) };
}
