import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OccurrenceWithTask } from "@/features/tasks/queries";

const completeOccurrencesBulk = vi.fn();
vi.mock("@/features/tasks/actions", () => ({
  completeOccurrencesBulk: (...a: unknown[]) => completeOccurrencesBulk(...a),
  completeOccurrence: vi.fn(),
  undoComplete: vi.fn(),
  skipOccurrence: vi.fn(),
  undoSkipOccurrence: vi.fn(),
}));
const toastError = vi.fn();
const toastWarning = vi.fn();
vi.mock("sonner", () => ({
  toast: { error: (...a: unknown[]) => toastError(...a), warning: (...a: unknown[]) => toastWarning(...a), success: vi.fn() },
}));
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));
vi.mock("@/features/tasks/components/task-sheet", () => ({
  TaskSheet: ({ trigger }: { trigger: React.ReactNode }) => <>{trigger}</>,
}));
vi.mock("@/features/tasks/components/task-form", () => ({ TaskForm: () => null }));
vi.mock("@/features/tasks/components/celebration-overlay", () => ({ CelebrationOverlay: () => null }));
vi.mock("@/features/tasks/components/manage-rotations-dialog", () => ({ ManageRotationsDialog: () => null }));
vi.mock("@/features/events/components/event-form", () => ({ EventForm: () => null }));

import { TaskList } from "./task-list";

const occ = (id: string, title: string) =>
  ({
    id,
    task_id: `t-${id}`,
    status: "pending",
    scheduled_for: "2026-12-09",
    assigned_to: null,
    notes: null,
    task: { title, due_time: "08:00", room_id: null, is_essential: false, priority: "media" },
  }) as unknown as OccurrenceWithTask;

const today = [occ("1", "Lavar louça"), occ("2", "Regar plantas")];
const props = {
  view: "dia" as const,
  today,
  overdue: [],
  week: today,
  weekDates: ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"],
  currentDate: "2026-12-09",
  selectedDate: "2026-12-09",
  createTaskAction: vi.fn(),
  rooms: [],
  canManageTasks: true,
  hasTasks: true,
  homeName: "Casa",
};

beforeEach(() => {
  completeOccurrencesBulk.mockReset();
  toastError.mockReset();
  toastWarning.mockReset();
  refresh.mockReset();
  sessionStorage.clear();
});

async function select() {
  const user = userEvent.setup();
  render(<TaskList {...props} />);
  await user.click(screen.getByRole("button", { name: "Selecionar várias" }));
  return user;
}

describe("TaskList — concluir várias", () => {
  it("o botão do cabeçalho liga o modo e informa o estado", async () => {
    await select();
    expect(screen.getByRole("button", { name: "Selecionar várias" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("button", { name: "Concluir: Lavar louça" })).toBeNull();
  });

  it("'todas' marca as pendentes e 'limpar' desmarca", async () => {
    const user = await select();
    await user.click(screen.getByRole("button", { name: "Todas" }));
    expect(screen.getByText("2 selecionadas")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Limpar" }));
    expect(screen.getByText("Toque para selecionar")).toBeTruthy();
  });

  it("conclui na hora, antes da resposta, e deixa o servidor atualizar a página", async () => {
    completeOccurrencesBulk.mockReturnValue(new Promise(() => {}));
    const user = await select();
    await user.click(screen.getByRole("button", { name: "Todas" }));
    await user.click(screen.getByRole("button", { name: "Concluir 2" }));
    expect(screen.getByText("2 de 2 feitas")).toBeTruthy();
    const fd = completeOccurrencesBulk.mock.calls[0]![1] as FormData;
    expect(JSON.parse(fd.get("occurrence_ids") as string)).toEqual(["1", "2"]);
    expect(fd.get("no_refresh")).toBeNull();
  });

  it("se o servidor recusar, volta tudo e avisa", async () => {
    completeOccurrencesBulk.mockResolvedValue({ status: "error", message: "Erro ao concluir. Tente novamente." });
    const user = await select();
    await user.click(screen.getByRole("button", { name: "Todas" }));
    await user.click(screen.getByRole("button", { name: "Concluir 2" }));
    await vi.waitFor(() => expect(toastError).toHaveBeenCalledWith("Erro ao concluir. Tente novamente."));
    expect(screen.getByText("0 de 2 feitas")).toBeTruthy();
  });

  it("resposta parcial: só as que o servidor não concluiu voltam a pendentes, com aviso", async () => {
    completeOccurrencesBulk.mockResolvedValue({ status: "success", meta: { completed: "1" } });
    const user = await select();
    await user.click(screen.getByRole("button", { name: "Todas" }));
    await user.click(screen.getByRole("button", { name: "Concluir 2" }));
    await vi.waitFor(() => expect(toastWarning).toHaveBeenCalledWith("1 concluída(s). 1 não puderam ser concluídas."));
    expect(screen.getByText("1 de 2 feitas")).toBeTruthy();
    expect(toastError).not.toHaveBeenCalled();
  });

  it("falha de rede: volta tudo, avisa e relê a página para mostrar o estado real", async () => {
    completeOccurrencesBulk.mockRejectedValue(new Error("network"));
    const user = await select();
    await user.click(screen.getByRole("button", { name: "Todas" }));
    await user.click(screen.getByRole("button", { name: "Concluir 2" }));
    await vi.waitFor(() =>
      expect(toastError).toHaveBeenCalledWith("Não foi possível concluir. Verifique a conexão e tente novamente."),
    );
    expect(screen.getByText("0 de 2 feitas")).toBeTruthy();
    expect(refresh).toHaveBeenCalled();
  });
});
