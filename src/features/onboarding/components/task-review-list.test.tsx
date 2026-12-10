import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { CatalogTask } from "@/features/onboarding/catalog";
import { initialFormState } from "@/features/auth/form-state";
import { TaskReviewList } from "./task-review-list";

const tasks = [
  { id: "t1", title: "Varrer a sala", frequency_type: "daily" },
  { id: "t2", title: "Lavar o banheiro", frequency_type: "weekly" },
  { id: "t3", title: "Trocar a roupa de cama", frequency_type: "biweekly" },
] as unknown as CatalogTask[];

const formAction = vi.fn(async () => initialFormState);

function setup() {
  return render(<TaskReviewList tasks={tasks} formAction={formAction} />);
}

describe("TaskReviewList", () => {
  it("mostra o stepper no passo 4 e não repete o texto 'Passo 4 de 4'", () => {
    setup();
    expect(screen.getByRole("progressbar", { name: "Passo 4 de 4" })).toBeInTheDocument();
    expect(screen.queryByText("Passo 4 de 4")).not.toBeInTheDocument();
  });

  it("desmarcar uma tarefa atualiza o contador N de M", () => {
    const { container } = setup();
    const pill = () => container.querySelector(".pill");
    expect(pill()?.textContent).toBe("3 de 3");
    fireEvent.click(screen.getAllByRole("checkbox")[0]!);
    expect(pill()?.textContent).toBe("2 de 3");
  });

  it("mantém os nomes acessíveis do contrato e desabilita campos da tarefa desmarcada", () => {
    setup();
    expect(screen.getAllByLabelText("Título da tarefa")).toHaveLength(3);
    expect(screen.getAllByLabelText("Frequência")).toHaveLength(3);
    fireEvent.click(screen.getAllByRole("checkbox")[1]!);
    expect(screen.getAllByLabelText("Título da tarefa")[1]).toBeDisabled();
    expect(screen.getAllByLabelText("Frequência")[1]).toBeDisabled();
  });

  it("checkboxes têm nome acessível e payload oculto continua com todas as tarefas", () => {
    const { container } = setup();
    expect(screen.getByRole("checkbox", { name: /Varrer a sala/ })).toBeChecked();
    const hidden = container.querySelector<HTMLInputElement>("input[name=tasks]")!;
    expect(JSON.parse(hidden.value)).toHaveLength(3);
  });

  it("botão Aprovar rotina fica no rodapé do onboarding com as classes do design system", () => {
    setup();
    const btn = screen.getByRole("button", { name: "Aprovar rotina" });
    expect(btn.parentElement?.className).toContain("ob-foot");
    expect(btn.className).toContain("btn-dark");
    expect(btn.className).toContain("btn-block");
  });

  it("campos usam as classes do design system (sobrepõem utilitários)", () => {
    setup();
    expect(screen.getAllByLabelText("Título da tarefa")[0]!.className).toContain("ob-task-title");
    expect(screen.getAllByLabelText("Frequência")[0]!.className).toContain("ob-task-freq");
    expect(screen.getAllByRole("checkbox")[0]!.className).toContain("ob-task-check");
  });

  it("sem tarefas selecionadas, bloqueia o botão e avisa com role=alert", () => {
    setup();
    for (const cb of screen.getAllByRole("checkbox")) fireEvent.click(cb);
    expect(screen.getByRole("button", { name: "Aprovar rotina" })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("Selecione ao menos uma tarefa");
  });

  it("checkbox acompanha o título editado no nome acessível", () => {
    setup();
    fireEvent.change(screen.getAllByLabelText("Título da tarefa")[0]!, {
      target: { value: "Varrer a sala e o corredor" },
    });
    expect(
      screen.getByRole("checkbox", { name: "Incluir Varrer a sala e o corredor" }),
    ).toBeChecked();
  });

  it("payload oculto reflete tarefa desmarcada, título editado e frequência alterada", () => {
    const { container } = setup();
    fireEvent.click(screen.getAllByRole("checkbox")[1]!);
    fireEvent.change(screen.getAllByLabelText("Título da tarefa")[0]!, {
      target: { value: "Varrer a casa toda" },
    });
    fireEvent.change(screen.getAllByLabelText("Frequência")[2]!, {
      target: { value: "monthly" },
    });
    const hidden = container.querySelector<HTMLInputElement>("input[name=tasks]")!;
    expect(JSON.parse(hidden.value)).toEqual([
      { id: "t1", include: true, title: "Varrer a casa toda", frequency_type: "daily" },
      { id: "t2", include: false, title: "Lavar o banheiro", frequency_type: "weekly" },
      { id: "t3", include: true, title: "Trocar a roupa de cama", frequency_type: "monthly" },
    ]);
  });
});
