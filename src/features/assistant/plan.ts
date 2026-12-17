import {
  AUTO_CONFIDENCE,
  MAX_ACTIONS,
  type ActionType,
  type ModelOutput,
  type ResolvedAction,
} from "./schemas";

export type AliasKind = "shopping" | "occurrence" | "maintenance";
export type AliasEntry = { id: string; label: string; kind: AliasKind };
/** Apelido (s1, t2, m3) → registro real. Montado junto com o contexto. */
export type AliasMap = Map<string, AliasEntry>;

const COMPLETE_KIND: Partial<Record<ActionType, AliasKind>> = {
  COMPLETE_SHOPPING_ITEM: "shopping",
  COMPLETE_OCCURRENCE: "occurrence",
  COMPLETE_MAINTENANCE: "maintenance",
};

export type Plan = {
  /** Confiança suficiente: executa direto. */
  auto: ResolvedAction[];
  /** Pouca confiança: o usuário confirma na tela. */
  confirm: ResolvedAction[];
  /** Conclusões cujo alvo não existe no contexto (apelido inventado/ausente). */
  unresolved: string[];
};

/** Radicais das palavras, sem acento nem caixa: "Banheiros" e "banheiro" dão o mesmo. */
function stems(text: string): Set<string> {
  const words = text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u);
  return new Set(words.filter((w) => w.length >= 3).map((w) => w.slice(0, 5)));
}

/**
 * A frase da pessoa sustenta esta ação? O contexto traz nomes escritos por outros moradores,
 * que podem conter instruções ao modelo, e a `confidence` é informada pelo próprio modelo.
 * Vale uma palavra do nome que esteja na frase e que não se repita nos outros itens da lista.
 */
function isGrounded(label: string, said: Set<string>, aliases: AliasMap): boolean {
  const others = [...aliases.values()].filter((e) => e.label !== label).map((e) => stems(e.label));
  return [...stems(label)].some((w) => said.has(w) && !others.some((o) => o.has(w)));
}

/** Troca apelidos por UUIDs e separa o que roda sozinho do que pede confirmação. */
export function planActions(output: ModelOutput, aliases: AliasMap, userText: string): Plan {
  const plan: Plan = { auto: [], confirm: [], unresolved: [] };
  const seen = new Set<string>();
  const said = stems(userText);

  for (const a of output.actions.slice(0, MAX_ACTIONS)) {
    // Pergunta de só leitura: sem risco, nunca pede confirmação, qualquer que seja a confiança.
    if (a.type === "ASK_ABOUT_HOME") {
      plan.auto.push({ type: a.type, targetId: null, label: a.label });
      continue;
    }

    const wantedKind = COMPLETE_KIND[a.type];
    let resolved: ResolvedAction;

    if (wantedKind) {
      const entry = a.targetId ? aliases.get(a.targetId.toLowerCase()) : undefined;
      if (!entry || entry.kind !== wantedKind) {
        plan.unresolved.push(a.label);
        continue;
      }
      // O nome mostrado vem do banco, não do modelo.
      resolved = { type: a.type, targetId: entry.id, label: entry.label };
    } else if (a.type === "CREATE_REMINDER") {
      if (!a.when || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(a.when)) {
        plan.unresolved.push(a.label);
        continue;
      }
      resolved = { type: a.type, targetId: null, label: a.label, when: a.when };
    } else {
      resolved = { type: a.type, targetId: null, label: a.label };
    }

    const key = `${resolved.type}:${resolved.targetId ?? resolved.label.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const sure = a.confidence >= AUTO_CONFIDENCE && isGrounded(resolved.label, said, aliases);
    (sure ? plan.auto : plan.confirm).push(resolved);
  }
  return plan;
}
