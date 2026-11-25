import { describe, expect, it } from "vitest";
import { MAINTENANCE_PRIORITY_LABEL, MAINTENANCE_TYPE_LABEL, MAINTENANCE_EVENT_LABEL } from "./labels";

describe("MAINTENANCE_PRIORITY_LABEL / MAINTENANCE_TYPE_LABEL", () => {
  it("tem rótulo para os 3 níveis de prioridade", () => {
    expect(Object.keys(MAINTENANCE_PRIORITY_LABEL)).toHaveLength(3);
  });
  it("tem rótulo para os 6 tipos", () => {
    expect(Object.keys(MAINTENANCE_TYPE_LABEL)).toHaveLength(6);
  });
});

describe("MAINTENANCE_EVENT_LABEL", () => {
  it("created não tem meta", () => {
    expect(MAINTENANCE_EVENT_LABEL("created", null)).toEqual({ title: "Ocorrência registrada", meta: null });
  });
  it("status_changed traduz o status para rótulo em PT-BR", () => {
    expect(MAINTENANCE_EVENT_LABEL("status_changed", "em_andamento")).toEqual({
      title: "Status alterado", meta: "Em andamento",
    });
  });
  it("assigned mostra o nome gravado no detail", () => {
    expect(MAINTENANCE_EVENT_LABEL("assigned", "Rafael")).toEqual({
      title: "Responsável definido", meta: "Rafael",
    });
  });
  it("note_added mostra o texto da nota", () => {
    expect(MAINTENANCE_EVENT_LABEL("note_added", "Encanador vem na terça")).toEqual({
      title: "Nota adicionada", meta: "Encanador vem na terça",
    });
  });
});
