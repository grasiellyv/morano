import type { Database } from "@/types/database";
import type { ShoppingUnit } from "@/features/shopping/suggest";

export type EventType = Database["public"]["Enums"]["event_type"];

export type SuggestedItem = {
  name: string;
  category: string;
  quantity: number;
  unit: ShoppingUnit;
};

type ItemConfig = {
  name: string;
  category: string;
  /** Quantidade por convidado, na unidade de `unit`. */
  perGuest: number;
  unit: ShoppingUnit;
};

/** Unidades vendidas em inteiros — a quantidade sugerida arredonda para cima. */
const DISCRETE_UNITS: ReadonlySet<ShoppingUnit> = new Set(["un", "pacote", "caixa"]);

/**
 * Config fixa de categoria × quantidade por convidado, por tipo de evento — mesmo padrão de
 * `MISSIONS` (sem tabela no banco). Tipos sem entrada aqui (viagem, consulta_medica,
 * manutencao, outros) não têm sugestão: não fazem sentido escalar por "número de convidados".
 */
const EVENT_ITEM_CONFIG: Partial<Record<EventType, ItemConfig[]>> = {
  aniversario: [
    { name: "Refrigerante", category: "Bebidas", perGuest: 0.5, unit: "l" },
    { name: "Bolo", category: "Padaria", perGuest: 0.15, unit: "kg" },
    { name: "Copo descartável", category: "Descartáveis", perGuest: 1, unit: "un" },
    { name: "Guardanapo", category: "Descartáveis", perGuest: 2, unit: "un" },
  ],
  jantar: [
    { name: "Vinho", category: "Bebidas", perGuest: 0.3, unit: "l" },
    { name: "Água", category: "Bebidas", perGuest: 0.5, unit: "l" },
    { name: "Pão", category: "Padaria", perGuest: 0.1, unit: "kg" },
  ],
  visita: [
    { name: "Café", category: "Mercearia", perGuest: 0.02, unit: "kg" },
    { name: "Biscoito", category: "Mercearia", perGuest: 0.5, unit: "pacote" },
  ],
  feriado: [
    { name: "Refrigerante", category: "Bebidas", perGuest: 0.5, unit: "l" },
    { name: "Carvão", category: "Churrasco", perGuest: 0.3, unit: "kg" },
    { name: "Carne", category: "Açougue", perGuest: 0.4, unit: "kg" },
  ],
};

function roundQuantity(raw: number, unit: ShoppingUnit): number {
  if (DISCRETE_UNITS.has(unit)) return Math.max(1, Math.ceil(raw));
  return Math.max(0.01, Math.round(raw * 100) / 100);
}

/**
 * Sugere itens de compra para um evento, escalando a quantidade de cada item pelo número de
 * convidados. `guestCount` não positivo (ou não finito) não quebra: retorna lista vazia.
 */
export function suggestEventItems(guestCount: number, eventType: EventType): SuggestedItem[] {
  if (!Number.isFinite(guestCount) || guestCount <= 0) return [];
  const config = EVENT_ITEM_CONFIG[eventType];
  if (!config) return [];

  return config.map((item) => ({
    name: item.name,
    category: item.category,
    quantity: roundQuantity(item.perGuest * guestCount, item.unit),
    unit: item.unit,
  }));
}
