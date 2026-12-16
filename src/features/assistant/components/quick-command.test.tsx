import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { QuickCommand } from "./quick-command";

describe("QuickCommand em cartão", () => {
  it("faz a pergunta e o atalho só preenche o campo", async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<QuickCommand variant="card" />);
    expect(screen.getByText("O que está faltando em casa hoje?")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "café acabou" }));
    const input = screen.getByRole("textbox", { name: "Comando rápido para atualizar a casa" }) as HTMLInputElement;
    expect(input.value).toBe("café acabou");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
