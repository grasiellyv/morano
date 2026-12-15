import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { CareItemKind } from "@/features/pets/schemas";

export type CareItem = {
  id: string;
  pet_id: string;
  kind: CareItemKind;
  name: string;
  dose: string | null;
  schedule: string | null;
  created_at: string;
};

/** Cuidados (remédio/outro) de um animal, do mais antigo para o mais novo. */
export async function getCareItems(
  supabase: SupabaseClient<Database>,
  petId: string,
): Promise<CareItem[]> {
  const { data, error } = await supabase
    .from("pet_care_items")
    .select("id, pet_id, kind, name, dose, schedule, created_at")
    .eq("pet_id", petId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as CareItem[];
}
