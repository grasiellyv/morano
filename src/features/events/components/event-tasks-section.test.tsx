// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { EventTask } from "@/features/events/event-tasks";

const EV = "11111111-1111-4111-8111-111111111111";
const task = (over: Partial<EventTask>): EventTask => ({
  id: "t1",
  event_id: EV,
  title: "Comprar bolo",
  status: "pendente",
  created_at: "2026-12-15T00:00:00Z",
  ...over,
});

const load = vi.fn();
const add = vi.fn();
const cycle = vi.fn();
const remove = vi.fn();
vi.mock("@/features/events/actions-tasks", () => ({
  loadEventTasks: (...a: unknown[]) => load(...a),
  addEventTask: (...a: unknown[]) => add(...a),
  cycleEventTaskStatus: (...a: unknown[]) => cycle(...a),
  removeEventTask: (...a: unknown[]) => remove(...a),
}));

import { EventTasksSection } from "./event-tasks-section";

beforeEach(() => {
  load.mockResolvedValue({ ok: true, tasks: [task({})] });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("EventTasksSection", () => {
  it("lista as tarefas do evento com o contador de feitas", async () => {
    render(<EventTasksSection eventId={EV} />);
    expect(await screen.findByText("Comprar bolo")).toBeTruthy();
    expect(screen.getByText("0 de 1 feitas")).toBeTruthy();
  });

  it("um toque avança o estado e mostra o novo rótulo", async () => {
    cycle.mockResolvedValue({ ok: true, tasks: [task({ status: "andamento" })] });
    render(<EventTasksSection eventId={EV} />);
    fireEvent.click(await screen.findByRole("button", { name: /Comprar bolo: A fazer/ }));
    await waitFor(() => expect(screen.getByText("Fazendo")).toBeTruthy());
    expect(cycle).toHaveBeenCalledTimes(1);
  });

  it("Enter no campo adiciona a tarefa e limpa o campo", async () => {
    add.mockResolvedValue({ ok: true, tasks: [task({}), task({ id: "t2", title: "Montar mesa" })] });
    render(<EventTasksSection eventId={EV} />);
    await screen.findByText("Comprar bolo");
    const input = screen.getByLabelText("Nova tarefa do evento") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "Montar mesa" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(await screen.findByText("Montar mesa")).toBeTruthy();
    expect(input.value).toBe("");
  });

  it("mostra a mensagem quando o servidor recusa", async () => {
    add.mockResolvedValue({ ok: false, message: "Sem permissão para gerenciar eventos." });
    render(<EventTasksSection eventId={EV} />);
    await screen.findByText("Comprar bolo");
    const input = screen.getByLabelText("Nova tarefa do evento");
    fireEvent.change(input, { target: { value: "Algo" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect((await screen.findByRole("alert")).textContent).toContain("Sem permissão");
  });
});
