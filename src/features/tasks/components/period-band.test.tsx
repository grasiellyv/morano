import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PERIOD_LABEL, PERIOD_ORDER } from "@/features/tasks/rotina-format";
import { PeriodBand } from "./period-band";

const noop = () => {};

describe("PeriodBand", () => {
  it.each(PERIOD_ORDER)("tem o título do período %s como heading", (period) => {
    render(
      <PeriodBand period={period} pending={0} collapsed={false} onToggle={noop} onAdd={noop}>
        {null}
      </PeriodBand>,
    );
    expect(screen.getByRole("heading", { name: PERIOD_LABEL[period] })).toBeTruthy();
  });

  it("sem itens mostra que não há nada pendente", () => {
    render(
      <PeriodBand period="tarde" pending={0} collapsed={false} onToggle={noop} onAdd={noop}>
        {null}
      </PeriodBand>,
    );
    expect(screen.getByText("nada pendente aqui")).toBeTruthy();
  });

  it("aberto mostra os itens e o botão de recolher informa o estado", async () => {
    const onToggle = vi.fn();
    const user = userEvent.setup();
    render(
      <PeriodBand period="manha" pending={1} collapsed={false} onToggle={onToggle} onAdd={noop}>
        <li>Lavar louça</li>
      </PeriodBand>,
    );
    expect(screen.getByText("Lavar louça")).toBeTruthy();
    const button = screen.getByRole("button", { name: "Recolher Manhã" });
    expect(button.getAttribute("aria-expanded")).toBe("true");
    await user.click(button);
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("recolhido esconde os itens e mostra a contagem", () => {
    render(
      <PeriodBand period="manha" pending={3} collapsed onToggle={noop} onAdd={noop}>
        <li>Lavar louça</li>
      </PeriodBand>,
    );
    expect(screen.queryByText("Lavar louça")).toBeNull();
    expect(screen.getByRole("button", { name: "Abrir Manhã" }).getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByText("3")).toBeTruthy();
  });

  it("'nova tarefa' do período chama onAdd", async () => {
    const onAdd = vi.fn();
    const user = userEvent.setup();
    render(
      <PeriodBand period="manha" pending={0} collapsed={false} onToggle={noop} onAdd={onAdd}>
        {null}
      </PeriodBand>,
    );
    await user.click(screen.getByRole("button", { name: "nova tarefa · manhã" }));
    expect(onAdd).toHaveBeenCalledOnce();
  });

  it("'ver só este período' só aparece quando há o que focar", async () => {
    const onFocus = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <PeriodBand period="noite" pending={2} collapsed={false} onToggle={noop} onAdd={noop}>
        {null}
      </PeriodBand>,
    );
    expect(screen.queryByRole("button", { name: "Ver só Noite" })).toBeNull();
    rerender(
      <PeriodBand period="noite" pending={2} collapsed={false} onToggle={noop} onAdd={noop} onFocus={onFocus}>
        {null}
      </PeriodBand>,
    );
    await user.click(screen.getByRole("button", { name: "Ver só Noite" }));
    expect(onFocus).toHaveBeenCalledOnce();
  });
});
