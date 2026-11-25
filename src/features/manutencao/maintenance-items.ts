import {
  parseProductItems,
  type EventItemInput,
  type LinkedEventItem,
} from "@/features/events/event-items";

export const MAX_MAINTENANCE_ITEMS = 10;

/** Mesmo shape de EventItemInput; alias para o módulo não importar de `events`. */
export type MaintenanceItemInput = EventItemInput;

/** Mesmo shape de LinkedEventItem; alias para o módulo não importar de `events`. */
export type LinkedMaintenanceItem = LinkedEventItem;

/** Lê o campo `items` (JSON) do formulário de ocorrência. Vazio = nenhum item. */
export function parseMaintenanceItems(raw: string | null | undefined) {
  return parseProductItems(raw, { max: MAX_MAINTENANCE_ITEMS, noun: "ocorrência" });
}
