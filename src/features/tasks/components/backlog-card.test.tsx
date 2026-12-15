import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OccurrenceWithTask } from "@/features/tasks/queries";

const skipOccurrence = vi.fn();
const undoSkipOccurrence = vi.fn();
vi.mock("@/features/tasks/actions", () => ({
  skipOccurrence: (...a: unknown[]) => skipOccurrence(...a),
  undoSkipOccurrence: (...a: unknown[]) => undoSkipOccurrence(...a),
}));
const toastError = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("sonner", () => ({ toast: { error: (...a: unknown[]) => toastError(...a) } }));

import { BacklogCard } from "./backlog-card";
import { SkippedSection } from "./skipped-section";

const occ = (id: string) => ({ id, task: { title: `Tarefa ${id}` } }) as unknown as OccurrenceWithTask;
const items = [occ("a"), occ("b"), occ("c")];
const ids = (mock: typeof skipOccurrence) => mock.mock.calls.map((c) => (c[1] as FormData).get("occurrence_id"));

beforeEach(() => {
  skipOccurrence.mockReset();
  undoSkipOccurrence.mockReset();
  toastError.mockReset();
  refresh.mockReset();
});

describe("BacklogCard", () => {
  it("fica recolhido e conta as atrasadas", async () => {
    const user = userEvent.setup();
    render(
      <BacklogCard items={items} onStatusChange={vi.fn()}>
        <li>linha da tarefa</li>
      </BacklogCard>,
    );
    const toggle = screen.getByRole("button", { name: /3 tarefas atrasadas/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("linha da tarefa")).toBeNull();
    await user.click(toggle);
    expect(screen.getByText("linha da tarefa")).toBeTruthy();
  });

  it("usa o singular com uma só", () => {
    render(<BacklogCard items={[occ("a")]} onStatusChange={vi.fn()}>{null}</BacklogCard>);
    expect(screen.getByRole("button", { name: /1 tarefa atrasada/ })).toBeTruthy();
  });

  it("sem atrasadas não aparece", () => {
    const { container } = render(<BacklogCard items={[]} onStatusChange={vi.fn()}>{null}</BacklogCard>);
    expect(container.textContent).toBe("");
  });

  it("'pular todas' pula uma a uma, sem recarregar a página", async () => {
    const user = userEvent.setup();
    skipOccurrence.mockResolvedValue({ status: "success" });
    const onStatusChange = vi.fn();
    render(<BacklogCard items={items} onStatusChange={onStatusChange}>{null}</BacklogCard>);
    await user.click(screen.getByRole("button", { name: "pular todas" }));
    await vi.waitFor(() => expect(skipOccurrence).toHaveBeenCalledTimes(3));
    expect(ids(skipOccurrence)).toEqual(["a", "b", "c"]);
    expect((skipOccurrence.mock.calls[0]![1] as FormData).get("no_refresh")).toBe("1");
    expect(onStatusChange).toHaveBeenCalledWith("a", "skipped");
    expect(onStatusChange).not.toHaveBeenCalledWith("a", null);
  });

  it("se uma falha, para ali e devolve as que não foram puladas", async () => {
    const user = userEvent.setup();
    skipOccurrence
      .mockResolvedValueOnce({ status: "success" })
      .mockResolvedValueOnce({ status: "error", message: "Sem permissão para pular tarefas." });
    const onStatusChange = vi.fn();
    render(<BacklogCard items={items} onStatusChange={onStatusChange}>{null}</BacklogCard>);
    await user.click(screen.getByRole("button", { name: "pular todas" }));
    await vi.waitFor(() => expect(toastError).toHaveBeenCalledWith("Sem permissão para pular tarefas."));
    expect(skipOccurrence).toHaveBeenCalledTimes(2);
    expect(onStatusChange).not.toHaveBeenCalledWith("a", null);
    expect(onStatusChange).toHaveBeenCalledWith("b", null);
    expect(onStatusChange).toHaveBeenCalledWith("c", null);
    expect(refresh).toHaveBeenCalled();
  });

  it("se a ação lança (rede), devolve as restantes, avisa e relê a página", async () => {
    const user = userEvent.setup();
    skipOccurrence.mockResolvedValueOnce({ status: "success" }).mockRejectedValueOnce(new Error("network"));
    const onStatusChange = vi.fn();
    render(<BacklogCard items={items} onStatusChange={onStatusChange}>{null}</BacklogCard>);
    await user.click(screen.getByRole("button", { name: "pular todas" }));
    await vi.waitFor(() =>
      expect(toastError).toHaveBeenCalledWith("Não foi possível pular. Verifique a conexão e tente novamente."),
    );
    expect(skipOccurrence).toHaveBeenCalledTimes(2);
    expect(onStatusChange).not.toHaveBeenCalledWith("a", null);
    expect(onStatusChange).toHaveBeenCalledWith("b", null);
    expect(onStatusChange).toHaveBeenCalledWith("c", null);
    expect(refresh).toHaveBeenCalled();
  });
});

describe("SkippedSection", () => {
  it("'retomar' volta a tarefa para pendente", async () => {
    const user = userEvent.setup();
    undoSkipOccurrence.mockResolvedValue({ status: "success" });
    const onStatusChange = vi.fn();
    render(<SkippedSection title="Puladas hoje" items={[occ("a")]} onStatusChange={onStatusChange} />);
    await user.click(screen.getByRole("button", { name: "Retomar: Tarefa a" }));
    expect(onStatusChange).toHaveBeenCalledWith("a", "pending");
    await vi.waitFor(() => expect(ids(undoSkipOccurrence)).toEqual(["a"]));
    expect(onStatusChange).not.toHaveBeenCalledWith("a", null);
  });

  it("se o servidor recusar, a tarefa continua pulada", async () => {
    const user = userEvent.setup();
    undoSkipOccurrence.mockResolvedValue({ status: "error", message: "Não foi possível desfazer. A tarefa mudou." });
    const onStatusChange = vi.fn();
    render(<SkippedSection title="Puladas hoje" items={[occ("a")]} onStatusChange={onStatusChange} />);
    await user.click(screen.getByRole("button", { name: "Retomar: Tarefa a" }));
    await vi.waitFor(() => expect(onStatusChange).toHaveBeenLastCalledWith("a", null));
    expect(toastError).toHaveBeenCalled();
  });
});
