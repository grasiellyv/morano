import type { ActionOutcome, ActionType, ResolvedAction } from "./schemas";

const upperFirst = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/** Fragmento por ação, no estilo "Beterraba marcado como comprado". Determinístico, sem LLM. */
export function actionPhrase(a: ResolvedAction): string {
  const label = upperFirst(a.label);
  switch (a.type) {
    case "COMPLETE_SHOPPING_ITEM":
      return `${label} marcado como comprado`;
    case "COMPLETE_OCCURRENCE":
      return `${label} concluído`;
    case "COMPLETE_MAINTENANCE":
      return `${label} resolvido`;
    case "CREATE_SHOPPING_ITEM":
      return `${label} adicionado à lista de compras`;
    case "CREATE_MAINTENANCE":
      return `${label} registrado em manutenção`;
  }
}

/** Pergunta de confirmação para ações de baixa confiança. */
export function confirmPhrase(a: ResolvedAction): string {
  const verb: Record<ActionType, string> = {
    COMPLETE_SHOPPING_ITEM: "Marcar como comprado",
    COMPLETE_OCCURRENCE: "Concluir tarefa",
    COMPLETE_MAINTENANCE: "Resolver manutenção",
    CREATE_SHOPPING_ITEM: "Adicionar às compras",
    CREATE_MAINTENANCE: "Registrar em manutenção",
  };
  return `${verb[a.type]}: ${upperFirst(a.label)}`;
}

/** Junta frases: "A, B e C". */
function joinPt(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} e ${parts[parts.length - 1]}`;
}

export function buildMessage(args: {
  done: ActionOutcome[];
  pendingCount: number;
  unrecognized: string | null;
}): string {
  const ok = args.done.filter((d) => d.ok).map((d) => actionPhrase(d.action));
  const failed = args.done.filter((d) => !d.ok);
  const pieces: string[] = [];

  if (ok.length) pieces.push(`Atualizado: ${joinPt(ok)}.`);
  for (const f of failed) {
    pieces.push(`Não consegui: ${f.action.label}${f.error ? ` (${f.error})` : ""}.`);
  }
  if (args.pendingCount > 0) {
    pieces.push(
      args.pendingCount === 1
        ? "Preciso da sua confirmação em 1 item."
        : `Preciso da sua confirmação em ${args.pendingCount} itens.`,
    );
  }
  if (args.unrecognized) pieces.push(`Não entendi: “${args.unrecognized}”.`);
  if (pieces.length === 0) return "Não encontrei nada para atualizar. Tente descrever de outro jeito.";
  return pieces.join(" ");
}
