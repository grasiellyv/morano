import { describe, expect, it } from "vitest";
import { buildAttention } from "./attention";

const today = "2026-12-14";
const input = {
  today,
  assigneeName: (id: string | null) => (id === "u1" ? "Ana" : null),
  overdue: [{ id: "o1", assigned_to: "u1", scheduled_for: "2026-12-12", task: { title: "Trocar o filtro" } }],
  shoppingPending: [
    { id: "s1", name: "Café", priority: "urgente", mission: null },
    { id: "s2", name: "Arroz", priority: "normal", mission: null },
  ],
  reorder: [
    { id: "r1", name: "Ração", list_name: "Pet", due_date: "2026-12-10", overdue: true },
    { id: "r2", name: "Sabão", list_name: "Casa", due_date: today, overdue: false },
    { id: "r3", name: "Futuro", list_name: "Casa", due_date: "2026-12-30", overdue: false },
  ],
  maintenance: [
    { id: "m1", title: "Vazamento", status: "pendente", room: { name: "Cozinha" } },
    { id: "m2", title: "Pintura", status: "em_andamento", room: null },
  ],
};

describe("buildAttention", () => {
  it("ordena atrasadas, compras urgentes, reposições e manutenção pendente", () => {
    expect(buildAttention(input).map((i) => [i.key, i.badge])).toEqual([
      ["t-o1", "Atrasada"],
      ["s-s1", "Urgente"],
      ["r-r1", "Atrasada"],
      ["r-r2", "Hoje"],
      ["m-m1", "Pendente"],
    ]);
  });

  it("monta o texto de apoio e o destino de cada item", () => {
    const [task, , reorder, , maintenance] = buildAttention(input);
    expect(task).toMatchObject({ href: "/rotina/ocorrencia/o1", meta: "Responsável: Ana · Era para sáb., 12 dez." });
    expect(reorder).toMatchObject({ href: "/compras", meta: "Reposição · Pet" });
    expect(maintenance).toMatchObject({ href: "/manutencao", meta: "Manutenção · Cozinha" });
  });
});
