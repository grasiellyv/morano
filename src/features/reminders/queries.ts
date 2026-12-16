import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { ReminderKind, Repeat } from "./schemas";

export type Reminder = {
  id: string;
  title: string;
  kind: ReminderKind;
  taskId: string | null;
  dueAt: string;
  leadMinutes: number;
  repeat: Repeat;
  /** Lembrete sem repetição que já avisou. */
  done: boolean;
};

export async function getReminders(
  supabase: SupabaseClient<Database>,
  { homeId, userId }: { homeId: string; userId: string },
): Promise<Reminder[]> {
  const { data, error } = await supabase
    .from("reminders")
    .select("id, title, kind, task_id, due_at, lead_minutes, repeat_rule, notified_at")
    .eq("user_id", userId)
    .eq("home_id", homeId)
    .order("due_at", { ascending: true })
    .limit(500);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    kind: r.kind as ReminderKind,
    taskId: r.task_id,
    dueAt: r.due_at,
    leadMinutes: r.lead_minutes,
    repeat: r.repeat_rule as Repeat,
    done: r.notified_at !== null,
  }));
}

export async function getTaskOptions(
  supabase: SupabaseClient<Database>,
  homeId: string,
): Promise<{ id: string; title: string }[]> {
  const { data, error } = await supabase
    .from("tasks")
    .select("id, title")
    .eq("home_id", homeId)
    .eq("status", "active")
    .order("title", { ascending: true })
    .limit(500);
  if (error) throw error;
  return data ?? [];
}
