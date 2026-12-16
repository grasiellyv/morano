import type { ActionOutcome, ActionType, ResolvedAction } from "./schemas";

/** "2026-12-17T09:00" → "17/12 às 09:00". */
const whenPt = (when?: string) =>
  when ? ` (${when.slice(8, 10)}/${when.slice(5, 7)} às ${when.slice(11)})` : "";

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
    case "CREATE_REMINDER":
      return `${label} nos lembretes${whenPt(a.when)}`;
    case "ASK_ABOUT_HOME":
      // Nunca usado na prática: buildMessage usa outcome.answer diretamente para esta ação.
      return label;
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
    CREATE_REMINDER: "Criar lembrete",
    // Nunca chamada: ASK_ABOUT_HOME sempre vai para `plan.auto`, nunca para confirmação.
    ASK_ABOUT_HOME: "Responder",
  };
  return `${verb[a.type]}: ${upperFirst(a.label)}${whenPt(a.when)}`;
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
  // ASK_ABOUT_HOME é só leitura: a resposta computada entra como peça própria,
  // nunca misturada ao "Atualizado: ..." das ações que mudam algo.
  const asked = args.done.filter((d) => d.action.type === "ASK_ABOUT_HOME");
  const rest = args.done.filter((d) => d.action.type !== "ASK_ABOUT_HOME");

  const ok = rest.filter((d) => d.ok).map((d) => actionPhrase(d.action));
  const failed = rest.filter((d) => !d.ok);
  const pieces: string[] = asked.filter((d) => d.ok && d.answer).map((d) => d.answer!);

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
