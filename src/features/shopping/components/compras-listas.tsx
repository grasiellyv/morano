"use client";

import type { ShoppingCategory } from "@/features/shopping/queries-categories";
import type { ShoppingList } from "@/features/shopping/queries-lists";

type ComprasListasProps = {
  lists: ShoppingList[];
  categories: ShoppingCategory[];
};

/**
 * Stub — conteúdo real (listas nomeadas, filtro por missão, favoritas) na
 * Task 9, que promove `NamedListsSection` para dentro deste componente.
 */
export function ComprasListas({ lists }: ComprasListasProps) {
  return <div data-testid="compras-listas">Listas: {lists.length}</div>;
}
