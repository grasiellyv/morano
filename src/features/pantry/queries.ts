import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { Unit } from "@/features/recipes/schemas";

export type PantryState = "ok" | "low" | "critical";

export type PantryItem = {
  id: string;
  name: string;
  unit: Unit;
  quantity: number;
  lowThreshold: number;
  state: PantryState;
};

function stateOf(quantity: number, lowThreshold: number): PantryState {
  if (quantity <= 0) return "critical";
  return quantity <= lowThreshold ? "low" : "ok";
}

export async function getPantryItems(
  supabase: SupabaseClient<Database>,
  homeId: string,
): Promise<PantryItem[]> {
  const { data, error } = await supabase
    .from("pantry_items")
    .select("id, name, unit, quantity, low_threshold")
    .eq("home_id", homeId)
    .order("name", { ascending: true })
    .limit(1000);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    unit: r.unit,
    quantity: r.quantity,
    lowThreshold: r.low_threshold,
    state: stateOf(r.quantity, r.low_threshold),
  }));
}
