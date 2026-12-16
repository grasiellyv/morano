import { describe, expect, it } from "vitest";
import { recipeSchema } from "./schemas";

const base = { title: "Bolo", personal: false, ingredients: [], steps: [] };

describe("recipeSchema", () => {
  it("exige título", () => {
    expect(recipeSchema.safeParse({ ...base, title: "   " }).success).toBe(false);
  });

  it("aceita ingrediente só com nome", () => {
    const r = recipeSchema.parse({ ...base, ingredients: [{ name: " Sal " }] });
    expect(r.ingredients).toEqual([{ name: "Sal", quantity: null, unit: null }]);
  });

  it("rejeita quantidade zero ou negativa", () => {
    expect(recipeSchema.safeParse({ ...base, ingredients: [{ name: "Sal", quantity: 0 }] }).success).toBe(false);
  });

  it("rejeita unidade desconhecida", () => {
    expect(recipeSchema.safeParse({ ...base, ingredients: [{ name: "Sal", unit: "xícara" }] }).success).toBe(false);
  });

  it("rejeita passo com mais de 1000 caracteres", () => {
    expect(recipeSchema.safeParse({ ...base, steps: ["a".repeat(1001)] }).success).toBe(false);
  });
});
