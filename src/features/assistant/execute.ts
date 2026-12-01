import "server-only";
import type { FormState } from "@/features/auth/form-state";
import { addItem, togglePurchased } from "@/features/shopping/actions";
import { completeOccurrence } from "@/features/tasks/actions";
import { createMaintenanceItem, updateMaintenanceStatus } from "@/features/manutencao/actions";
import type { ActionOutcome, ResolvedAction } from "./schemas";

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

const IDLE: FormState = { status: "idle" };

/** Primeira mensagem útil de erro de uma action (campo ou geral). */
function errorOf(state: FormState): string {
  return state.message ?? Object.values(state.fieldErrors ?? {})[0] ?? "erro inesperado";
}

async function run(action: ResolvedAction): Promise<FormState> {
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
  }
}

/**
 * Executa pelas MESMAS server actions do app (permissões por membro, escopo de cômodos,
 * soma de quantidades, notificações, telemetria e revalidação). Nada é gravado direto
 * nas tabelas. Uma ação que falha não derruba as outras.
 */
export async function executeActions(actions: ResolvedAction[]): Promise<ActionOutcome[]> {
  return Promise.all(
    actions.map(async (action): Promise<ActionOutcome> => {
      if (action.type.startsWith("COMPLETE_") && !action.targetId) {
        return { action, ok: false, error: "item não encontrado" };
      }
      try {
        const state = await run(action);
        return state.status === "success" || state.status === "idle"
          ? { action, ok: state.status === "success" }
          : { action, ok: false, error: errorOf(state) };
      } catch {
        return { action, ok: false, error: "erro inesperado" };
      }
    }),
  );
}
