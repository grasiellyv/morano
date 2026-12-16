import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const actions = vi.hoisted(() => ({
  addPantryItem: vi.fn(),
  updatePantryItemQuantity: vi.fn(),
  deletePantryItem: vi.fn(),
  restockPantryItem: vi.fn(),
}));
vi.mock("@/features/pantry/actions", () => actions);

import { PantryList } from "./pantry-list";

const items = [
  { id: "1", name: "Sabão", unit: "un" as const, quantity: 5, lowThreshold: 1, state: "ok" as const },
  { id: "2", name: "Arroz", unit: "kg" as const, quantity: 1, lowThreshold: 2, state: "low" as const },
  { id: "3", name: "Café", unit: "pacote" as const, quantity: 0, lowThreshold: 1, state: "critical" as const },
];

describe("PantryList", () => {
  it("mostra o que acabou primeiro, depois o que está acabando, depois o resto", () => {
    render(<PantryList items={items} />);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Acabou", "Acabando", "Em dia"]);
  });

  it("só oferece Comprar agora para o que está baixo ou acabou", () => {
    render(<PantryList items={items} />);
    expect(screen.getAllByRole("button", { name: /Comprar agora/ })).toHaveLength(2);
  });

  it("o botão de menos envia a quantidade anterior menos 1", async () => {
    actions.updatePantryItemQuantity.mockResolvedValue({ ok: true });
    render(<PantryList items={items} />);
    await userEvent.click(screen.getByRole("button", { name: "Diminuir Sabão" }));
    expect(actions.updatePantryItemQuantity).toHaveBeenCalledWith("1", 4);
  });
});
