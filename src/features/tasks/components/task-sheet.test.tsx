import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const skipOccurrence = vi.fn();
const undoSkipOccurrence = vi.fn();
const archiveTask = vi.fn();
const unarchiveTask = vi.fn();
const deleteTask = vi.fn();
vi.mock("@/features/tasks/actions", () => ({
  skipOccurrence: (...a: unknown[]) => skipOccurrence(...a),
  undoSkipOccurrence: (...a: unknown[]) => undoSkipOccurrence(...a),
  archiveTask: (...a: unknown[]) => archiveTask(...a),
  unarchiveTask: (...a: unknown[]) => unarchiveTask(...a),
  deleteTask: (...a: unknown[]) => deleteTask(...a),
  claimOccurrence: vi.fn(),
  unclaimOccurrence: vi.fn(),
  postponeOccurrence: vi.fn(),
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
const toastSuccess = vi.fn();
vi.mock("sonner", () => ({
  toast: { error: (...a: unknown[]) => toastError(...a), success: (...a: unknown[]) => toastSuccess(...a) },
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

import { TaskSheet, TaskSheetConfirm } from "./task-sheet";
import type { OccurrenceWithTask } from "@/features/tasks/queries";

const pending: OccurrenceWithTask = {
  id: "o1", task_id: "t1", original_date: "2026-11-23", scheduled_for: "2026-11-23", status: "pending",
  completed_at: null, assigned_to: null, notes: null,
  task: {
    id: "t1", title: "Lavar roupas", priority: "media", is_essential: false, instructions: null, room_id: "r1",
    rotation_id: null, status: "active", due_time: null, routine: { frequency_type: "weekly" },
    checklist: [
      { id: "c1", title: "Separar cores", position: 0 },
      { id: "c2", title: "Estender", position: 1 },
    ],
  },
  checklist_states: [{ item_id: "c1", status: "done" }],
} as OccurrenceWithTask;

const completed: OccurrenceWithTask = { ...pending, status: "completed", completed_at: "2026-11-23T10:00:00Z" };

beforeEach(() => {
  for (const f of [skipOccurrence, undoSkipOccurrence, archiveTask, unarchiveTask, deleteTask, toastUndo, toastError, toastSuccess]) {
    f.mockReset();
  }
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

async function openSheet(props: Partial<React.ComponentProps<typeof TaskSheet>> = {}) {
  const user = userEvent.setup();
  const onStatusChange = vi.fn();
  render(
    <TaskSheet
      occurrence={pending}
      today="2026-11-23"
      userId="u1"
      canManage
      rooms={[{ id: "r1", name: "Lavanderia" }]}
      onStatusChange={onStatusChange}
      trigger={<button type="button">abrir</button>}
      {...props}
    />,
  );
  await user.click(screen.getByRole("button", { name: "abrir" }));
  const dialog = await screen.findByRole("dialog", { name: "Lavar roupas" });
  return { user, onStatusChange, dialog };
}

describe("TaskSheet — conteúdo", () => {
  it("abre ao clicar no trigger e mostra título, recorrência, cômodo e pills", async () => {
    expect(screen.queryByRole("dialog")).toBeNull();
    const { dialog } = await openSheet();
    const d = within(dialog);
    expect(d.getByRole("heading", { name: "Lavar roupas" })).toBeInTheDocument();
    expect(d.getByText("Semanal")).toBeInTheDocument();
    expect(d.getByText("Lavanderia")).toBeInTheDocument();
    expect(d.getByText("hoje")).toBeInTheDocument();
    expect(d.getByText("Compartilhada")).toBeInTheDocument();
    expect(d.getByText("1/2")).toBeInTheDocument();
    expect(d.getByRole("button", { name: "Fechar" })).toBeInTheDocument();
    expect(d.getByRole("link", { name: "Editar tarefa" })).toHaveAttribute("href", "/rotina/tarefas/t1/editar");
    expect(d.getByRole("link", { name: "Abrir tarefa completa" })).toHaveAttribute("href", "/rotina/ocorrencia/o1");
  });

  it("atrasada mostra 'atrasada desde' e responsável 'Você' quando é do usuário", async () => {
    const { dialog } = await openSheet({ today: "2026-11-25", occurrence: { ...pending, assigned_to: "u1" } });
    expect(within(dialog).getByText(/^atrasada desde /)).toBeInTheDocument();
    expect(within(dialog).getByText("Você")).toBeInTheDocument();
  });

  it("sem cômodo usa 'tarefa' como eyebrow; sem checklist e sem permissão, sem seção de subtarefas", async () => {
    const occ = { ...pending, task: { ...pending.task, room_id: null, checklist: [] }, checklist_states: [] };
    const { dialog } = await openSheet({ occurrence: occ, canManage: false });
    expect(within(dialog).getByText("tarefa")).toBeInTheDocument();
    expect(within(dialog).queryByText("subtarefas")).toBeNull();
  });

  it("Fechar fecha a folha", async () => {
    const { user, dialog } = await openSheet();
    await user.click(within(dialog).getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("TaskSheet — permissões", () => {
  it("canManage=false: sem Descontinuar/Excluir/Editar, mas com Pular; checklist sem 'Adicionar item'", async () => {
    const { dialog } = await openSheet({ canManage: false });
    const d = within(dialog);
    expect(d.queryByRole("button", { name: "Descontinuar" })).toBeNull();
    expect(d.queryByRole("button", { name: "Excluir" })).toBeNull();
    expect(d.queryByRole("link", { name: "Editar tarefa" })).toBeNull();
    expect(d.getByRole("button", { name: "Pular" })).toBeInTheDocument();
    expect(d.queryByRole("textbox", { name: "Novo item da checklist" })).toBeNull();
    expect(d.getByRole("link", { name: "Abrir tarefa completa" })).toBeInTheDocument();
  });

  it("canManage=true: checklist editável (adicionar item)", async () => {
    const { dialog } = await openSheet();
    expect(within(dialog).getByRole("textbox", { name: "Novo item da checklist" })).toBeInTheDocument();
  });

  it("ocorrência concluída: sem Pular e checklist só leitura", async () => {
    const { dialog } = await openSheet({ occurrence: completed });
    const d = within(dialog);
    expect(d.queryByRole("button", { name: "Pular" })).toBeNull();
    expect(d.getByRole("button", { name: "Desmarcar: Separar cores" })).toBeDisabled();
    expect(d.getByRole("button", { name: "Marcar como feito: Estender" })).toBeDisabled();
    expect(d.queryByRole("textbox", { name: "Novo item da checklist" })).toBeNull();
  });
});

describe("TaskSheet — Pular", () => {
  it("marca como pulada na hora, chama skipOccurrence sem refresh e mostra toastUndo", async () => {
    const d = deferred<{ status: "success" }>();
    skipOccurrence.mockReturnValue(d.promise);
    const { user, onStatusChange, dialog } = await openSheet();

    await user.click(within(dialog).getByRole("button", { name: "Pular" }));
    expect(onStatusChange).toHaveBeenCalledWith("o1", "skipped");
    await vi.waitFor(() => expect(skipOccurrence).toHaveBeenCalledTimes(1));
    const fd = skipOccurrence.mock.calls[0]![1] as FormData;
    expect(fd.get("occurrence_id")).toBe("o1");
    expect(fd.get("no_refresh")).toBe("1");
    expect(toastUndo).not.toHaveBeenCalled();

    d.resolve({ status: "success" });
    await vi.waitFor(() => expect(toastUndo).toHaveBeenCalledTimes(1));
    expect(toastUndo.mock.calls[0]![0]).toBe("“Lavar roupas” foi pulada. Não vira atraso.");
    expect(onStatusChange).not.toHaveBeenCalledWith("o1", null);
    expect(screen.queryByRole("dialog")).toBeNull();

    // desfazer
    undoSkipOccurrence.mockResolvedValue({ status: "success" });
    const { onUndo } = toastUndo.mock.calls[0]![1] as { onUndo: () => Promise<void> };
    await onUndo();
    expect(undoSkipOccurrence).toHaveBeenCalledTimes(1);
    expect((undoSkipOccurrence.mock.calls[0]![1] as FormData).get("occurrence_id")).toBe("o1");
    expect(onStatusChange).toHaveBeenLastCalledWith("o1", "pending");
  });

  it("sem onStatusChange (Início, server component): pular e desfazer releem a página (sem no_refresh)", async () => {
    skipOccurrence.mockResolvedValue({ status: "success" });
    undoSkipOccurrence.mockResolvedValue({ status: "success" });
    const { user, dialog } = await openSheet({ onStatusChange: undefined });
    await user.click(within(dialog).getByRole("button", { name: "Pular" }));
    await vi.waitFor(() => expect(toastUndo).toHaveBeenCalledTimes(1));
    expect((skipOccurrence.mock.calls[0]![1] as FormData).get("no_refresh")).toBeNull();
    const { onUndo } = toastUndo.mock.calls[0]![1] as { onUndo: () => Promise<void> };
    await onUndo();
    expect((undoSkipOccurrence.mock.calls[0]![1] as FormData).get("no_refresh")).toBeNull();
  });

  it("desfazer que falha avisa e volta a 'pulada' sem rejeitar", async () => {
    skipOccurrence.mockResolvedValue({ status: "success" });
    const { user, onStatusChange, dialog } = await openSheet();
    await user.click(within(dialog).getByRole("button", { name: "Pular" }));
    await vi.waitFor(() => expect(toastUndo).toHaveBeenCalledTimes(1));
    const { onUndo } = toastUndo.mock.calls[0]![1] as { onUndo: () => Promise<void> };

    undoSkipOccurrence.mockResolvedValueOnce({ status: "error", message: "Não foi possível desfazer. A tarefa mudou." });
    await expect(onUndo()).resolves.toBeUndefined();
    expect(toastError).toHaveBeenCalledWith("Não foi possível desfazer. A tarefa mudou.");
    expect(onStatusChange).toHaveBeenLastCalledWith("o1", "skipped");

    undoSkipOccurrence.mockRejectedValueOnce(new Error("rede"));
    await expect(onUndo()).resolves.toBeUndefined();
    expect(toastError).toHaveBeenCalledTimes(2);
    expect(onStatusChange).toHaveBeenLastCalledWith("o1", "skipped");
  });

  it("erro do servidor reverte (null), avisa e não mostra toastUndo", async () => {
    skipOccurrence.mockResolvedValue({ status: "error", message: "Sem permissão para pular tarefas." });
    const { user, onStatusChange, dialog } = await openSheet();
    await user.click(within(dialog).getByRole("button", { name: "Pular" }));
    await vi.waitFor(() => expect(onStatusChange).toHaveBeenLastCalledWith("o1", null));
    expect(onStatusChange).toHaveBeenNthCalledWith(1, "o1", "skipped");
    expect(toastError).toHaveBeenCalledWith("Sem permissão para pular tarefas.");
    expect(toastUndo).not.toHaveBeenCalled();
  });

  it("falha de rede também reverte e avisa", async () => {
    skipOccurrence.mockRejectedValue(new Error("offline"));
    const { user, onStatusChange, dialog } = await openSheet();
    await user.click(within(dialog).getByRole("button", { name: "Pular" }));
    await vi.waitFor(() => expect(onStatusChange).toHaveBeenLastCalledWith("o1", null));
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(toastUndo).not.toHaveBeenCalled();
  });

  it("dois cliques síncronos (antes de re-renderizar) chamam skipOccurrence uma vez só", async () => {
    const d = deferred<{ status: "success" }>();
    skipOccurrence.mockReturnValue(d.promise);
    const { onStatusChange, dialog } = await openSheet();
    const btn = within(dialog).getByRole("button", { name: "Pular" });
    // Dentro de um único act o React não re-renderiza entre os cliques: o botão ainda está na tela.
    act(() => {
      btn.click();
      btn.click();
    });
    d.resolve({ status: "success" });
    await vi.waitFor(() => expect(toastUndo).toHaveBeenCalledTimes(1));
    expect(skipOccurrence).toHaveBeenCalledTimes(1);
    expect(onStatusChange.mock.calls.filter((c) => c[1] === "skipped")).toHaveLength(1);
  });

  it("duplo clique não dispara duas vezes", async () => {
    const d = deferred<{ status: "success" }>();
    skipOccurrence.mockReturnValue(d.promise);
    const { user, onStatusChange, dialog } = await openSheet();
    const btn = within(dialog).getByRole("button", { name: "Pular" });
    await user.dblClick(btn);
    d.resolve({ status: "success" });
    await vi.waitFor(() => expect(toastUndo).toHaveBeenCalledTimes(1));
    expect(skipOccurrence).toHaveBeenCalledTimes(1);
    expect(onStatusChange.mock.calls.filter((c) => c[1] === "skipped")).toHaveLength(1);
  });
});

describe("TaskSheet — Descontinuar", () => {
  it("abre a confirmação, 'voltar' retorna à tarefa", async () => {
    const { user, dialog } = await openSheet();
    await user.click(within(dialog).getByRole("button", { name: "Descontinuar" }));
    const d = within(screen.getByRole("dialog", { name: "Descontinuar esta tarefa?" }));
    expect(d.getByText("Descontinuar esta tarefa?")).toBeInTheDocument();
    expect(d.getByText("sai da rotina de todos os moradores")).toBeInTheDocument();
    expect(d.getByText("o que já foi feito continua no histórico")).toBeInTheDocument();
    expect(d.getByText("dá para reativar quando quiser")).toBeInTheDocument();
    await user.click(d.getByRole("button", { name: "voltar" }));
    expect(within(screen.getByRole("dialog", { name: "Lavar roupas" })).getByRole("button", { name: "Pular" })).toBeInTheDocument();
    expect(archiveTask).not.toHaveBeenCalled();
  });

  it("confirmar arquiva (id = task.id), fecha e mostra toastUndo com unarchiveTask", async () => {
    archiveTask.mockResolvedValue({ status: "success", message: "Tarefa descontinuada." });
    const { user, dialog } = await openSheet();
    await user.click(within(dialog).getByRole("button", { name: "Descontinuar" }));
    const confirm = within(screen.getByRole("dialog", { name: "Descontinuar esta tarefa?" }));
    await user.click(confirm.getByRole("button", { name: "Descontinuar" }));

    await vi.waitFor(() => expect(toastUndo).toHaveBeenCalledTimes(1));
    expect(archiveTask).toHaveBeenCalledTimes(1);
    expect((archiveTask.mock.calls[0]![1] as FormData).get("id")).toBe("t1");
    expect(toastUndo.mock.calls[0]![0]).toBe("“Lavar roupas” descontinuada. O histórico fica guardado.");
    expect(screen.queryByRole("dialog")).toBeNull();

    unarchiveTask.mockResolvedValueOnce({ status: "success" });
    const { onUndo } = toastUndo.mock.calls[0]![1] as { onUndo: () => Promise<void> };
    await onUndo();
    expect(unarchiveTask).toHaveBeenCalledTimes(1);
    expect((unarchiveTask.mock.calls[0]![1] as FormData).get("id")).toBe("t1");
    expect(toastError).not.toHaveBeenCalled();

    unarchiveTask.mockResolvedValueOnce({ status: "error", message: "Limite de tarefas do plano." });
    await expect(onUndo()).resolves.toBeUndefined();
    expect(toastError).toHaveBeenCalledWith("Limite de tarefas do plano.");

    unarchiveTask.mockRejectedValueOnce(new Error("rede"));
    await expect(onUndo()).resolves.toBeUndefined();
    expect(toastError).toHaveBeenCalledTimes(2);
  });

  it("erro ao arquivar avisa, mantém a folha aberta e não mostra toastUndo", async () => {
    archiveTask.mockResolvedValue({ status: "error", message: "Sem permissão para gerenciar tarefas." });
    const { user, dialog } = await openSheet();
    await user.click(within(dialog).getByRole("button", { name: "Descontinuar" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Descontinuar" }));
    await vi.waitFor(() => expect(toastError).toHaveBeenCalledWith("Sem permissão para gerenciar tarefas."));
    expect(toastUndo).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Descontinuar esta tarefa?" })).toBeInTheDocument();
  });

  it("duplo clique no confirmar arquiva uma vez só", async () => {
    const d = deferred<{ status: "success" }>();
    archiveTask.mockReturnValue(d.promise);
    const { user, dialog } = await openSheet();
    await user.click(within(dialog).getByRole("button", { name: "Descontinuar" }));
    await user.dblClick(within(screen.getByRole("dialog")).getByRole("button", { name: "Descontinuar" }));
    d.resolve({ status: "success" });
    await vi.waitFor(() => expect(toastUndo).toHaveBeenCalledTimes(1));
    expect(archiveTask).toHaveBeenCalledTimes(1);
  });
});

describe("TaskSheet — Excluir", () => {
  it("confirmação com tile pêssego e contagem de subtarefas; confirmar exclui sem toastUndo", async () => {
    deleteTask.mockResolvedValue({ status: "success", message: "Tarefa excluída." });
    const { user, dialog } = await openSheet();
    await user.click(within(dialog).getByRole("button", { name: "Excluir" }));
    const confirmDialog = screen.getByRole("dialog", { name: "Excluir esta tarefa?" });
    const confirm = within(confirmDialog);
    expect(confirm.getByText("Excluir esta tarefa?")).toBeInTheDocument();
    expect(confirm.getByText("as 2 subtarefas vão junto")).toBeInTheDocument();
    expect(confirm.getByText("o histórico dessa tarefa é apagado")).toBeInTheDocument();
    expect(confirm.getByText("se era recorrente, para de repetir")).toBeInTheDocument();
    expect(confirmDialog.querySelector(".tile.t-peach")).not.toBeNull();

    await user.click(confirm.getByRole("button", { name: "Excluir" }));
    await vi.waitFor(() => expect(toastSuccess).toHaveBeenCalledTimes(1));
    expect(deleteTask).toHaveBeenCalledTimes(1);
    expect((deleteTask.mock.calls[0]![1] as FormData).get("id")).toBe("t1");
    expect(toastUndo).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("erro ao excluir avisa e não fecha", async () => {
    deleteTask.mockResolvedValue({ status: "error", message: "Erro ao excluir tarefa. Tente novamente." });
    const { user, dialog } = await openSheet();
    await user.click(within(dialog).getByRole("button", { name: "Excluir" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Excluir" }));
    await vi.waitFor(() => expect(toastError).toHaveBeenCalledWith("Erro ao excluir tarefa. Tente novamente."));
    expect(toastSuccess).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Excluir esta tarefa?" })).toBeInTheDocument();
  });
});

describe("TaskSheet — ocorrência pulada", () => {
  it("sem Pular, pill neutra 'pulada' (nem 'hoje' nem 'atrasada'); Descontinuar/Excluir seguem a permissão", async () => {
    const { dialog } = await openSheet({ occurrence: { ...pending, status: "skipped" }, today: "2026-11-25" });
    const d = within(dialog);
    expect(d.queryByRole("button", { name: "Pular" })).toBeNull();
    expect(d.getByText("pulada")).toBeInTheDocument();
    expect(d.queryByText("hoje")).toBeNull();
    expect(d.queryByText(/atrasada/)).toBeNull();
    expect(d.getByRole("button", { name: "Descontinuar" })).toBeInTheDocument();
    expect(d.getByRole("button", { name: "Excluir" })).toBeInTheDocument();
  });

  it("missed/atrasada mantém Pular", async () => {
    const { dialog } = await openSheet({ occurrence: { ...pending, status: "missed" }, today: "2026-11-25" });
    expect(within(dialog).getByRole("button", { name: "Pular" })).toBeInTheDocument();
    expect(within(dialog).getByText(/^atrasada desde /)).toBeInTheDocument();
  });
});

describe("TaskSheet — foco entre views", () => {
  it.each([["Descontinuar"], ["Excluir"]])("%s: foco vai para 'voltar' e, ao voltar, retorna ao botão de origem", async (label) => {
    const { user, dialog } = await openSheet();
    await user.click(within(dialog).getByRole("button", { name: label }));
    const confirm = within(screen.getByRole("dialog", { name: label === "Excluir" ? "Excluir esta tarefa?" : "Descontinuar esta tarefa?" }));
    await vi.waitFor(() => expect(document.activeElement).toBe(confirm.getByRole("button", { name: "voltar" })));
    await user.click(confirm.getByRole("button", { name: "voltar" }));
    const back = within(screen.getByRole("dialog", { name: "Lavar roupas" }));
    await vi.waitFor(() => expect(document.activeElement).toBe(back.getByRole("button", { name: label })));
  });
});

describe("TaskSheetConfirm", () => {
  it.each([
    [0, "“X” sai da casa. Depois de confirmar, não dá para desfazer.", null],
    [1, "“X” e sua subtarefa sai da casa. Depois de confirmar, não dá para desfazer.", "a subtarefa vai junto"],
    [3, "“X” e suas 3 subtarefas saem da casa. Depois de confirmar, não dá para desfazer.", "as 3 subtarefas vão junto"],
  ])("excluir com %i subtarefas: texto e bullet concordam", (n, paragraph, bullet) => {
    render(<TaskSheetConfirm kind="delete" title="X" subtaskCount={n} pending={false} onBack={vi.fn()} onConfirm={vi.fn()} />);
    expect(screen.getByText(paragraph)).toBeInTheDocument();
    expect(screen.queryByText(/junto$/)?.textContent ?? null).toBe(bullet);
  });


  it("pendente: aria-disabled (foco preservado) e cliques ignorados", async () => {
    const onBack = vi.fn();
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    render(<TaskSheetConfirm kind="delete" title="X" subtaskCount={0} pending onBack={onBack} onConfirm={onConfirm} />);
    const back = screen.getByRole("button", { name: "voltar" });
    const del = screen.getByRole("button", { name: "Excluir" });
    expect(back).toHaveAttribute("aria-disabled", "true");
    expect(del).toHaveAttribute("aria-disabled", "true");
    expect(back).not.toBeDisabled();
    await user.click(back);
    await user.click(del);
    expect(onBack).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
