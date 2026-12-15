import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { EventTask, EventTaskStatus } from "@/features/events/event-tasks";

/** Tarefas de um evento, da mais antiga para a mais nova. A RLS limita à casa atual. */
export async function getEventTasks(
  supabase: SupabaseClient<Database>,
  eventId: string,
): Promise<EventTask[]> {
  const { data, error } = await supabase
    .from("event_tasks")
    .select("id, event_id, title, status, created_at")
    .eq("event_id", eventId)
    .order("created_at", { ascending: true })
    .limit(100);

  if (error) throw error;
  return (data ?? []).map((t) => ({ ...t, status: t.status as EventTaskStatus }));
}
