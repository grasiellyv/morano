import type { AliasKind, AliasMap } from "./plan";

export type ContextRow = { id: string; label: string };
export type ContextInput = {
  shopping: ContextRow[];
  occurrences: ContextRow[];
  maintenance: ContextRow[];
};

const SECTIONS: { key: keyof ContextInput; kind: AliasKind; prefix: string; title: string }[] = [
  { key: "shopping", kind: "shopping", prefix: "s", title: "Compras pendentes" },
  { key: "occurrences", kind: "occurrence", prefix: "t", title: "Tarefas abertas" },
  { key: "maintenance", kind: "maintenance", prefix: "m", title: "Manutenção aberta" },
];

/**
 * Contexto ultracompacto: "s1: Beterraba". Apelidos curtos custam ~2 tokens contra
 * ~20 de um UUID, e o modelo não consegue "inventar" um UUID válido.
 */
export function formatContext(input: ContextInput): { text: string; aliases: AliasMap } {
  const aliases: AliasMap = new Map();
  const blocks: string[] = [];

  for (const s of SECTIONS) {
    const rows = input[s.key];
    if (rows.length === 0) continue;
    const lines = rows.map((row, i) => {
      const alias = `${s.prefix}${i + 1}`;
      const label = row.label.replace(/\s+/g, " ").trim();
      aliases.set(alias, { id: row.id, label, kind: s.kind });
      return `${alias}: ${label}`;
    });
    blocks.push(`${s.title}:\n${lines.join("\n")}`);
  }

  return { text: blocks.join("\n"), aliases };
}
