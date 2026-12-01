import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Card } from "./card";

describe("Card", () => {
  it("variant default usa .card", () => {
    render(<Card data-testid="c">conteúdo</Card>);
    expect(screen.getByTestId("c")).toHaveClass("card");
  });

  it("variant flat usa .flat", () => {
    render(<Card data-testid="c" variant="flat">conteúdo</Card>);
    expect(screen.getByTestId("c")).toHaveClass("flat");
  });

  it("variant inset usa .inset", () => {
    render(<Card data-testid="c" variant="inset">conteúdo</Card>);
    expect(screen.getByTestId("c")).toHaveClass("inset");
  });

  it("aceita className extra", () => {
    render(<Card data-testid="c" className="mt-4">conteúdo</Card>);
    expect(screen.getByTestId("c")).toHaveClass("card", "mt-4");
  });
});
