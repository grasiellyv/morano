import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const BUCKET = "home-files";
const PAGE = 1000;

/** Casas de que a pessoa participa. Falha aqui não pode impedir a exclusão da conta. */
export async function collectHomeIds(userId: string): Promise<string[]> {
  try {
    const { data, error } = await createAdminClient().from("home_members").select("home_id").eq("user_id", userId);
    if (error) throw error;
    return (data ?? []).map((m) => m.home_id);
  } catch (error) {
    console.error("[conta:excluir:listar-casas]", error);
    return [];
  }
}

type Bucket = ReturnType<ReturnType<typeof createAdminClient>["storage"]["from"]>;

/** Todos os objetos sob `prefix`, entrando nas subpastas. Lê o bucket, não a tabela de anexos: um objeto pode existir sem registro. */
async function listObjects(bucket: Bucket, prefix: string): Promise<string[]> {
  const paths: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await bucket.list(prefix, { limit: PAGE, offset });
    if (error) throw error;
    for (const entry of data ?? []) {
      const path = `${prefix}/${entry.name}`;
      // O Storage devolve pastas sem id.
      if (entry.id) paths.push(path);
      else paths.push(...(await listObjects(bucket, path)));
    }
    if ((data ?? []).length < PAGE) return paths;
  }
}

/** Apaga do Storage os arquivos das casas que o banco realmente apagou (as que passaram para outra pessoa ficam). */
export async function removeFilesOfDeletedHomes(homeIds: string[]): Promise<void> {
  if (homeIds.length === 0) return;
  try {
    const admin = createAdminClient();
    const { data: alive, error } = await admin.from("homes").select("id").in("id", homeIds);
    if (error) throw error;
    const kept = new Set((alive ?? []).map((h) => h.id));
    const bucket = admin.storage.from(BUCKET);
    for (const homeId of homeIds) {
      if (kept.has(homeId)) continue;
      // Uma casa que falhe não impede a limpeza das outras.
      try {
        const paths = await listObjects(bucket, homeId);
        for (let i = 0; i < paths.length; i += PAGE) {
          const { error: removeError } = await bucket.remove(paths.slice(i, i + PAGE));
          if (removeError) throw removeError;
        }
      } catch (homeError) {
        console.error("[conta:excluir:apagar-arquivos]", homeId, homeError);
      }
    }
  } catch (error) {
    console.error("[conta:excluir:apagar-arquivos]", error);
  }
}
