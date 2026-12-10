import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/onboarding/actions", () => ({
  saveResidencia: vi.fn(),
}));

import { ResidenciaForm } from "./residencia-form";

describe("ResidenciaForm", () => {
  it("expõe os rótulos do contrato de acessibilidade", () => {
    render(<ResidenciaForm />);
    for (const label of [
      "Nome da residência",
      "Tipo de imóvel",
      "Situação do imóvel",
      "Composição do lar",
      "Número de moradores",
    ]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
    expect(screen.getByLabelText("Tipo de imóvel").tagName).toBe("SELECT");
    expect(screen.getByLabelText("Número de moradores")).toHaveAttribute("type", "number");
  });

  it("mostra o stepper no passo 1 e não repete o texto 'Passo 1 de 4'", () => {
    render(<ResidenciaForm />);
    expect(screen.getByRole("progressbar", { name: "Passo 1 de 4" })).toBeInTheDocument();
    expect(screen.queryByText("Passo 1 de 4")).not.toBeInTheDocument();
  });

  it("selects usam .field-input e rótulos sem utilitários text-sm/font-medium", () => {
    render(<ResidenciaForm />);
    const select = screen.getByLabelText("Tipo de imóvel");
    expect(select.className).toContain("field-input");
    const label = document.querySelector('label[for="property_type"]')!;
    expect(label.className).toContain("field-label");
    expect(label.className).not.toMatch(/(^|\s)text-sm(\s|$)/);
    expect(label.className).not.toMatch(/(^|\s)font-medium(\s|$)/);
  });

  it("tem o botão Continuar no rodapé do onboarding", () => {
    render(<ResidenciaForm />);
    const btn = screen.getByRole("button", { name: "Continuar" });
    expect(btn.parentElement?.className).toContain("ob-foot");
  });
});
