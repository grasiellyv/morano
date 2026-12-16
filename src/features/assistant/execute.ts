import "server-only";
import type { FormState } from "@/features/auth/form-state";
import { addItem, togglePurchased } from "@/features/shopping/actions";
import { completeOccurrence } from "@/features/tasks/actions";
import { createMaintenanceItem, updateMaintenanceStatus } from "@/features/manutencao/actions";
import { createReminder } from "@/features/reminders/actions";
import type { ActionOutcome, ActionType, HomeCounts, ResolvedAction } from "./schemas";

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

const IDLE: FormState = { status: "idle" };
const EMPTY_COUNTS: HomeCounts = { shopping: 0, occurrences: 0, maintenance: 0 };

/** Primeira mensagem útil de erro de uma action (campo ou geral). */
function errorOf(state: FormState): string {
  return state.message ?? Object.values(state.fieldErrors ?? {})[0] ?? "erro inesperado";
}

/**
 * Resposta determinística para ASK_ABOUT_HOME, a partir das contagens que `loadContext`
 * já carrega (nível de casa, sem nenhuma query de agregação por responsável).
 */
export function buildAskAboutHomeAnswer(counts: HomeCounts): string {
  const items = (n: number) => `${n} ${n === 1 ? "item" : "itens"}`;
  const plural = (n: number, singular: string, pluralWord: string) => `${n} ${n === 1 ? singular : pluralWord}`;
  return (
    `Você tem ${items(counts.shopping)} de compra pendente${counts.shopping === 1 ? "" : "s"}, ` +
    `${plural(counts.occurrences, "tarefa", "tarefas")} em aberto e ` +
    `${items(counts.maintenance)} de manutenção em aberto.`
  );
}

/** Ação que passa por uma server action real (tudo exceto a pergunta de só leitura). */
type ExecutableAction = ResolvedAction & { type: Exclude<ActionType, "ASK_ABOUT_HOME"> };

async function run(action: ExecutableAction): Promise<FormState> {
  switch (action.type) {
    case "COMPLETE_SHOPPING_ITEM":
      return togglePurchased(IDLE, form({ id: action.targetId ?? "", is_purchased: "true" }));
    case "COMPLETE_OCCURRENCE":
      return completeOccurrence(IDLE, form({ occurrence_id: action.targetId ?? "" }));
    case "COMPLETE_MAINTENANCE":
      return updateMaintenanceStatus(IDLE, form({ id: action.targetId ?? "", status: "concluido" }));
    case "CREATE_SHOPPING_ITEM":
      return addItem(IDLE, form({ name: action.label }));
    case "CREATE_MAINTENANCE":
      return createMaintenanceItem(IDLE, form({ title: action.label }));
    case "CREATE_REMINDER": {
      const res = await createReminder({
        title: action.label,
        kind: "livre",
        taskId: null,
        dueLocal: action.when ?? "",
        leadMinutes: 0,
        repeat: "nenhuma",
      });
      return res.ok ? { status: "success" } : { status: "error", message: res.message };
    }
  }
}

/**
 * Executa pelas MESMAS server actions do app (permissões por membro, escopo de cômodos,
 * soma de quantidades, notificações, telemetria e revalidação). Nada é gravado direto
 * nas tabelas. Uma ação que falha não derruba as outras.
 *
 * `counts` é opcional: só é usado por ASK_ABOUT_HOME, e essa ação nunca aparece no caminho
 * de confirmação (`{ confirm }`, em route.ts), que executa sem recarregar o contexto.
 */
export async function executeActions(actions: ResolvedAction[], counts?: HomeCounts): Promise<ActionOutcome[]> {
  return Promise.all(
    actions.map(async (action): Promise<ActionOutcome> => {
      if (action.type === "ASK_ABOUT_HOME") {
        return { action, ok: true, answer: buildAskAboutHomeAnswer(counts ?? EMPTY_COUNTS) };
      }
      if (action.type.startsWith("COMPLETE_") && !action.targetId) {
        return { action, ok: false, error: "item não encontrado" };
      }
      try {
        // `action.type` já foi narrowed (não é "ASK_ABOUT_HOME") pelo retorno antecipado acima,
        // mas TS não propaga esse narrowing para o objeto inteiro (não é uma union discriminada).
        const state = await run(action as ExecutableAction);
        return state.status === "success" || state.status === "idle"
          ? { action, ok: state.status === "success" }
          : { action, ok: false, error: errorOf(state) };
      } catch {
        return { action, ok: false, error: "erro inesperado" };
      }
    }),
  );
}
