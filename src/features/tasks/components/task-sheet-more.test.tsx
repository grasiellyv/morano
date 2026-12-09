import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const claimOccurrence = vi.fn();
const unclaimOccurrence = vi.fn();
const postponeOccurrence = vi.fn();
const updateOccurrenceNotes = vi.fn();
vi.mock("@/features/tasks/actions", () => ({
  claimOccurrence: (...a: unknown[]) => claimOccurrence(...a),
  unclaimOccurrence: (...a: unknown[]) => unclaimOccurrence(...a),
  postponeOccurrence: (...a: unknown[]) => postponeOccurrence(...a),
  updateOccurrenceNotes: (...a: unknown[]) => updateOccurrenceNotes(...a),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

import { TaskSheetMore } from "./task-sheet-more";
import type { OccurrenceWithTask } from "@/features/tasks/queries";

const base = {
  id: "o1", task_id: "t1", original_date: "2026-11-23", scheduled_for: "2026-11-23", status: "pending",
  completed_at: null, assigned_to: null, notes: null,
  task: { id: "t1", title: "Lavar roupas", instructions: "Separe por cor.", room_id: null },
} as unknown as OccurrenceWithTask;

function setup(over: Partial<OccurrenceWithTask> = {}, props: Partial<React.ComponentProps<typeof TaskSheetMore>> = {}) {
  const user = userEvent.setup();
  render(
    <TaskSheetMore
      occurrence={{ ...base, ...over }}
      today="2026-11-23"
      userId="u1"
      isCompleted={false}
      canManage
      {...props}
    />,
  );
  return user;
}

const fdOf = (m: ReturnType<typeof vi.fn>) => m.mock.calls[0]![1] as FormData;

beforeEach(() => {
  for (const f of [claimOccurrence, unclaimOccurrence, postponeOccurrence, updateOccurrenceNotes]) {
    f.mockReset();
    f.mockResolvedValue({ status: "success", message: "" });
  }
});

describe("TaskSheetMore", () => {
  it("sem dono: 'Eu pego' chama claimOccurrence com occurrence_id e não mostra 'Liberar'", async () => {
    const user = setup();
    expect(screen.queryByRole("button", { name: "Liberar para a casa" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Eu pego" }));
    await vi.waitFor(() => expect(claimOccurrence).toHaveBeenCalledTimes(1));
    expect(fdOf(claimOccurrence).get("occurrence_id")).toBe("o1");
  });

  it("do usuário: 'Liberar para a casa' chama unclaimOccurrence e não mostra 'Eu pego'", async () => {
    const user = setup({ assigned_to: "u1" });
    expect(screen.queryByRole("button", { name: "Eu pego" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Liberar para a casa" }));
    await vi.waitFor(() => expect(unclaimOccurrence).toHaveBeenCalledTimes(1));
    expect(fdOf(unclaimOccurrence).get("occurrence_id")).toBe("o1");
  });

  it("de outra pessoa: nem 'Eu pego' nem 'Liberar', mas 'Adiar' segue", () => {
    setup({ assigned_to: "u2" });
    expect(screen.queryByRole("button", { name: "Eu pego" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Liberar para a casa" })).toBeNull();
    expect(screen.getByRole("button", { name: "Adiar" })).toBeInTheDocument();
  });

  it("concluída: sem Eu pego/Adiar/Liberar; instruções e nota continuam", () => {
    setup({ status: "completed" }, { isCompleted: true });
    expect(screen.queryByRole("button", { name: "Eu pego" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Adiar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Liberar para a casa" })).toBeNull();
    expect(screen.getByRole("button", { name: "Como fazer" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Adicionar nota" })).toBeInTheDocument();
  });

  it("concluída do usuário: sem Liberar", () => {
    setup({ status: "completed", assigned_to: "u1" }, { isCompleted: true });
    expect(screen.queryByRole("button", { name: "Liberar para a casa" })).toBeNull();
  });

  it("pulada: sem Eu pego/Adiar/Liberar", () => {
    setup({ status: "skipped" });
    expect(screen.queryByRole("button", { name: "Eu pego" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Adiar" })).toBeNull();
    setup({ status: "skipped", assigned_to: "u1" });
    expect(screen.queryByRole("button", { name: "Liberar para a casa" })).toBeNull();
  });

  it("sem instructions não há 'Como fazer'; com instructions alterna com 'Ocultar instruções'", async () => {
    const { unmount } = render(
      <TaskSheetMore occurrence={{ ...base, task: { ...base.task, instructions: null } }} today="2026-11-23" isCompleted={false} canManage />,
    );
    expect(screen.queryByRole("button", { name: "Como fazer" })).toBeNull();
    unmount();

    const user = setup();
    expect(screen.queryByText("Separe por cor.")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Como fazer" }));
    expect(screen.getByText("Separe por cor.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ocultar instruções" }));
    expect(screen.queryByText("Separe por cor.")).toBeNull();
  });

  it("'Adiar' revela a data (min = hoje) e envia new_date", async () => {
    const user = setup();
    expect(screen.queryByLabelText("Nova data")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Adiar" }));
    const input = screen.getByLabelText("Nova data");
    expect(input).toHaveAttribute("type", "date");
    expect(input).toHaveAttribute("name", "new_date");
    expect(input).toHaveAttribute("min", "2026-11-23");
    await user.type(input, "2026-11-30");
    await user.click(screen.getByRole("button", { name: "Adiar" }));
    await vi.waitFor(() => expect(postponeOccurrence).toHaveBeenCalledTimes(1));
    expect(fdOf(postponeOccurrence).get("new_date")).toBe("2026-11-30");
    expect(fdOf(postponeOccurrence).get("occurrence_id")).toBe("o1");
    // sucesso recolhe o campo
    await vi.waitFor(() => expect(screen.queryByLabelText("Nova data")).toBeNull());
  });

  it("nota: salvar chama updateOccurrenceNotes com notes (maxLength 2000) e fecha o editor", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Adicionar nota" }));
    const ta = screen.getByRole("textbox", { name: "Nota da ocorrência" });
    expect(ta).toHaveAttribute("maxlength", "2000");
    await user.type(ta, "faltou sabão");
    await user.click(screen.getByRole("button", { name: "Salvar nota" }));
    await vi.waitFor(() => expect(updateOccurrenceNotes).toHaveBeenCalledTimes(1));
    expect(fdOf(updateOccurrenceNotes).get("notes")).toBe("faltou sabão");
    expect(fdOf(updateOccurrenceNotes).get("occurrence_id")).toBe("o1");
    await vi.waitFor(() => expect(screen.queryByRole("textbox", { name: "Nota da ocorrência" })).toBeNull());
  });

  it("com nota existente: 'Editar nota' e a nota aparece em itálico", () => {
    setup({ notes: "comprar sabão" });
    expect(screen.getByRole("button", { name: "Editar nota" })).toBeInTheDocument();
    expect(screen.getByText(/comprar sabão/)).toBeInTheDocument();
  });

  it("erro de claim aparece como texto text-destructive", async () => {
    claimOccurrence.mockResolvedValue({ status: "error", message: "Já atribuída a outro membro." });
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Eu pego" }));
    const msg = await screen.findByText("Já atribuída a outro membro.");
    expect(msg).toHaveClass("text-destructive");
  });

  it("erro de liberar, adiar e nota aparecem como text-destructive", async () => {
    unclaimOccurrence.mockResolvedValue({ status: "error", message: "Esta tarefa não está atribuída a você." });
    const user = setup({ assigned_to: "u1" });
    await user.click(screen.getByRole("button", { name: "Liberar para a casa" }));
    expect(await screen.findByText("Esta tarefa não está atribuída a você.")).toHaveClass("text-destructive");

    postponeOccurrence.mockResolvedValue({ status: "error", fieldErrors: { new_date: "Data inválida." } });
    await user.click(screen.getByRole("button", { name: "Adiar" }));
    await user.type(screen.getByLabelText("Nova data"), "2026-11-30");
    await user.click(screen.getByRole("button", { name: "Adiar" }));
    expect(await screen.findByText("Data inválida.")).toHaveClass("text-destructive");

    updateOccurrenceNotes.mockResolvedValue({ status: "error", message: "Erro ao salvar nota." });
    await user.click(screen.getByRole("button", { name: "Adicionar nota" }));
    await user.click(screen.getByRole("button", { name: "Salvar nota" }));
    expect(await screen.findByText("Erro ao salvar nota.")).toHaveClass("text-destructive");
  });

  it("botões de ação são outline/sm num contêiner flex-wrap gap-2", () => {
    setup();
    const btn = screen.getByRole("button", { name: "Eu pego" });
    expect(btn.closest("div")).toHaveClass("flex", "flex-wrap", "gap-2");
    expect(screen.getByRole("button", { name: "Adiar" }).closest("div")).toHaveClass("flex-wrap");
  });

  it("'Editar tarefa' só com canManage; 'Abrir tarefa completa' sempre", () => {
    const { unmount } = render(
      <TaskSheetMore occurrence={base} today="2026-11-23" isCompleted={false} canManage />,
    );
    expect(screen.getByRole("link", { name: "Editar tarefa" })).toHaveAttribute("href", "/rotina/tarefas/t1/editar");
    unmount();
    render(<TaskSheetMore occurrence={base} today="2026-11-23" isCompleted={false} canManage={false} />);
    expect(screen.queryByRole("link", { name: "Editar tarefa" })).toBeNull();
    expect(screen.getByRole("link", { name: "Abrir tarefa completa" })).toHaveAttribute("href", "/rotina/ocorrencia/o1");
  });
});
