import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const BUCKET = "home-files";
const PAGE = 1000;

/** Quantas casas pendentes o cron tenta por execução, e por quanto tempo começa casas novas. */
const RETRY_BATCH = 50;
const RETRY_BUDGET_MS = 10_000;

/** Casas de que a pessoa participa. Lança se não der para listar: sem isso a conta não pode ser apagada. */
export async function collectHomeIds(userId: string): Promise<string[]> {
  const { data, error } = await createAdminClient().from("home_members").select("home_id").eq("user_id", userId);
  if (error) throw error;
  return (data ?? []).map((m) => m.home_id);
}

type Admin = ReturnType<typeof createAdminClient>;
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

type Pending = { home_id: string; attempts: number };

/** Apaga os arquivos de uma casa pendente. Só sai da fila se deu certo; se não, conta a tentativa para o cron repetir. */
async function cleanHome(admin: Admin, { home_id, attempts }: Pending): Promise<boolean> {
  try {
    const bucket = admin.storage.from(BUCKET);
    const paths = await listObjects(bucket, home_id);
    for (let i = 0; i < paths.length; i += PAGE) {
      const { error } = await bucket.remove(paths.slice(i, i + PAGE));
      if (error) throw error;
    }
    const { error } = await admin.from("home_files_cleanup").delete().eq("home_id", home_id);
    if (error) throw error;
    return true;
  } catch (error) {
    console.error("[conta:excluir:apagar-arquivos]", home_id, error);
    await admin
      .from("home_files_cleanup")
      .update({ attempts: attempts + 1, last_attempt_at: new Date().toISOString() })
      .eq("home_id", home_id);
    return false;
  }
}

/**
 * Apaga do Storage os arquivos das casas que o banco realmente apagou. Quem diz quais foram é a fila
 * `home_files_cleanup`, preenchida por trigger na transação da exclusão (casas que continuam não entram).
 * Nunca lança: a conta já foi apagada e o que sobrar o cron tenta de novo.
 */
export async function removeFilesOfDeletedHomes(homeIds: string[]): Promise<void> {
  if (homeIds.length === 0) return;
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.from("home_files_cleanup").select("home_id, attempts").in("home_id", homeIds);
    if (error) throw error;
    for (const pending of data ?? []) await cleanHome(admin, pending);
  } catch (error) {
    console.error("[conta:excluir:apagar-arquivos]", error);
  }
}

/** Repete as limpezas que falharam (cron diário). `null` se a fila não pôde ser lida. */
export async function retryPendingHomeFilesCleanup(): Promise<{ cleaned: number; failed: number } | null> {
  try {
    const admin = createAdminClient();
    // As nunca tentadas e as tentadas há mais tempo primeiro: uma casa que sempre falha não trava a fila.
    const { data, error } = await admin
      .from("home_files_cleanup")
      .select("home_id, attempts")
      .order("last_attempt_at", { ascending: true, nullsFirst: true })
      .limit(RETRY_BATCH);
    if (error) throw error;
    const deadline = Date.now() + RETRY_BUDGET_MS;
    const result = { cleaned: 0, failed: 0 };
    for (const pending of data ?? []) {
      if (Date.now() > deadline) break;
      if (await cleanHome(admin, pending)) result.cleaned++;
      else result.failed++;
    }
    return result;
  } catch (error) {
    console.error("[cron:limpar-arquivos]", error);
    return null;
  }
}
