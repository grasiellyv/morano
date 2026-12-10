import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({ toast: vi.fn() }));
vi.mock("@/features/shopping/actions-suggest", () => ({ loadProductSources: vi.fn().mockResolvedValue({ categories: [], home: [] }) }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));

import { EventForm } from "./event-form";
import type { Event } from "@/features/events/queries";

const event: Event = {
  id: "e1", home_id: "h1", title: "Visita Teste", event_type: "visita", start_date: "2026-12-01",
  end_date: null, start_time: "22:00:00", end_time: null, description: null, created_at: "",
};
const noop = async () => ({ status: "idle" as const });

describe("EventForm — itens de compras", () => {
  it("sem permissão de Compras a seção não aparece (nem para tentar e falhar depois)", () => {
    render(<EventForm mode="create" createAction={noop} />);
    expect(screen.queryByText("Itens / Compras necessárias")).toBeNull();
    expect(screen.queryByLabelText("Produto do evento")).toBeNull();
  });

  it("sem permissão de Compras a exclusão continua avisando dos itens pendentes", async () => {
    const user = userEvent.setup();
    render(
      <EventForm
        mode="edit"
        initialValues={event}
        updateAction={noop}
        deleteAction={noop}
        linkedItems={[{ id: "1", name: "Vinho", quantity: 1, unit: "un", is_purchased: false }]}
      />,
    );
    expect(screen.queryByText("Itens / Compras necessárias")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Excluir" }));
    expect(await screen.findByText(/O 1 item pendente deste evento sai da lista de compras\./)).toBeInTheDocument();
  });

  it("com fontes a seção aparece antes da descrição", () => {
    render(<EventForm mode="create" createAction={noop} canAddItems />);
    const section = screen.getByText("Itens / Compras necessárias");
    const description = screen.getByLabelText(/Descrição/);
    expect(section.compareDocumentPosition(description) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("excluir avisa quantos itens pendentes saem da lista (comprados não contam)", async () => {
    const user = userEvent.setup();
    render(
      <EventForm
        mode="edit"
        initialValues={event}
        updateAction={noop}
        deleteAction={noop}
        canAddItems
        linkedItems={[
          { id: "1", name: "Vinho", quantity: 1, unit: "un", is_purchased: false },
          { id: "2", name: "Queijo", quantity: 1, unit: "un", is_purchased: false },
          { id: "3", name: "Pão", quantity: 1, unit: "un", is_purchased: true },
        ]}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Excluir" }));
    expect(await screen.findByText(/Os 2 itens pendentes deste evento saem da lista de compras\./)).toBeInTheDocument();
  });

  it("sem itens vinculados o texto de exclusão é o de antes", async () => {
    const user = userEvent.setup();
    render(<EventForm mode="edit" initialValues={event} updateAction={noop} deleteAction={noop} canAddItems />);
    await user.click(screen.getByRole("button", { name: "Excluir" }));
    expect(await screen.findByText('Excluir o evento "Visita Teste"?')).toBeInTheDocument();
  });

  it("erro de itens devolvido ao salvar aparece na seção (não falha em silêncio)", async () => {
    const user = userEvent.setup();
    const failing = async () => ({
      status: "error" as const,
      fieldErrors: { items: "Itens inválidos. Confira nome, quantidade e unidade." },
    });
    render(<EventForm mode="create" createAction={failing} canAddItems initialValues={{ start_date: "2026-12-01" }} />);
    await user.type(screen.getByLabelText("Nome"), "Festa");
    await user.click(screen.getByRole("button", { name: "Criar evento" }));
    expect(await screen.findByText("Itens inválidos. Confira nome, quantidade e unidade.")).toBeInTheDocument();
  });

  it("duplo envio (duplo clique/Enter repetido) executa a action uma vez só e desabilita o botão", async () => {
    const create = vi.fn(
      () => new Promise<{ status: "success"; message: string }>((r) => setTimeout(() => r({ status: "success", message: "Evento criado." }), 60)),
    );
    render(<EventForm mode="create" createAction={create} canAddItems initialValues={{ start_date: "2026-12-01" }} />);
    const form = document.getElementById("event-main-form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(await screen.findByRole("button", { name: "Salvando…" })).toBeDisabled();
    await new Promise((r) => setTimeout(r, 200));
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("depois de terminar o envio, um novo envio volta a funcionar (edição com erro de validação)", async () => {
    const update = vi.fn().mockResolvedValue({ status: "error", fieldErrors: { title: "Título obrigatório" } });
    render(<EventForm mode="edit" initialValues={event} updateAction={update} deleteAction={noop} canAddItems />);
    const form = document.getElementById("event-main-form")!;
    fireEvent.submit(form);
    await vi.waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    await screen.findByText("Título obrigatório");
    fireEvent.submit(form);
    await vi.waitFor(() => expect(update).toHaveBeenCalledTimes(2));
  });
});

describe("EventForm — design system (Etapa 2b)", () => {
  it("tipo: grupo com 4 botões, aria-pressed e campo oculto", async () => {
    const user = userEvent.setup();
    const { container } = render(<EventForm mode="create" createAction={noop} />);
    const group = screen.getByRole("group", { name: "Tipo" });
    const buttons = Array.from(group.querySelectorAll("button"));
    expect(buttons.map((b) => b.textContent)).toEqual(["Aniversário", "Festa", "Compromisso", "Outros"]);
    for (const b of buttons) {
      expect(b).toHaveAttribute("type", "button");
      expect(b).toHaveAttribute("aria-pressed");
    }
    const hidden = () => container.querySelector<HTMLInputElement>('input[name="event_type"]')!;
    expect(screen.getByRole("button", { name: "Outros" })).toHaveAttribute("aria-pressed", "true");
    expect(hidden().value).toBe("outros");
    await user.click(screen.getByRole("button", { name: "Festa" }));
    expect(screen.getByRole("button", { name: "Festa" })).toHaveAttribute("aria-pressed", "true");
    expect(hidden().value).toBe("jantar");
  });

  it("edição com consulta_medica abre com Compromisso selecionado", () => {
    render(
      <EventForm
        mode="edit"
        initialValues={{ ...event, event_type: "consulta_medica" }}
        updateAction={noop}
      />,
    );
    expect(screen.getByRole("button", { name: "Compromisso" })).toHaveAttribute("aria-pressed", "true");
  });

  it("rótulos resolvem e usam as classes do design system (sem utilitários do Tailwind)", () => {
    render(<EventForm mode="create" createAction={noop} />);
    for (const name of ["Nome", "Data de início", "Hora de início", "Hora de fim"]) {
      expect(screen.getByLabelText(new RegExp(`^${name}`))).toHaveClass("field-input");
    }
    expect(screen.getByLabelText(/Data de fim/)).toHaveClass("field-input");
    expect(screen.getByLabelText(/Descrição/)).toHaveClass("field-input");
    const label = screen.getByText("Nome", { selector: "label" });
    expect(label).toHaveClass("field-label");
    expect(label.className).not.toMatch(/text-sm|font-medium|leading-none/);
  });

  it("erro de campo usa field-error e liga o input via aria-describedby", async () => {
    const user = userEvent.setup();
    const failing = async () => ({ status: "error" as const, fieldErrors: { title: "Título obrigatório" } });
    render(<EventForm mode="create" createAction={failing} initialValues={{ start_date: "2026-12-01" }} />);
    await user.type(screen.getByLabelText("Nome"), "x");
    await user.click(screen.getByRole("button", { name: "Criar evento" }));
    const err = await screen.findByText("Título obrigatório");
    expect(err).toHaveClass("field-error");
    const input = screen.getByLabelText("Nome");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", err.id);
  });

  it("botões do rodapé usam as classes do sistema", () => {
    render(<EventForm mode="edit" initialValues={event} updateAction={noop} deleteAction={noop} />);
    const save = screen.getByRole("button", { name: "Salvar" });
    expect(save).toHaveClass("btn", "btn-dark");
    expect(save).toHaveAttribute("form", "event-main-form");
    expect(screen.getByRole("button", { name: "Excluir" })).toHaveClass("btn-destructive");
  });

  it("botão de criar é btn-dark", () => {
    render(<EventForm mode="create" createAction={noop} />);
    const b = screen.getByRole("button", { name: "Criar evento" });
    expect(b).toHaveClass("btn", "btn-dark");
    expect(b).toHaveAttribute("form", "event-main-form");
  });

  it("sufixo (opcional) usa .tiny dentro de .ev-form (cor reforçada por .ev-form .tiny)", () => {
    const { container } = render(<EventForm mode="create" createAction={noop} />);
    const form = container.querySelector("form.ev-form")!;
    const hints = Array.from(form.querySelectorAll("label .tiny"));
    expect(hints.length).toBe(4);
    hints.forEach((h) => expect(h.textContent).toBe("(opcional)"));
  });

  it("pílulas de tipo ficam num grupo .ev-types", () => {
    render(<EventForm mode="create" createAction={noop} />);
    expect(screen.getByRole("group", { name: "Tipo" })).toHaveClass("ev-types");
    expect(screen.getByRole("button", { name: "Compromisso" })).toHaveClass("ev-type");
  });
});
