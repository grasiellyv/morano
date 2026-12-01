import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Av } from "./avatar";

describe("Av", () => {
  it("renderiza as iniciais com a classe do tone", () => {
    render(<Av tone="sage" initials="RM" />);
    expect(screen.getByText("RM")).toHaveClass("av", "av-sage");
  });

  it("size lg usa .av-lg", () => {
    render(<Av tone="blue" initials="AB" size="lg" />);
    expect(screen.getByText("AB")).toHaveClass("av-lg");
  });

  it("sem tone/initials renderiza o estado vazio tracejado", () => {
    render(<Av />);
    expect(screen.getByText("?")).toBeInTheDocument();
  });
});
