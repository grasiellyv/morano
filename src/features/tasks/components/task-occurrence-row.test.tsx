import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const completeOccurrence = vi.fn();
const undoComplete = vi.fn();
const skipOccurrence = vi.fn();
vi.mock("@/features/tasks/actions", () => ({
  completeOccurrence: (...a: unknown[]) => completeOccurrence(...a),
  undoComplete: (...a: unknown[]) => undoComplete(...a),
  skipOccurrence: (...a: unknown[]) => skipOccurrence(...a),
  undoSkipOccurrence: vi.fn(),
  archiveTask: vi.fn(),
  unarchiveTask: vi.fn(),
  deleteTask: vi.fn(),
  postponeOccurrence: vi.fn(),
  claimOccurrence: vi.fn(),
  unclaimOccurrence: vi.fn(),
  updateOccurrenceNotes: vi.fn(),
}));
vi.mock("@/features/tasks/actions-checklist", () => ({
  addChecklistItem: vi.fn(),
  removeChecklistItem: vi.fn(),
  setChecklistItemState: vi.fn(),
}));
const toastUndo = vi.fn();
vi.mock("@/components/feedback/toast-undo", () => ({
  toastUndo: (...a: unknown[]) => toastUndo(...a),
}));
const toastError = vi.fn();
vi.mock("sonner", () => ({ toast: { error: (...a: unknown[]) => toastError(...a), success: vi.fn() } }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

import { TaskOccurrenceRow } from "./task-occurrence-row";
import type { OccurrenceWithTask } from "@/features/tasks/queries";

const pending: OccurrenceWithTask = {
  id: "o1", task_id: "t1", original_date: "2026-11-23", scheduled_for: "2026-11-23", status: "pending",
  completed_at: null, assigned_to: null, notes: null,
  task: { id: "t1", title: "Lavar roupas", priority: "media", is_essential: false, instructions: null, room_id: null, rotation_id: null, status: "active", due_time: null },
} as OccurrenceWithTask;

beforeEach(() => {
  completeOccurrence.mockReset();
  undoComplete.mockReset();
  skipOccurrence.mockReset();
  toastError.mockReset();
  toastUndo.mockReset();
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

describe("TaskOccurrenceRow — concluir com UI otimista", () => {
  it("avisa a tela na hora do clique (antes do servidor responder) e pede para não recarregar a página", async () => {
    const user = userEvent.setup();
    const d = deferred<{ status: "success" }>();
    completeOccurrence.mockReturnValue(d.promise);
    const onStatusChange = vi.fn();
    const onCompleted = vi.fn();
    render(<TaskOccurrenceRow occurrence={pending} today="2026-11-23" canManage onStatusChange={onStatusChange} onCompleted={onCompleted} />);

    await user.click(screen.getByRole("button", { name: "Concluir: Lavar roupas" }));
    expect(onStatusChange).toHaveBeenCalledWith("o1", "completed");
    expect(onCompleted).not.toHaveBeenCalled(); // servidor ainda não respondeu

    await vi.waitFor(() => expect(completeOccurrence).toHaveBeenCalledTimes(1));
    const fd = completeOccurrence.mock.calls[0]![1] as FormData;
    expect(fd.get("occurrence_id")).toBe("o1");
    expect(fd.get("no_refresh")).toBe("1");

    d.resolve({ status: "success" });
    await vi.waitFor(() => expect(onCompleted).toHaveBeenCalledTimes(1));
    expect(onStatusChange).not.toHaveBeenCalledWith("o1", null);
  });

  it("erro do servidor desfaz a marcação e avisa", async () => {
    const user = userEvent.setup();
    completeOccurrence.mockResolvedValue({ status: "error", message: "Sem permissão para concluir tarefas." });
    const onStatusChange = vi.fn();
    render(<TaskOccurrenceRow occurrence={pending} today="2026-11-23" canManage onStatusChange={onStatusChange} />);
    await user.click(screen.getByRole("button", { name: "Concluir: Lavar roupas" }));
    await vi.waitFor(() => expect(onStatusChange).toHaveBeenLastCalledWith("o1", null));
    expect(onStatusChange).toHaveBeenNthCalledWith(1, "o1", "completed");
    expect(toastError).toHaveBeenCalledWith("Sem permissão para concluir tarefas.");
  });

  it("falha inesperada (rede) também desfaz a marcação", async () => {
    const user = userEvent.setup();
    completeOccurrence.mockRejectedValue(new Error("rede"));
    const onStatusChange = vi.fn();
    render(<TaskOccurrenceRow occurrence={pending} today="2026-11-23" canManage onStatusChange={onStatusChange} />);
    await user.click(screen.getByRole("button", { name: "Concluir: Lavar roupas" }));
    await vi.waitFor(() => expect(onStatusChange).toHaveBeenLastCalledWith("o1", null));
    expect(toastError).toHaveBeenCalled();
  });

  it("desfazer também é otimista e não recarrega a página", async () => {
    const user = userEvent.setup();
    const d = deferred<{ status: "success" }>();
    undoComplete.mockReturnValue(d.promise);
    const onStatusChange = vi.fn();
    const done = { ...pending, status: "completed" as const, completed_at: "2026-11-23T10:00:00Z" };
    render(<TaskOccurrenceRow occurrence={done} today="2026-11-23" canManage onStatusChange={onStatusChange} />);
    await user.click(screen.getByRole("button", { name: "Desfazer conclusão: Lavar roupas" }));
    expect(onStatusChange).toHaveBeenCalledWith("o1", "pending");
    await vi.waitFor(() => expect(undoComplete).toHaveBeenCalledTimes(1));
    expect((undoComplete.mock.calls[0]![1] as FormData).get("no_refresh")).toBe("1");
    d.resolve({ status: "success" });
  });
});

describe("TaskOccurrenceRow — folha da tarefa", () => {
  it("o título abre a folha; Pular dentro dela tira da lista na hora e roda sem reler a página", async () => {
    const user = userEvent.setup();
    const d = deferred<{ status: "success" }>();
    skipOccurrence.mockReturnValue(d.promise);
    const onStatusChange = vi.fn();
    render(<TaskOccurrenceRow occurrence={pending} today="2026-11-23" canManage onStatusChange={onStatusChange} />);

    expect(screen.queryByRole("button", { name: /^Mais opções/ })).toBeNull();
    expect(screen.queryByRole("menu")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Abrir tarefa: Lavar roupas" }));
    const dialog = await screen.findByRole("dialog", { name: "Lavar roupas" });
    await user.click(within(dialog).getByRole("button", { name: "Pular" }));

    expect(onStatusChange).toHaveBeenCalledWith("o1", "skipped");
    await vi.waitFor(() => expect(skipOccurrence).toHaveBeenCalledTimes(1));
    const fd = skipOccurrence.mock.calls[0]![1] as FormData;
    expect(fd.get("occurrence_id")).toBe("o1");
    expect(fd.get("no_refresh")).toBe("1");
    d.resolve({ status: "success" });
    await vi.waitFor(() => expect(toastUndo).toHaveBeenCalledTimes(1));
    expect(onStatusChange).not.toHaveBeenCalledWith("o1", null);
  });

  it("concluir pelo círculo não abre a folha", async () => {
    const user = userEvent.setup();
    completeOccurrence.mockResolvedValue({ status: "success" });
    render(<TaskOccurrenceRow occurrence={pending} today="2026-11-23" canManage onStatusChange={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Concluir: Lavar roupas" }));
    await vi.waitFor(() => expect(completeOccurrence).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("canManage=false: a folha abre sem Descontinuar/Excluir", async () => {
    const user = userEvent.setup();
    render(<TaskOccurrenceRow occurrence={pending} today="2026-11-23" canManage={false} />);
    await user.click(screen.getByRole("button", { name: "Abrir tarefa: Lavar roupas" }));
    const dialog = await screen.findByRole("dialog", { name: "Lavar roupas" });
    expect(within(dialog).queryByRole("button", { name: "Descontinuar" })).toBeNull();
    expect(within(dialog).queryByRole("button", { name: "Excluir" })).toBeNull();
    expect(within(dialog).getByRole("button", { name: "Pular" })).toBeInTheDocument();
  });

  it("badge da checklist também abre a folha; a nota aparece em itálico na linha", async () => {
    const user = userEvent.setup();
    const occ = {
      ...pending,
      notes: "faltou sabão",
      task: { ...pending.task, checklist: [{ id: "c1", title: "Separar cores", position: 0 }] },
      checklist_states: [],
    } as OccurrenceWithTask;
    render(<TaskOccurrenceRow occurrence={occ} today="2026-11-23" canManage />);
    expect(screen.getByText("“faltou sabão”")).toHaveStyle({ fontStyle: "italic" });
    await user.click(screen.getByText("0/1"));
    expect(await screen.findByRole("dialog", { name: "Lavar roupas" })).toBeInTheDocument();
  });
});

describe("TaskOccurrenceRow — pílula", () => {
  it("mostra a inicial do responsável, sem entrar no nome acessível", () => {
    render(
      <TaskOccurrenceRow
        occurrence={{ ...pending, assigned_to: "u2" }}
        today="2026-11-23"
        canManage
        homeMembers={[{ id: "u2", name: "Rafa Lima" }]}
      />,
    );
    const avatar = screen.getByText("R", { exact: true });
    expect(avatar.getAttribute("aria-hidden")).toBe("true");
  });

  it("sem responsável não há avatar", () => {
    render(<TaskOccurrenceRow occurrence={pending} today="2026-11-23" canManage homeMembers={[{ id: "u2", name: "Rafa" }]} />);
    expect(screen.queryByText("R", { exact: true })).toBeNull();
  });

  it("título longo quebra em até 2 linhas em vez de cortar numa só", () => {
    render(<TaskOccurrenceRow occurrence={pending} today="2026-11-23" canManage />);
    const title = screen.getByText("Lavar roupas", { selector: "span" });
    expect(title.style.whiteSpace).not.toBe("nowrap");
    expect(title).toHaveStyle({ WebkitLineClamp: "2" });
  });
});
