import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const actions = vi.hoisted(() => ({ createReminder: vi.fn(), updateReminder: vi.fn(), deleteReminder: vi.fn() }));
vi.mock("@/features/reminders/actions", () => actions);

import { ReminderList } from "./reminder-list";

const tasks = [{ id: "t1", title: "Regar plantas" }];
const reminder = { id: "r1", title: "Pagar condomínio", kind: "livre" as const, taskId: null, dueAt: "2026-12-20T12:30:00Z", leadMinutes: 60, repeat: "mensal" as const, done: false };

beforeEach(() => vi.clearAllMocks());

describe("ReminderList", () => {
  it("mostra data no fuso da casa e a repetição", () => {
    render(<ReminderList reminders={[reminder]} tasks={tasks} timezone="America/Sao_Paulo" />);
    expect(screen.getByText(/20\/12 às 09:30/)).toBeTruthy();
    expect(screen.getByText(/todo mês/)).toBeTruthy();
  });

  it("escolher uma tarefa cria lembrete do tipo tarefa", async () => {
    actions.createReminder.mockResolvedValue({ ok: true });
    render(<ReminderList reminders={[]} tasks={tasks} timezone="America/Sao_Paulo" />);
    await userEvent.click(screen.getByRole("button", { name: "Novo lembrete" }));
    await userEvent.type(screen.getByLabelText("Do que lembrar"), "Regar");
    fireEvent.change(screen.getByLabelText("Quando"), { target: { value: "2026-12-20T08:00" } });
    await userEvent.selectOptions(screen.getByLabelText("Tipo"), "t1");
    await userEvent.click(screen.getByRole("button", { name: "Salvar lembrete" }));
    expect(actions.createReminder).toHaveBeenCalledWith({ title: "Regar", kind: "tarefa", taskId: "t1", dueLocal: "2026-12-20T08:00", leadMinutes: 0, repeat: "nenhuma" });
  });

  it("editar abre o formulário preenchido e chama updateReminder", async () => {
    actions.updateReminder.mockResolvedValue({ ok: true });
    render(<ReminderList reminders={[reminder]} tasks={tasks} timezone="America/Sao_Paulo" />);
    await userEvent.click(screen.getByRole("button", { name: "Editar Pagar condomínio" }));
    expect((screen.getByLabelText("Quando") as HTMLInputElement).value).toBe("2026-12-20T09:30");
    await userEvent.click(screen.getByRole("button", { name: "Salvar lembrete" }));
    expect(actions.updateReminder).toHaveBeenCalledWith("r1", expect.objectContaining({ leadMinutes: 60, repeat: "mensal" }));
  });
});
