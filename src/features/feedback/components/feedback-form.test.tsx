import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const submitFeedback = vi.hoisted(() => vi.fn());
vi.mock("@/features/feedback/actions", () => ({ submitFeedback }));

import { FeedbackForm } from "./feedback-form";

describe("FeedbackForm", () => {
  it("mostra o número do ticket depois de enviar", async () => {
    submitFeedback.mockResolvedValue({ status: "success", message: "Ticket #7 registrado. Obrigada por colaborar!" });
    render(<FeedbackForm />);
    await userEvent.type(screen.getByLabelText("Sua mensagem"), "Quero modo offline");
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect((await screen.findByRole("status")).textContent).toContain("Ticket #7 registrado");
  });

  it("mantém o texto digitado quando o envio falha", async () => {
    submitFeedback.mockResolvedValue({ status: "error", message: "Não foi possível enviar. Tente novamente." });
    render(<FeedbackForm />);
    await userEvent.type(screen.getByLabelText("Sua mensagem"), "texto longo");
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await screen.findByRole("alert");
    expect((screen.getByLabelText("Sua mensagem") as HTMLTextAreaElement).value).toBe("texto longo");
  });
});
