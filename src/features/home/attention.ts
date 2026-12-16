import { formatDate, warrantyStatus } from "@/features/appliances/warranty";
import { formatShortDate } from "@/features/tasks/rotina-format";
import { MISSION_LABELS, type Mission } from "@/features/shopping/schemas";

/** O que pede atenção no Início: atrasadas, compras urgentes, reposições vencendo, manutenção. */
export type AttentionItem = {
  key: string;
  kind: "task" | "shopping" | "reorder" | "maintenance" | "warranty";
  href: string;
  title: string;
  meta: string;
  badge: string;
  tone: "warn" | "amber" | "neutral";
};

export function buildAttention({
  overdue,
  shoppingPending,
  reorder,
  maintenance,
  appliances = [],
  today,
  assigneeName,
}: {
  appliances?: Array<{ id: string; name: string; warranty_until: string | null }>;
  overdue: Array<{ id: string; assigned_to: string | null; scheduled_for: string; task: { title: string } }>;
  shoppingPending: Array<{ id: string; name: string; priority: string | null; mission: string | null }>;
  reorder: Array<{ id: string; name: string; list_name: string; due_date: string; overdue: boolean }>;
  maintenance: Array<{ id: string; title: string; status: string; room?: { name: string } | null }>;
  today: string;
  assigneeName: (id: string | null) => string | null;
}): AttentionItem[] {
  return [
    ...overdue.map((o): AttentionItem => {
      const who = assigneeName(o.assigned_to);
      return {
        key: `t-${o.id}`,
        kind: "task",
        href: `/rotina/ocorrencia/${o.id}`,
        title: o.task.title,
        meta: [who ? `Responsável: ${who}` : null, `Era para ${formatShortDate(o.scheduled_for)}`].filter(Boolean).join(" · "),
        badge: "Atrasada",
        tone: "warn",
      };
    }),
    ...shoppingPending
      .filter((i) => i.priority === "urgente")
      .map((i): AttentionItem => ({
        key: `s-${i.id}`,
        kind: "shopping",
        href: "/compras",
        title: i.name,
        meta: [i.mission ? MISSION_LABELS[i.mission as Mission] : null, "Compras"].filter(Boolean).join(" · "),
        badge: "Urgente",
        tone: "warn",
      })),
    ...reorder
      .filter((r) => r.overdue || r.due_date <= today)
      .map((r): AttentionItem => ({
        key: `r-${r.id}`,
        kind: "reorder",
        href: "/compras",
        title: r.name,
        meta: `Reposição · ${r.list_name}`,
        badge: r.overdue ? "Atrasada" : "Hoje",
        tone: r.overdue ? "warn" : "amber",
      })),
    ...maintenance
      .filter((m) => m.status === "pendente")
      .map((m): AttentionItem => ({
        key: `m-${m.id}`,
        kind: "maintenance",
        href: "/manutencao",
        title: m.title,
        meta: ["Manutenção", m.room?.name].filter(Boolean).join(" · "),
        badge: "Pendente",
        tone: "neutral",
      })),
    ...appliances.flatMap((a): AttentionItem[] => {
      if (!a.warranty_until || warrantyStatus(a.warranty_until, today).kind !== "expiring") return [];
      return [
        {
          key: `w-${a.id}`,
          kind: "warranty",
          href: `/casa/equipamentos/${a.id}`,
          title: a.name,
          meta: `Garantia até ${formatDate(a.warranty_until)}`,
          badge: "Garantia",
          tone: "amber",
        },
      ];
    }),
  ];
}

/**
 * Notificações que podem completar a lista de Avisos. `task_due_today` fica de fora: é gerada a
 * partir de uma tarefa que o Início já mostra (em Avisos se atrasada, em Hoje se é do dia), então
 * só repetiria a mesma coisa. Ela continua em /notificacoes.
 */
export function homeNoticeNotifications<T extends { type: string }>(notifications: T[]): T[] {
  return notifications.filter((n) => n.type !== "task_due_today");
}
