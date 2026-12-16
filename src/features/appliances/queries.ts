import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { ApplianceCategory } from "./schemas";

export type Appliance = {
  id: string;
  name: string;
  category: ApplianceCategory;
  room_id: string | null;
  room: { name: string } | null;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  purchase_date: string | null;
  warranty_until: string | null;
  notes: string | null;
};

const COLUMNS = "id, name, category, room_id, room:rooms(name), brand, model, serial_number, purchase_date, warranty_until, notes";

/** Equipamentos da casa. O filtro por casa é obrigatório: a pessoa pode morar em várias. */
export async function getAppliances(supabase: SupabaseClient<Database>, homeId: string): Promise<Appliance[]> {
  const { data, error } = await supabase
    .from("appliances")
    .select(COLUMNS)
    .eq("home_id", homeId)
    .is("archived_at", null)
    .order("name");
  if (error) throw error;
  return (data ?? []) as unknown as Appliance[];
}

export async function getAppliance(supabase: SupabaseClient<Database>, homeId: string, id: string): Promise<Appliance | null> {
  const { data, error } = await supabase.from("appliances").select(COLUMNS).eq("home_id", homeId).eq("id", id).maybeSingle();
  if (error) throw error;
  return data as unknown as Appliance | null;
}

export type ApplianceMaintenance = { id: string; title: string; status: string; created_at: string };

export async function getApplianceMaintenance(supabase: SupabaseClient<Database>, homeId: string, applianceId: string): Promise<ApplianceMaintenance[]> {
  const { data, error } = await supabase
    .from("maintenance_items")
    .select("id, title, status, created_at")
    .eq("home_id", homeId)
    .eq("appliance_id", applianceId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw error;
  return data ?? [];
}

export type ApplianceFile = { id: string; name: string; kind: "photo" | "document"; url: string | null };

/** Anexos do equipamento, com link temporário (10 min): o bucket é privado. */
export async function getApplianceFiles(supabase: SupabaseClient<Database>, homeId: string, applianceId: string): Promise<ApplianceFile[]> {
  const { data, error } = await supabase
    .from("attachments")
    .select("id, file_name, file_path, kind")
    .eq("home_id", homeId)
    .eq("appliance_id", applianceId)
    .order("created_at");
  if (error) throw error;
  if (!data?.length) return [];

  const { data: signed } = await supabase.storage.from("home-files").createSignedUrls(data.map((f) => f.file_path), 600);
  const urls = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  return data.map((f) => ({ id: f.id, name: f.file_name, kind: f.kind, url: urls.get(f.file_path) || null }));
}

/** A casa pode receber anexos? Depende do plano de quem a criou; o banco é quem garante. */
export async function homeAllowsAttachments(supabase: SupabaseClient<Database>, homeId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("home_allows_attachments", { p_home_id: homeId });
  if (error) throw error;
  return data === true;
}
