import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Pill } from "./pill";

describe("Pill", () => {
  it("tone mint usa .pill-mint", () => {
    render(<Pill tone="mint">Concluído</Pill>);
    expect(screen.getByText("Concluído")).toHaveClass("pill", "pill-mint");
  });

  it("line usa .pill-line em vez de tone", () => {
    render(<Pill line>Rascunho</Pill>);
    expect(screen.getByText("Rascunho")).toHaveClass("pill", "pill-line");
  });

  it("dot renderiza o indicador", () => {
    render(<Pill tone="rose" dot>Novo</Pill>);
    expect(screen.getByText("Novo").querySelector(".dt")).not.toBeNull();
  });
});
