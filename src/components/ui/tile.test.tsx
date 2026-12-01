import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Tile } from "./tile";

describe("Tile", () => {
  it("tone lilac usa .t-lilac (padrão)", () => {
    render(<Tile data-testid="t">*</Tile>);
    expect(screen.getByTestId("t")).toHaveClass("tile", "t-lilac");
  });

  it("size sm usa .tile-sm", () => {
    render(<Tile data-testid="t" size="sm">*</Tile>);
    expect(screen.getByTestId("t")).toHaveClass("tile-sm");
  });

  it("tone magenta usa .t-magenta", () => {
    render(<Tile data-testid="t" tone="magenta">*</Tile>);
    expect(screen.getByTestId("t")).toHaveClass("t-magenta");
  });
});
