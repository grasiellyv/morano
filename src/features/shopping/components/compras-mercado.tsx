"use client";

import { useState } from "react";
import type { ShoppingItem } from "@/features/shopping/queries";
import type { ShoppingCategory } from "@/features/shopping/queries-categories";
import type { HistoryProduct } from "@/features/shopping/dedupe";

type ComprasMercadoProps = {
  pending: ShoppingItem[];
  purchased: ShoppingItem[];
  categories: ShoppingCategory[];
  history: HistoryProduct[];
};

/**
 * Stub — conteúdo real (agrupamento por missão, filtro, HistoryRecover,
 * comprados) na Task 8. O `useState` abaixo existe só para o teste do shell
 * (Step 1(e)) provar que a troca de segmento desmonta este componente em vez
 * de só escondê-lo; some quando a Task 8 substituir o corpo por implementação
 * real.
 */
export function ComprasMercado({ pending }: ComprasMercadoProps) {
  const [clicks, setClicks] = useState(0);
  return (
    <div data-testid="compras-mercado">
      Mercado: {pending.length}
      <button type="button" onClick={() => setClicks((c) => c + 1)}>stub-click</button>
      <span data-testid="stub-clicks">{clicks}</span>
    </div>
  );
}
