import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TabLoader } from "./tab-loader";

describe("TabLoader", () => {
  it("renderiza a barra de progresso e a mensagem com o label", () => {
    const { container } = render(<TabLoader label="compras" />);
    expect(container.querySelector(".tl-bar")).not.toBeNull();
    expect(screen.getByText("abrindo compras…")).toBeInTheDocument();
  });

  it("renderiza os blocos de esqueleto shimmer", () => {
    const { container } = render(<TabLoader label="rotina" />);
    expect(container.querySelectorAll(".sk").length).toBeGreaterThan(0);
  });
});
