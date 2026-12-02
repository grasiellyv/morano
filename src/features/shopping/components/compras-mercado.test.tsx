import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/shopping/actions", () => ({
  addItem: vi.fn(), clearPurchased: vi.fn(), togglePurchased: vi.fn(), editItem: vi.fn(), deleteItem: vi.fn(),
}));
vi.mock("@/features/shopping/actions-categories", () => ({
  createCategory: vi.fn(), updateCategory: vi.fn(), deleteCategory: vi.fn(),
}));
vi.mock("@/features/shopping/actions-lists", () => ({
  createList: vi.fn(), updateList: vi.fn(), deleteList: vi.fn(), addListItem: vi.fn(),
  updateListItem: vi.fn(), deleteListItem: vi.fn(), applyList: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ComprasMercado } from "./compras-mercado";
import type { ShoppingItem } from "@/features/shopping/queries";

const baseItem: ShoppingItem = {
  id: "0", name: "Item", category_id: null, category: null, notes: null, room_id: null, room: null,
  quantity: 1, unit: "un", is_purchased: false, purchased_at: null, created_at: "", updated_at: "",
  mission: "abastecimento", priority: "normal", created_by: null, added_by_name: null,
  purchased_by: null, purchased_by_name: null, event: null,
};

describe("ComprasMercado", () => {
  it("agrupa itens pendentes por missão, não por categoria", () => {
    const pending: ShoppingItem[] = [
      { ...baseItem, id: "1", name: "Arroz", mission: "abastecimento", category: null },
      { ...baseItem, id: "2", name: "Presente", mission: "ocasiao", category: null },
    ];
    const { container } = render(<ComprasMercado pending={pending} purchased={[]} categories={[]} history={[]} />);
    // Dois grupos visíveis (filtro = Tudo) → cabeçalho de missão (`.mhead`) aparece para cada.
    const headLabels = Array.from(container.querySelectorAll(".mhead-label")).map((el) => el.textContent);
    expect(headLabels).toEqual(["Abastecimento", "Ocasião"]);
    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(screen.getByText("Presente")).toBeInTheDocument();
  });

  it("item sem missão aparece num grupo 'sem missão' visível, nunca some", () => {
    const pending: ShoppingItem[] = [
      { ...baseItem, id: "1", name: "Legado", mission: null, category: null },
    ];
    render(<ComprasMercado pending={pending} purchased={[]} categories={[]} history={[]} />);
    expect(screen.getByText("Legado")).toBeInTheDocument();
  });

  it("chips de categoria continuam disponíveis como filtro secundário", () => {
    const categories = [{ id: "c1", home_id: "h1", name: "Limpeza", icon: "package", default_slug: null, sort_order: 0 }];
    const pending: ShoppingItem[] = [
      { ...baseItem, id: "1", name: "Sabão", mission: "abastecimento", category: categories[0]!, category_id: "c1" },
    ];
    render(<ComprasMercado pending={pending} purchased={[]} categories={categories} history={[]} />);
    expect(screen.getByRole("button", { name: "Limpeza" })).toBeInTheDocument();
  });
});
