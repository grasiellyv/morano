import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TabBar } from "./tab-bar";

const ITEMS = [
  { id: "home", label: "Início" },
  { id: "rotina", label: "Rotina" },
  { id: "compras", label: "Compras" },
  { id: "casa", label: "Casa" },
  { id: "perfil", label: "Perfil" },
] as const;

describe("TabBar", () => {
  it("renderiza os 5 itens recebidos", () => {
    render(<TabBar active="home" items={ITEMS} />);
    for (const item of ITEMS) expect(screen.getByText(item.label)).toBeInTheDocument();
  });

  it("marca o item ativo com data-on=1", () => {
    render(<TabBar active="rotina" items={ITEMS} />);
    const activeButton = screen.getByText("Rotina").closest("button");
    expect(activeButton).toHaveAttribute("data-on", "1");
    const inactiveButton = screen.getByText("Início").closest("button");
    expect(inactiveButton).toHaveAttribute("data-on", "0");
  });

  it("chama onNavigate com o id do item clicado", async () => {
    let clicked: string | null = null;
    render(<TabBar active="home" items={ITEMS} onNavigate={(id) => (clicked = id)} />);
    await userEvent.setup().click(screen.getByText("Casa"));
    expect(clicked).toBe("casa");
  });
});
