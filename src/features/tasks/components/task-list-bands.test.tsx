import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OccurrenceWithTask } from "@/features/tasks/queries";

vi.mock("@/features/tasks/actions", () => ({ undoComplete: vi.fn(), completeOccurrencesBulk: vi.fn() }));
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("@/features/tasks/components/task-form", () => ({
  TaskForm: ({ initialValues }: { initialValues?: { due_time?: string } }) => (
    <div data-testid="task-form">horario:{initialValues?.due_time ?? ""}</div>
  ),
}));
vi.mock("@/features/tasks/components/task-occurrence-row", () => ({
  TaskOccurrenceRow: ({ occurrence }: { occurrence: OccurrenceWithTask }) => <p>{occurrence.task.title}</p>,
}));
vi.mock("@/features/tasks/components/celebration-overlay", () => ({ CelebrationOverlay: () => null }));
vi.mock("@/features/tasks/components/manage-rotations-dialog", () => ({ ManageRotationsDialog: () => null }));
vi.mock("@/features/events/components/event-form", () => ({ EventForm: () => null }));

import { TaskList } from "./task-list";

function occ(id: string, title: string, due: string | null): OccurrenceWithTask {
  return {
    id,
    status: "pending",
    scheduled_for: "2026-12-09",
    assigned_to: null,
    task_id: `t-${id}`,
    task: { title, due_time: due, room_id: null, is_essential: false },
  } as unknown as OccurrenceWithTask;
}

const today = [occ("1", "Trocar a roupa de cama", "08:00"), occ("2", "Regar as plantas", "09:30"), occ("3", "Lavar louça", "21:00")];
const base = {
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
  homeName: "Casa",
  hasTasks: true,
};

const band = (name: string) => within(screen.getByRole("region", { name }));

describe("TaskList — blocos por período", () => {
  beforeEach(() => sessionStorage.clear());

  it("coloca cada tarefa no seu período e mostra os três períodos do dia", () => {
    render(<TaskList {...base} />);
    expect(band("Manhã").getByText("Trocar a roupa de cama")).toBeTruthy();
    expect(band("Noite").getByText("Lavar louça")).toBeTruthy();
    expect(band("Tarde").getByText("nada pendente aqui")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "A qualquer hora" })).toBeNull();
  });

  it("sem horário nenhum, tudo aparece em 'A qualquer hora'", () => {
    const untimed = [occ("1", "Tirar o pó", null), occ("2", "Organizar a mesa", null)];
    render(<TaskList {...base} today={untimed} week={untimed} />);
    expect(band("A qualquer hora").getByText("Tirar o pó")).toBeTruthy();
    expect(band("A qualquer hora").getByText("Organizar a mesa")).toBeTruthy();
  });

  it("'ver só este período' recolhe os outros e dá para voltar", async () => {
    const user = userEvent.setup();
    render(<TaskList {...base} />);
    await user.click(screen.getByRole("button", { name: "Ver só Manhã" }));
    expect(screen.queryByText("Lavar louça")).toBeNull();
    expect(screen.getByText("Regar as plantas")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /ver todos/ }));
    expect(screen.getByText("Lavar louça")).toBeTruthy();
  });

  it("'nova tarefa' do período abre o formulário com o horário sugerido", async () => {
    const user = userEvent.setup();
    render(<TaskList {...base} />);
    await user.click(screen.getByRole("button", { name: "nova tarefa · tarde" }));
    expect(screen.getByTestId("task-form").textContent).toBe("horario:14:00");
  });
});

describe("TaskList — formulário de nova tarefa", () => {
  beforeEach(() => sessionStorage.clear());

  it("rola até o formulário só ao abrir, não a cada atualização da tela", async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const user = userEvent.setup();
    render(<TaskList {...base} />);
    await user.click(screen.getByRole("button", { name: "nova tarefa · tarde" }));
    expect(scroll).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Recolher Manhã" }));
    await user.click(screen.getByRole("button", { name: "Abrir Manhã" }));
    expect(scroll).toHaveBeenCalledTimes(1);
  });
});

describe("TaskList — seleção com períodos recolhidos", () => {
  beforeEach(() => sessionStorage.clear());

  it("abre os períodos recolhidos ao selecionar, só seleciona o que está à vista e restaura depois", async () => {
    const user = userEvent.setup();
    render(<TaskList {...base} />);
    await user.click(screen.getByRole("button", { name: "Recolher Noite" }));
    expect(screen.queryByText("Lavar louça")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Selecionar várias" }));
    expect(band("Noite").getByText("Lavar louça")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Todas" }));
    expect(screen.getByText("3 selecionadas")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Cancelar seleção" }));
    expect(screen.queryByText("Lavar louça")).toBeNull();
    expect(JSON.parse(sessionStorage.getItem("rotina:periodos-recolhidos") ?? "[]")).toEqual(["noite"]);
  });
});

describe("TaskList — puladas e atrasadas", () => {
  const skipped = [{ ...occ("9", "Passear com o cachorro", "07:00"), status: "skipped" } as OccurrenceWithTask];

  it("puladas do dia ficam numa seção própria e não entram na conta", () => {
    render(<TaskList {...base} skipped={skipped} />);
    expect(within(screen.getByRole("region", { name: "Puladas hoje" })).getByText("Passear com o cachorro")).toBeTruthy();
    expect(screen.getByText("0 de 3 feitas")).toBeTruthy();
    expect(band("Manhã").queryByText("Passear com o cachorro")).toBeNull();
  });

  it("em outro dia não há aviso de atrasadas", () => {
    render(<TaskList {...base} selectedDate="2026-12-10" overdue={[occ("8", "Antiga", null)]} />);
    expect(screen.queryByRole("button", { name: /atrasada/ })).toBeNull();
  });
});
