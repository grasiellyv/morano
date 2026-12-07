import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/shopping/actions-lists", () => ({
  createList: vi.fn(), updateList: vi.fn(), deleteList: vi.fn(), addListItem: vi.fn(),
  updateListItem: vi.fn(), deleteListItem: vi.fn(), applyList: vi.fn(),
}));

import { ComprasListas } from "./compras-listas";
import type { ShoppingList } from "@/features/shopping/queries-lists";

const baseList: ShoppingList = {
  id: "0",
  home_id: "h",
  name: "Lista",
  created_at: "2026-11-20T00:00:00Z",
  mission: null,
  category_id: null,
  category: null,
  items: [],
};

describe("ComprasListas", () => {
  it("mostra o MissionFilter e as listas agrupadas por missão", () => {
    const lists: ShoppingList[] = [
      { ...baseList, id: "1", name: "Churrasco", mission: "ocasiao" },
      { ...baseList, id: "2", name: "Mercado do mês", mission: "mes" },
    ];
    render(<ComprasListas lists={lists} categories={[]} />);
    expect(screen.getByText("Churrasco")).toBeInTheDocument();
    expect(screen.getByText("Mercado do mês")).toBeInTheDocument();
  });

  it("filtrar por uma missão esconde listas de outra missão", async () => {
    const user = userEvent.setup();
    const lists: ShoppingList[] = [
      { ...baseList, id: "1", name: "Churrasco", mission: "ocasiao" },
      { ...baseList, id: "2", name: "Mercado do mês", mission: "mes" },
    ];
    render(<ComprasListas lists={lists} categories={[]} />);
    await user.click(screen.getByRole("button", { name: /ocasião/i }));
    expect(screen.getByText("Churrasco")).toBeInTheDocument();
    expect(screen.queryByText("Mercado do mês")).not.toBeInTheDocument();
  });

  it("MissionFilter conta número de listas por missão, não de itens", () => {
    const lists: ShoppingList[] = [
      {
        ...baseList,
        id: "1",
        name: "Churrasco",
        mission: "ocasiao",
        items: [
          { id: "i1", list_id: "1", name: "Carvão", category_id: null, category: null, quantity: 1, unit: "un", notes: null, reorder_months: null, last_added_at: null },
          { id: "i2", list_id: "1", name: "Cerveja", category_id: null, category: null, quantity: 1, unit: "un", notes: null, reorder_months: null, last_added_at: null },
          { id: "i3", list_id: "1", name: "Carvão 2", category_id: null, category: null, quantity: 1, unit: "un", notes: null, reorder_months: null, last_added_at: null },
        ],
      },
      { ...baseList, id: "2", name: "Mercado do mês", mission: "mes" },
    ];
    render(<ComprasListas lists={lists} categories={[]} />);
    // Chip de Ocasião deve contar 1 lista, não os 3 itens dela.
    const chip = screen.getByRole("button", { name: /ocasião/i });
    expect(chip.textContent).toContain("1");
    expect(chip.textContent).not.toContain("3");
  });

  it("agrupa listas visíveis por MissionHead quando o filtro é Tudo e há mais de um grupo", () => {
    const lists: ShoppingList[] = [
      { ...baseList, id: "1", name: "Churrasco", mission: "ocasiao" },
      { ...baseList, id: "2", name: "Mercado do mês", mission: "mes" },
    ];
    const { container } = render(<ComprasListas lists={lists} categories={[]} />);
    const headLabels = Array.from(container.querySelectorAll(".mhead-label")).map((el) => el.textContent);
    expect(headLabels).toEqual(["Do mês", "Ocasião"]);
  });

  it("lista sem missão aparece num grupo 'sem missão' visível, nunca some", () => {
    const lists: ShoppingList[] = [
      { ...baseList, id: "1", name: "Legado", mission: null },
      { ...baseList, id: "2", name: "Churrasco", mission: "ocasiao" },
    ];
    const { container } = render(<ComprasListas lists={lists} categories={[]} />);
    expect(screen.getByText("Legado")).toBeInTheDocument();
    const headLabels = Array.from(container.querySelectorAll(".mhead-label")).map((el) => el.textContent);
    expect(headLabels).toEqual(["Ocasião", "Sem missão"]);
  });

  it("MissionHead desaparece quando uma missão específica é selecionada", async () => {
    const user = userEvent.setup();
    const lists: ShoppingList[] = [
      { ...baseList, id: "1", name: "Churrasco", mission: "ocasiao" },
      { ...baseList, id: "2", name: "Mercado do mês", mission: "mes" },
    ];
    const { container } = render(<ComprasListas lists={lists} categories={[]} />);
    expect(container.querySelectorAll(".mhead-label").length).toBe(2);
    await user.click(screen.getByRole("button", { name: /ocasião/i }));
    expect(container.querySelectorAll(".mhead-label").length).toBe(0);
  });

  it("mostra o rodapé com os dois botões: Evento com lista (/rotina) e Modo mercado (/compras/modo)", () => {
    render(<ComprasListas lists={[]} categories={[]} />);
    const eventLink = screen.getByRole("link", { name: /Evento com lista/i });
    expect(eventLink).toHaveAttribute("href", "/rotina");
    const marketLink = screen.getByRole("link", { name: /Modo mercado/i });
    expect(marketLink).toHaveAttribute("href", "/compras/modo");
  });

  it("mostra só um botão 'Nova lista' e um cabeçalho, mesmo com várias missões visíveis em Tudo", () => {
    const lists: ShoppingList[] = [
      { ...baseList, id: "1", name: "Churrasco", mission: "ocasiao" },
      { ...baseList, id: "2", name: "Mercado do mês", mission: "mes" },
    ];
    render(<ComprasListas lists={lists} categories={[]} />);
    expect(screen.getAllByRole("button", { name: /Nova lista/i })).toHaveLength(1);
    expect(screen.getAllByRole("heading", { name: "Listas inteligentes" })).toHaveLength(1);
    // As listas de cada grupo continuam todas visíveis.
    expect(screen.getByText("Churrasco")).toBeInTheDocument();
    expect(screen.getByText("Mercado do mês")).toBeInTheDocument();
  });
});
