import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/** Todos os lembretes vencidos. Só com o client admin (a função é exclusiva de service_role). */
export async function runDueReminders(supabase: SupabaseClient<Database>): Promise<{ notified: number }> {
  const { data, error } = await supabase.rpc("dispatch_due_reminders");
  if (error) throw new Error("dispatch_due_reminders falhou", { cause: error });
  return { notified: data ?? 0 };
}

/**
 * Só os de quem está logado, ao abrir Início, Notificações ou Lembretes. É o que faz o aviso
 * aparecer na hora certa para quem está usando o app (o cron da Vercel é diário). Nunca lança.
 */
export async function dispatchMyDueReminders(supabase: SupabaseClient<Database>): Promise<void> {
  try {
    const { error } = await supabase.rpc("dispatch_my_due_reminders");
    if (error) console.error("[reminders:dispatch]", error);
  } catch (error) {
    console.error("[reminders:dispatch]", error);
  }
}
