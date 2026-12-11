/**
 * "Precisa de atenção": itens pendentes (nunca em_andamento), prioridade
 * alta primeiro. Extraído como função pura para ser testável sem precisar
 * renderizar JSX — ver Review Focus da Task 8.
 */

type AttentionItem = {
  status: string;
  priority?: "baixa" | "media" | "alta";
};

const PRIORITY_WEIGHT: Record<"alta" | "media" | "baixa", number> = {
  alta: 0,
  media: 1,
  baixa: 2,
};

export function filterNeedsAttention<T extends AttentionItem>(items: T[]): T[] {
  return items
    .filter((item) => item.status === "pendente")
    .sort((a, b) => priorityWeight(a.priority) - priorityWeight(b.priority));
}

function priorityWeight(priority: AttentionItem["priority"]): number {
  return priority ? PRIORITY_WEIGHT[priority] : Number.MAX_SAFE_INTEGER;
}
