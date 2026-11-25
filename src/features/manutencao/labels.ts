import type { Database } from "@/types/database";

/** Definições únicas dos enums de manutenção: toda outra parte do módulo importa daqui. */
export type MaintenanceType = Database["public"]["Enums"]["maintenance_type"];
export type MaintenanceEventType = Database["public"]["Enums"]["maintenance_event_type"];

export const MAINTENANCE_PRIORITY_LABEL: Record<"baixa" | "media" | "alta", string> = {
  baixa: "Baixa",
  media: "Média",
  alta: "Alta",
};

export const MAINTENANCE_TYPE_LABEL: Record<MaintenanceType, string> = {
  hidraulica: "Hidráulica",
  eletrica: "Elétrica",
  climatizacao: "Climatização",
  estrutura: "Estrutura",
  eletrodomesticos: "Eletrodomésticos",
  outros: "Outros",
};

// Mesmos rótulos dos badges de status em maintenance-item-card.tsx.
const ITEM_STATUS_LABEL: Record<string, string> = {
  pendente: "Pendente",
  em_andamento: "Em andamento",
  concluido: "Concluído",
  cancelado: "Cancelado",
};

/** Texto da linha da timeline de uma ocorrência. `detail` depende do tipo do evento. */
export function MAINTENANCE_EVENT_LABEL(
  type: MaintenanceEventType,
  detail: string | null,
): { title: string; meta: string | null } {
  switch (type) {
    case "created":
      return { title: "Ocorrência registrada", meta: null };
    case "assigned":
      return { title: "Responsável definido", meta: detail };
    case "unassigned":
      return { title: "Responsável removido", meta: null };
    case "status_changed":
      return {
        title: "Status alterado",
        meta: detail === null ? null : (ITEM_STATUS_LABEL[detail] ?? detail),
      };
    case "note_added":
      return { title: "Nota adicionada", meta: detail };
  }
}
