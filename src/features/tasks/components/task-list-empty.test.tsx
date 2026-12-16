import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/tasks/actions", () => ({ undoComplete: vi.fn() }));
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("@/features/tasks/components/task-form", () => ({
  TaskForm: () => <div data-testid="task-form" />,
}));
vi.mock("@/features/tasks/components/task-occurrence-row", () => ({ TaskOccurrenceRow: () => null }));
vi.mock("@/features/tasks/components/celebration-overlay", () => ({ CelebrationOverlay: () => null }));
vi.mock("@/features/tasks/components/manage-rotations-dialog", () => ({ ManageRotationsDialog: () => null }));
vi.mock("@/features/events/components/event-form", () => ({ EventForm: () => null }));

import { TaskList } from "./task-list";

const base = {
  today: [],
  overdue: [],
  week: [],
  weekDates: ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"],
  currentDate: "2026-12-09",
  selectedDate: "2026-12-09",
  createTaskAction: vi.fn(),
  rooms: [],
  canManageTasks: true,
  homeName: "Casa",
};

describe("TaskList — estados vazios", () => {
  it("casa sem tarefas e sem filtros: estado de tela cheia com ação de criar", async () => {
    const user = userEvent.setup();
    render(<TaskList {...base} view="dia" hasTasks={false} />);
    expect(screen.getByText("A casa está em silêncio.")).toBeTruthy();
    expect(screen.getByText(/Comece criando a primeira tarefa/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Criar tarefa" }));
    expect(screen.getByTestId("task-form")).toBeTruthy();
  });

  it("casa com tarefas mas semana vazia: EmptyState compacto, não o de tela cheia", () => {
    render(<TaskList {...base} view="semana" hasTasks />);
    expect(screen.getByText("Nada planejado para esta semana.")).toBeTruthy();
    expect(screen.queryByText("A casa está em silêncio.")).toBeNull();
  });

  it("com filtros ativos mostra a mensagem de filtros, mesmo sem tarefas", () => {
    render(
      <TaskList
        {...base}
        view="semana"
        hasTasks={false}
        initialFilters={{ member: null, room: null, essential: true }}
      />,
    );
    expect(screen.getByText(/Nenhuma tarefa com esses filtros/)).toBeTruthy();
    expect(screen.queryByText("A casa está em silêncio.")).toBeNull();
  });
});
