import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/onboarding/actions", () => ({
  saveRotina: vi.fn(),
}));

import { RotinaForm } from "./rotina-form";

describe("RotinaForm", () => {
  it("mostra o stepper no passo 3 e não repete o texto 'Passo 3 de 4'", () => {
    render(<RotinaForm />);
    expect(screen.getByRole("progressbar", { name: "Passo 3 de 4" })).toBeInTheDocument();
    expect(screen.queryByText("Passo 3 de 4")).not.toBeInTheDocument();
  });

  it("Equilibrada vem selecionada e clicar em Leve move a seleção e o input oculto", () => {
    const { container } = render(<RotinaForm />);
    const hidden = container.querySelector<HTMLInputElement>("input[name=routine_level]")!;
    expect(screen.getByRole("button", { name: /Equilibrada/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /Leve/ })).toHaveAttribute("aria-pressed", "false");
    expect(hidden.value).toBe("equilibrada");

    fireEvent.click(screen.getByRole("button", { name: /Leve/ }));

    expect(screen.getByRole("button", { name: /Leve/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /Equilibrada/ })).toHaveAttribute("aria-pressed", "false");
    expect(hidden.value).toBe("leve");
  });

  it("cartões são type=button e usam as classes do design system", () => {
    render(<RotinaForm />);
    for (const name of [/Leve/, /Equilibrada/, /Detalhada/]) {
      const b = screen.getByRole("button", { name });
      expect(b).toHaveAttribute("type", "button");
      expect(b.className).toContain("ob-choice");
    }
  });

  it("tem o botão Ver sugestões no rodapé do onboarding", () => {
    render(<RotinaForm />);
    const btn = screen.getByRole("button", { name: /Ver sugestões/ });
    expect(btn).toHaveAttribute("type", "submit");
    expect(btn.parentElement?.className).toContain("ob-foot");
  });
});
