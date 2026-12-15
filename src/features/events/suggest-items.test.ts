import { describe, expect, it } from "vitest";
import { suggestEventItems } from "@/features/events/suggest-items";

describe("suggestEventItems", () => {
  it("escala a quantidade com o número de convidados", () => {
    const four = suggestEventItems(4, "aniversario");
    const eight = suggestEventItems(8, "aniversario");

    expect(four.length).toBeGreaterThan(0);
    const drink4 = four.find((i) => i.name === "Refrigerante")!;
    const drink8 = eight.find((i) => i.name === "Refrigerante")!;
    expect(drink4.quantity).toBeCloseTo(2); // 4 * 0.5 l
    expect(drink8.quantity).toBeCloseTo(4); // 8 * 0.5 l
    expect(drink8.quantity).toBeCloseTo(drink4.quantity * 2);
  });

  it("arredonda unidades discretas para cima (não fraciona 'un')", () => {
    const items = suggestEventItems(3, "aniversario");
    const cups = items.find((i) => i.name === "Copo descartável")!;
    expect(Number.isInteger(cups.quantity)).toBe(true);
    expect(cups.quantity).toBe(3);
  });

  it("guestCount = 0 retorna lista vazia, sem dividir por zero", () => {
    expect(suggestEventItems(0, "aniversario")).toEqual([]);
  });

  it("guestCount negativo ou não finito retorna lista vazia", () => {
    expect(suggestEventItems(-5, "jantar")).toEqual([]);
    expect(suggestEventItems(Number.NaN, "jantar")).toEqual([]);
    expect(suggestEventItems(Infinity, "jantar")).toEqual([]);
  });

  it("tipo de evento sem config (sem sentido escalar por convidado) retorna lista vazia", () => {
    expect(suggestEventItems(10, "viagem")).toEqual([]);
    expect(suggestEventItems(10, "consulta_medica")).toEqual([]);
    expect(suggestEventItems(10, "manutencao")).toEqual([]);
    expect(suggestEventItems(10, "outros")).toEqual([]);
  });

  it("cada item sugerido tem nome, categoria, quantidade positiva e unidade válida", () => {
    const items = suggestEventItems(6, "jantar");
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.name.length).toBeGreaterThan(0);
      expect(item.category.length).toBeGreaterThan(0);
      expect(item.quantity).toBeGreaterThan(0);
      expect(["un", "kg", "g", "l", "ml", "pacote", "caixa"]).toContain(item.unit);
    }
  });
});
