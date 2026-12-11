import { describe, expect, it } from "vitest";
import { filterNeedsAttention } from "./attention";

describe("filterNeedsAttention", () => {
  it("inclui pendente, exclui em_andamento", () => {
    const items = [
      { id: "1", status: "pendente" },
      { id: "2", status: "em_andamento" },
    ] as any[];
    expect(filterNeedsAttention(items).map((i) => i.id)).toEqual(["1"]);
  });

  it("exclui concluido e cancelado", () => {
    const items = [
      { id: "1", status: "pendente" },
      { id: "2", status: "concluido" },
      { id: "3", status: "cancelado" },
    ] as any[];
    expect(filterNeedsAttention(items).map((i) => i.id)).toEqual(["1"]);
  });

  it("ordena por prioridade, alta primeiro", () => {
    const items = [
      { id: "baixa", status: "pendente", priority: "baixa" },
      { id: "alta", status: "pendente", priority: "alta" },
      { id: "media", status: "pendente", priority: "media" },
    ] as any[];
    expect(filterNeedsAttention(items).map((i) => i.id)).toEqual([
      "alta",
      "media",
      "baixa",
    ]);
  });

  it("retorna lista vazia quando não há pendentes", () => {
    const items = [
      { id: "1", status: "em_andamento" },
      { id: "2", status: "concluido" },
    ] as any[];
    expect(filterNeedsAttention(items)).toEqual([]);
  });
});
