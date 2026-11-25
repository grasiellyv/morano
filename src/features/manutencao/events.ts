import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { MaintenanceEventType } from "@/features/manutencao/labels";

export type LogMaintenanceEventArgs = {
  homeId: string;
  itemId: string;
  actorId: string | null;
  type: MaintenanceEventType;
  detail?: string | null;
};

/**
 * Único caminho de escrita para o histórico de uma ocorrência de manutenção
 * (`maintenance_events`). Nunca lança: falha ao gravar o evento não deve
 * interromper a ação principal que o disparou (mesmo princípio do
 * `trackEvent`/`createNotification`).
 */
export async function logMaintenanceEvent(
  supabase: SupabaseClient<Database>,
  args: LogMaintenanceEventArgs,
): Promise<void> {
  try {
    const { error } = await supabase.from("maintenance_events").insert({
      home_id: args.homeId,
      item_id: args.itemId,
      actor_id: args.actorId,
      type: args.type,
      detail: args.detail ?? null,
    });
    if (error) throw error;
  } catch (error) {
    console.error("[manutencao:events]", error);
  }
}
