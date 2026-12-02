import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/shopping/actions", () => ({
  togglePurchased: vi.fn(async () => ({ status: "success" })),
  finalizarCompra: vi.fn(async () => ({ status: "success" })),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

import { ShoppingMode } from "./shopping-mode";
import type { ShoppingItem } from "@/features/shopping/queries";

const baseItem: ShoppingItem = {
  id: "0", name: "Item", category_id: null, category: null, notes: null, room_id: null, room: null,
  quantity: 1, unit: "un", is_purchased: false, purchased_at: null, created_at: "", updated_at: "",
  mission: "abastecimento", priority: "normal", created_by: null, added_by_name: null,
  purchased_by: null, purchased_by_name: null, event: null,
};

describe("ShoppingMode — subsistema de filtro por missão", () => {
  it("título é dinâmico: 'Mercado do mês' em Tudo, nome da missão quando filtrado", async () => {
    const pending = [{ ...baseItem, id: "1", name: "Arroz", mission: "abastecimento" as const }];
    render(<ShoppingMode pending={pending} purchased={[]} categories={[]} />);
    expect(screen.getByText("Mercado do mês", { selector: ".mm-title" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /abastecimento/i }));
    // Seletor explícito: a própria barra `.mm-mchip` também mostra "Abastecimento" (chip
    // + contador) e, sem `selector`, `getByText` encontraria as duas ocorrências — o chip
    // continua visível mesmo com o filtro ativo, só o título (`.mm-title`) é o que importa aqui.
    expect(screen.getByText("Abastecimento", { selector: ".mm-title" })).toBeInTheDocument();
  });

  it("contador e progresso recalculam pelo escopo filtrado, não pelo total", async () => {
    const pending = [
      { ...baseItem, id: "1", name: "Arroz", mission: "abastecimento" as const },
      { ...baseItem, id: "2", name: "Presente", mission: "ocasiao" as const },
    ];
    const purchased = [{ ...baseItem, id: "3", name: "Feijão", mission: "abastecimento" as const, is_purchased: true }];
    render(<ShoppingMode pending={pending} purchased={purchased} categories={[]} />);
    expect(screen.getByText("1 / 3")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /abastecimento/i }));
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
  });

  it("etiqueta de missão no item só aparece com filtro Tudo", async () => {
    const pending = [{ ...baseItem, id: "1", name: "Arroz", mission: "abastecimento" as const }];
    render(<ShoppingMode pending={pending} purchased={[]} categories={[]} />);
    expect(screen.getByText("Abastecimento", { selector: ".mm-tag" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /abastecimento/i }));
    expect(screen.queryByText("Abastecimento", { selector: ".mm-tag" })).not.toBeInTheDocument();
  });

  it("mostra todas as 4 missões + chip 'Tudo' na barra, com o total de pendentes", () => {
    const pending = [
      { ...baseItem, id: "1", name: "Arroz", mission: "abastecimento" as const },
      { ...baseItem, id: "2", name: "Presente", mission: "ocasiao" as const },
    ];
    render(<ShoppingMode pending={pending} purchased={[]} categories={[]} />);
    expect(screen.getByRole("button", { name: /^Tudo/ })).toBeInTheDocument();
    for (const label of ["Abastecimento", "Do mês", "Semanal", "Ocasião"]) {
      expect(screen.getByRole("button", { name: new RegExp(label) })).toBeInTheDocument();
    }
    expect(screen.getByRole("button", { name: /^Tudo/ })).toHaveTextContent("2");
  });

  it("chip ativo fica com data-on=1 (inversão visual) e os demais com data-on=0", async () => {
    const pending = [{ ...baseItem, id: "1", name: "Arroz", mission: "abastecimento" as const }];
    render(<ShoppingMode pending={pending} purchased={[]} categories={[]} />);
    const tudo = screen.getByRole("button", { name: /^Tudo/ });
    expect(tudo).toHaveAttribute("data-on", "1");
    const abastecimento = screen.getByRole("button", { name: /abastecimento/i });
    expect(abastecimento).toHaveAttribute("data-on", "0");

    await userEvent.click(abastecimento);
    expect(abastecimento).toHaveAttribute("data-on", "1");
    expect(tudo).toHaveAttribute("data-on", "0");
  });

  it("item sem missão (null) nunca desaparece do escopo 'Tudo'", () => {
    const pending = [{ ...baseItem, id: "1", name: "Legado", mission: null }];
    render(<ShoppingMode pending={pending} purchased={[]} categories={[]} />);
    expect(screen.getByText("Legado")).toBeInTheDocument();
  });

  it("itens comprados aparecem sob o cabeçalho 'no carrinho' e some do contador de pendentes", () => {
    const pending = [{ ...baseItem, id: "1", name: "Arroz", mission: "abastecimento" as const }];
    const purchased = [{ ...baseItem, id: "2", name: "Feijão", mission: "abastecimento" as const, is_purchased: true }];
    render(<ShoppingMode pending={pending} purchased={purchased} categories={[]} />);
    expect(screen.getByText("no carrinho · 1")).toBeInTheDocument();
    expect(screen.getByText("Feijão")).toBeInTheDocument();
  });

  it("lista vazia mostra mensagem apropriada", () => {
    render(<ShoppingMode pending={[]} purchased={[]} categories={[]} />);
    expect(screen.getByText("Lista vazia")).toBeInTheDocument();
  });
});
