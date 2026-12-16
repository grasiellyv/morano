import { describe, expect, it, vi } from "vitest";
import { getRecipeDetail, getRecipes } from "./queries";

function client(result: unknown) {
  const calls: [string, unknown[]][] = [];
  const builder: Record<string, unknown> = {};
  for (const m of ["from", "select", "or", "eq", "order", "limit"]) {
    builder[m] = vi.fn((...args: unknown[]) => {
      calls.push([m, args]);
      return builder;
    });
  }
  builder.maybeSingle = vi.fn(async () => result);
  builder.then = (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok);
  return { supabase: builder as never, calls };
}

describe("getRecipes", () => {
  it("busca casa atual + próprias numa consulta só, favoritas primeiro", async () => {
    const { supabase, calls } = client({
      data: [{ id: "r1", title: "Bolo", favorite: true, home_id: "h1" }, { id: "r2", title: "Chá", favorite: false, home_id: null }],
      error: null,
    });
    const rows = await getRecipes(supabase, { homeId: "h1", userId: "u1" });
    expect(rows).toEqual([
      { id: "r1", title: "Bolo", favorite: true, personal: false },
      { id: "r2", title: "Chá", favorite: false, personal: true },
    ]);
    expect(calls.filter(([m]) => m === "from")).toHaveLength(1);
    expect(calls).toContainEqual(["or", ["home_id.eq.h1,and(home_id.is.null,author_id.eq.u1)"]]);
    expect(calls.filter(([m]) => m === "order")[0]).toEqual(["order", ["favorite", { ascending: false }]]);
  });
});

describe("getRecipeDetail", () => {
  it("devolve passos e ingredientes ordenados por position", async () => {
    const { supabase } = client({
      data: {
        id: "r1", title: "Bolo", favorite: false, home_id: "h1",
        recipe_steps: [{ position: 2, text: "Asse" }, { position: 1, text: "Bata" }],
        recipe_ingredients: [
          { id: "i2", position: 2, name: "Ovo", quantity: 3, unit: "un" },
          { id: "i1", position: 1, name: "Sal", quantity: null, unit: null },
        ],
      },
      error: null,
    });
    const d = await getRecipeDetail(supabase, "r1");
    expect(d?.steps).toEqual(["Bata", "Asse"]);
    expect(d?.ingredients.map((i) => i.name)).toEqual(["Sal", "Ovo"]);
  });

  it("devolve null quando a RLS não mostra a receita", async () => {
    const { supabase } = client({ data: null, error: null });
    expect(await getRecipeDetail(supabase, "r1")).toBeNull();
  });
});
