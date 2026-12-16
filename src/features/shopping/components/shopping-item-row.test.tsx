import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/shopping/actions", () => ({ togglePurchased: vi.fn(), editItem: vi.fn(), deleteItem: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { deleteItem } from "@/features/shopping/actions";
import { ShoppingItemRow } from "./shopping-item-row";
import type { ShoppingItem } from "@/features/shopping/queries";

const item: ShoppingItem = {
  id: "i1", name: "Leite de Amêndoas", category_id: null, category: null, notes: null, room_id: null, room: null,
  quantity: 1, unit: "un", is_purchased: false, purchased_at: null, created_at: "", updated_at: "",
  mission: "ocasiao", priority: "normal", created_by: null, added_by_name: "Pessoa",
  purchased_by: null, purchased_by_name: null, event: null,
};

describe("ShoppingItemRow — vínculo com evento", () => {
  it("mostra o selo com o título do evento", () => {
    render(<ShoppingItemRow item={{ ...item, event: { id: "e1", title: "Visita Teste" } }} categories={[]} />);
    expect(screen.getByLabelText("Vinculado a: Visita Teste")).toHaveTextContent("Visita Teste");
  });

  it("sem evento não mostra selo", () => {
    render(<ShoppingItemRow item={item} categories={[]} />);
    expect(screen.queryByLabelText(/Vinculado a/)).toBeNull();
  });
});

describe("ShoppingItemRow — excluir pelo menu", () => {
  it("confirmar a exclusão no diálogo chama deleteItem (o toque no diálogo não fecha o menu antes)", async () => {
    vi.mocked(deleteItem).mockResolvedValue({ status: "success", message: "Item excluído." });
    const user = userEvent.setup();
    render(<ShoppingItemRow item={item} categories={[]} />);

    await user.click(screen.getByRole("button", { name: "Mais opções" }));
    await user.click(screen.getByRole("menuitem", { name: "Excluir" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Excluir" }));

    await waitFor(() => expect(deleteItem).toHaveBeenCalledTimes(1));
    const fd = vi.mocked(deleteItem).mock.calls[0]![1] as FormData;
    expect(fd.get("id")).toBe("i1");
  });
});
