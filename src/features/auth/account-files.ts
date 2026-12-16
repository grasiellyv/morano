import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type HomeFile = { home_id: string; file_path: string };

/** Anexos das casas de que a pessoa participa. Falha aqui não pode impedir a exclusão da conta. */
export async function collectHomeFiles(userId: string): Promise<HomeFile[]> {
  try {
    const admin = createAdminClient();
    const { data: memberships, error } = await admin.from("home_members").select("home_id").eq("user_id", userId);
    if (error) throw error;
    const homeIds = (memberships ?? []).map((m) => m.home_id);
    if (homeIds.length === 0) return [];
    const { data, error: filesError } = await admin.from("attachments").select("home_id, file_path").in("home_id", homeIds);
    if (filesError) throw filesError;
    return data ?? [];
  } catch (error) {
    console.error("[conta:excluir:listar-arquivos]", error);
    return [];
  }
}

/** Apaga do Storage só os arquivos das casas que o banco realmente apagou (as que passaram para outra pessoa ficam). */
export async function removeFilesOfDeletedHomes(files: HomeFile[]): Promise<void> {
  if (files.length === 0) return;
  try {
    const admin = createAdminClient();
    const homeIds = [...new Set(files.map((f) => f.home_id))];
    const { data: alive, error } = await admin.from("homes").select("id").in("id", homeIds);
    if (error) throw error;
    const kept = new Set((alive ?? []).map((h) => h.id));
    const paths = files.filter((f) => !kept.has(f.home_id)).map((f) => f.file_path);
    if (paths.length === 0) return;
    const { error: removeError } = await admin.storage.from("home-files").remove(paths);
    if (removeError) throw removeError;
  } catch (error) {
    console.error("[conta:excluir:apagar-arquivos]", error);
  }
}
