// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element, @typescript-eslint/no-unused-vars
  default: ({ priority, fill, ...props }: Record<string, unknown>) => <img {...props} />,
}));

import LandingPage from "./page";

describe("LandingPage (splash)", () => {
  it("mostra o título principal", () => {
    render(<LandingPage />);
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.textContent).toContain("A casa não precisa depender da memória de uma pessoa só");
  });

  it("tem CTA Começar para /cadastro e link Entrar para /entrar", () => {
    render(<LandingPage />);
    expect(screen.getByRole("link", { name: "Começar" })).toHaveAttribute("href", "/cadastro");
    expect(screen.getByRole("link", { name: "Entrar" })).toHaveAttribute("href", "/entrar");
  });

  it("tem um único logo Morano", () => {
    render(<LandingPage />);
    expect(screen.getAllByRole("img", { name: /morano/i })).toHaveLength(1);
  });
});
