import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/shopping/actions", () => ({
  addItem: vi.fn(), clearPurchased: vi.fn(), togglePurchased: vi.fn(), editItem: vi.fn(), deleteItem: vi.fn(),
}));
vi.mock("@/features/shopping/actions-categories", () => ({
  createCategory: vi.fn(), updateCategory: vi.fn(), deleteCategory: vi.fn(), reorderCategories: vi.fn(),
}));
vi.mock("@/features/shopping/actions-lists", () => ({
  createList: vi.fn(), updateList: vi.fn(), deleteList: vi.fn(), addListItem: vi.fn(),
  updateListItem: vi.fn(), deleteListItem: vi.fn(), applyList: vi.fn(),
}));
vi.mock("@/features/shopping/actions-share", () => ({ createShareLink: vi.fn(), revokeShareLink: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));

import { addItem } from "@/features/shopping/actions";
import { ShoppingList } from "./shopping-list";
import type { ShoppingItem } from "@/features/shopping/queries";

const category = { id: "cat-ali", name: "Alimentação", icon: "apple" };
const leite: ShoppingItem = {
  id: "i1", name: "Leite", category_id: "cat-ali", category, notes: null, room_id: null, room: null,
  quantity: 1, unit: "un", is_purchased: false, purchased_at: null, created_at: "", updated_at: "",
  mission: "abastecimento", priority: "normal", created_by: null, added_by_name: "Pessoa",
  purchased_by: null, purchased_by_name: null, event: null,
};

function renderList() {
  return render(
    <ShoppingList
      pending={[leite]}
      purchased={[]}
      categories={[
        { id: "cat-ali", home_id: "h1", name: "Alimentação", icon: "apple", sort_order: 0, default_slug: "alimentacao" },
        { id: "cat-lim", home_id: "h1", name: "Limpeza", icon: "spray-can", sort_order: 1, default_slug: "limpeza" },
      ]}
      rooms={[]}
      lists={[]}
      members={[]}
      lastUpdatedAt={null}
      shareToken={null}
      canShare={true}
      history={[]}
    />,
  );
}

describe("ShoppingList (shell)", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("renderiza o cabeçalho com o nome da casa e os botões de compartilhar/adicionar", () => {
    renderList();
    expect(screen.getByText("Lista da casa")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Compartilhar lista" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /adicionar/i })).toBeInTheDocument();
  });

  it(".seg mostra Listas e Mercado, começa em Listas", () => {
    renderList();
    expect(screen.getByRole("button", { name: "Listas" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mercado" })).toBeInTheDocument();
    expect(screen.getByTestId("compras-listas")).toBeInTheDocument();
    expect(screen.queryByTestId("compras-mercado")).not.toBeInTheDocument();
  });

  it("clicar em Mercado troca o conteúdo renderizado", async () => {
    const user = userEvent.setup();
    renderList();
    await user.click(screen.getByRole("button", { name: "Mercado" }));
    expect(screen.getByTestId("compras-mercado")).toBeInTheDocument();
    expect(screen.queryByTestId("compras-listas")).not.toBeInTheDocument();
  });

  it("clicar no botão + do cabeçalho abre o sheet com AddItemForm dentro", async () => {
    const user = userEvent.setup();
    renderList();
    await user.click(screen.getByRole("button", { name: "Adicionar item" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByPlaceholderText("Nome do produto…")).toBeInTheDocument();
  });

  it("depois de adicionar um item o sheet continua aberto, com o nome limpo e em foco, para adicionar o próximo", async () => {
    vi.mocked(addItem).mockResolvedValue({ status: "success", message: "Item adicionado." });
    const user = userEvent.setup();
    renderList();
    await user.click(screen.getByRole("button", { name: "Adicionar item" }));
    const dialog = await screen.findByRole("dialog");
    const name = within(dialog).getByPlaceholderText("Nome do produto…");

    await user.type(name, "Café");
    await user.click(within(dialog).getByRole("button", { name: "Adicionar à lista" }));

    await waitFor(() => expect(addItem).toHaveBeenCalledTimes(1));
    const after = within(screen.getByRole("dialog")).getByPlaceholderText("Nome do produto…");
    await waitFor(() => expect(after).toHaveValue(""));
    await waitFor(() => expect(after).toHaveFocus());
  });

  it("trocar de Mercado para Listas e de volta desmonta o segmento anterior (filtro de missão não persiste)", async () => {
    const user = userEvent.setup();
    renderList();

    await user.click(screen.getByRole("button", { name: "Mercado" }));
    const mercado = screen.getByTestId("compras-mercado");
    const abastecimentoChip = within(mercado).getByRole("button", { name: /Abastecimento/ });
    await user.click(abastecimentoChip);
    expect(abastecimentoChip).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "Listas" }));
    expect(screen.queryByTestId("compras-mercado")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Mercado" }));
    const mercadoAgain = screen.getByTestId("compras-mercado");
    expect(within(mercadoAgain).getByRole("button", { name: /Abastecimento/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("lê o segmento inicial de sessionStorage (round-trip do modo mercado), com fallback para Listas", () => {
    sessionStorage.setItem("compras:segment", "mercado");
    renderList();
    expect(screen.getByTestId("compras-mercado")).toBeInTheDocument();
    expect(screen.queryByTestId("compras-listas")).not.toBeInTheDocument();
  });

  it("ignora valor inválido em sessionStorage e cai para Listas", () => {
    sessionStorage.setItem("compras:segment", "evento");
    renderList();
    expect(screen.getByTestId("compras-listas")).toBeInTheDocument();
  });

  it("grava o segmento em sessionStorage ao trocar, para sobreviver a uma ida ao modo mercado", async () => {
    const user = userEvent.setup();
    renderList();
    expect(sessionStorage.getItem("compras:segment")).toBe("listas");

    await user.click(screen.getByRole("button", { name: "Mercado" }));
    expect(sessionStorage.getItem("compras:segment")).toBe("mercado");

    await user.click(screen.getByRole("button", { name: "Listas" }));
    expect(sessionStorage.getItem("compras:segment")).toBe("listas");
  });
});
