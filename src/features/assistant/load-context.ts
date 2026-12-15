import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { addDaysStr } from "@/lib/dates";
import { formatContext, type ContextInput } from "./context";
import type { HomeCounts } from "./schemas";

/** Tetos por seção: contexto pequeno = menos tokens (e o modelo erra menos). */
const LIMIT_SHOPPING = 60;
const LIMIT_OCCURRENCES = 40;
const LIMIT_MAINTENANCE = 30;

/**
 * Só o que está em aberto, só id + nome. Ocorrências: pendentes até hoje (atrasadas
 * incluídas), de tarefas ativas. Três consultas em paralelo.
 */
export async function loadContext(
  supabase: SupabaseClient<Database>,
  homeId: string,
  /** Data local de hoje na casa (yyyy-MM-dd). */
  today: string,
) {
  const [shopping, occurrences, maintenance] = await Promise.all([
    supabase
      .from("shopping_items")
      .select("id, name", { count: "exact" })
      .eq("home_id", homeId)
      .eq("is_purchased", false)
      .order("created_at", { ascending: false })
      .limit(LIMIT_SHOPPING),
    supabase
      .from("task_occurrences")
      .select("id, scheduled_for, task:tasks!inner(title, status)", { count: "exact" })
      .eq("home_id", homeId)
      .eq("status", "pending")
      .lte("scheduled_for", today)
      .eq("task.status", "active")
      .gte("scheduled_for", addDaysStr(today, -30))
      .order("scheduled_for", { ascending: false })
      .limit(LIMIT_OCCURRENCES),
    supabase
      .from("maintenance_items")
      .select("id, title", { count: "exact" })
      .eq("home_id", homeId)
      .in("status", ["pendente", "em_andamento"])
      .order("created_at", { ascending: false })
      .limit(LIMIT_MAINTENANCE),
  ]);

  const input: ContextInput = {
    shopping: (shopping.data ?? []).map((r) => ({ id: r.id, label: r.name })),
    occurrences: ((occurrences.data ?? []) as unknown as { id: string; task: { title: string } | null }[])
      .filter((r) => r.task)
      .map((r) => ({ id: r.id, label: r.task!.title })),
    maintenance: (maintenance.data ?? []).map((r) => ({ id: r.id, label: r.title })),
  };
  const { text, aliases } = formatContext(input);
  // Contagens exatas (via `{ count: "exact" }`, na mesma requisição), não limitadas pelo
  // LIMIT de cada seção — reaproveitadas por ASK_ABOUT_HOME em execute.ts sem nenhuma query
  // nova. Se o Postgrest não devolver a contagem (count: null), cai pro length capado.
  const counts: HomeCounts = {
    shopping: shopping.count ?? input.shopping.length,
    occurrences: occurrences.count ?? input.occurrences.length,
    maintenance: maintenance.count ?? input.maintenance.length,
  };
  return { text, aliases, counts };
}
