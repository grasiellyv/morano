import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

  it("grupo 'sem missão' aparece por último mesmo com grupos de missão real presentes", () => {
    const pending: ShoppingItem[] = [
      { ...baseItem, id: "1", name: "Legado", mission: null, category: null },
      { ...baseItem, id: "2", name: "Arroz", mission: "abastecimento", category: null },
      { ...baseItem, id: "3", name: "Presente", mission: "ocasiao", category: null },
    ];
    const { container } = render(<ComprasMercado pending={pending} purchased={[]} categories={[]} history={[]} />);
    const headLabels = Array.from(container.querySelectorAll(".mhead-label")).map((el) => el.textContent);
    expect(headLabels).toEqual(["Abastecimento", "Ocasião", "Sem missão"]);
    expect(screen.getByText("Legado")).toBeInTheDocument();
  });

  it("MissionHead desaparece quando uma missão específica é selecionada", async () => {
    const user = userEvent.setup();
    const pending: ShoppingItem[] = [
      { ...baseItem, id: "1", name: "Arroz", mission: "abastecimento", category: null },
      { ...baseItem, id: "2", name: "Presente", mission: "ocasiao", category: null },
    ];
    const { container } = render(<ComprasMercado pending={pending} purchased={[]} categories={[]} history={[]} />);
    // Estado "Tudo" (padrão): mais de um grupo visível → cabeçalhos aparecem.
    expect(container.querySelectorAll(".mhead-label").length).toBe(2);

    await user.click(screen.getByRole("button", { name: /Abastecimento/ }));
    // Filtro = uma missão específica → nenhum cabeçalho de grupo, mas o item continua visível.
    expect(container.querySelectorAll(".mhead-label").length).toBe(0);
    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(screen.queryByText("Presente")).not.toBeInTheDocument();
  });

  it("filtro de missão e filtro de categoria combinam com E lógico", async () => {
    const user = userEvent.setup();
    const categories = [
      { id: "c1", home_id: "h1", name: "Limpeza", icon: "package", default_slug: null, sort_order: 0 },
      { id: "c2", home_id: "h1", name: "Alimentação", icon: "apple", default_slug: null, sort_order: 1 },
    ];
    const pending: ShoppingItem[] = [
      { ...baseItem, id: "1", name: "Sabão", mission: "abastecimento", category: categories[0]!, category_id: "c1" },
      { ...baseItem, id: "2", name: "Arroz", mission: "abastecimento", category: categories[1]!, category_id: "c2" },
      { ...baseItem, id: "3", name: "Presente", mission: "ocasiao", category: categories[0]!, category_id: "c1" },
    ];
    render(<ComprasMercado pending={pending} purchased={[]} categories={categories} history={[]} />);

    await user.click(screen.getByRole("button", { name: /^Abastecimento/ }));
    await user.click(screen.getByRole("button", { name: "Limpeza" }));

    // Só o item cuja missão E categoria batem os dois filtros deve sobrar.
    expect(screen.getByText("Sabão")).toBeInTheDocument();
    expect(screen.queryByText("Arroz")).not.toBeInTheDocument();
    expect(screen.queryByText("Presente")).not.toBeInTheDocument();
  });

  it("busca filtra a lista pendente por nome", async () => {
    const user = userEvent.setup();
    const pending: ShoppingItem[] = [
      { ...baseItem, id: "1", name: "Arroz", mission: "abastecimento", category: null },
      { ...baseItem, id: "2", name: "Feijão", mission: "abastecimento", category: null },
    ];
    render(<ComprasMercado pending={pending} purchased={[]} categories={[]} history={[]} />);
    await user.type(screen.getByRole("searchbox", { name: /buscar na lista/i }), "arroz");
    expect(screen.getByText("Arroz")).toBeInTheDocument();
    expect(screen.queryByText("Feijão")).not.toBeInTheDocument();
  });

  it("'itens pendentes' no resumo usa a mesma contagem do chip Tudo (só pendentes)", () => {
    const pending: ShoppingItem[] = [
      { ...baseItem, id: "1", name: "Arroz", mission: "abastecimento", category: null },
      { ...baseItem, id: "2", name: "Feijão", mission: "abastecimento", category: null },
      { ...baseItem, id: "3", name: "Presente", mission: "ocasiao", category: null },
    ];
    const purchased: ShoppingItem[] = [
      { ...baseItem, id: "4", name: "Leite", mission: "abastecimento", category: null, is_purchased: true },
      { ...baseItem, id: "5", name: "Pão", mission: "abastecimento", category: null, is_purchased: true },
    ];
    render(<ComprasMercado pending={pending} purchased={purchased} categories={[]} history={[]} />);
    const tudoChip = screen.getByRole("button", { name: /^Tudo/ });
    expect(tudoChip).toHaveTextContent("3");
    expect(screen.getByText(/3 itens pendentes/)).toBeInTheDocument();
    expect(screen.queryByText(/5 itens pendentes/)).not.toBeInTheDocument();
  });
});
