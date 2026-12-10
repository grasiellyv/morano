import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/onboarding/actions", () => ({
  saveComodos: vi.fn(),
}));

import { ComodosForm } from "./comodos-form";

describe("ComodosForm", () => {
  it("mostra o stepper no passo 2 e não repete o texto 'Passo 2 de 4'", () => {
    render(<ComodosForm defaultRooms={[]} />);
    expect(screen.getByRole("progressbar", { name: "Passo 2 de 4" })).toBeInTheDocument();
    expect(screen.queryByText("Passo 2 de 4")).not.toBeInTheDocument();
  });

  it("sem cômodos, submeter mostra o erro", async () => {
    render(<ComodosForm defaultRooms={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Selecione ao menos um cômodo")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
  });

  it("botão Continuar fica no rodapé do onboarding", () => {
    render(<ComodosForm defaultRooms={[]} />);
    expect(screen.getByRole("button", { name: "Continuar" }).parentElement?.className).toContain("ob-foot");
  });
});
