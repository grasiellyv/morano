import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const tables: string[] = [];
let tableResult: unknown = { data: null, error: null };
let row: unknown = null;
const builder: Record<string, unknown> = {};
for (const m of ["select", "eq", "insert", "update", "delete"]) builder[m] = vi.fn(() => builder);
builder.maybeSingle = vi.fn(async () => ({ data: row, error: null }));
builder.then = (ok: (v: unknown) => unknown) => Promise.resolve(tableResult).then(ok);
let currentTable = "";

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc,
    from: (t: string) => {
      tables.push(t);
      currentTable = t;
      if (t === "profiles") {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { current_home_id: "h1" } }) }) }) };
      }
      return builder;
    },
  }),
}));
vi.mock("@/lib/auth/require-user", () => ({ requireUser: async () => ({ id: "u1" }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { addPantryItem, deletePantryItem, restockPantryItem, updatePantryItemQuantity } from "./actions";

const id = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.clearAllMocks();
  tables.length = 0;
  currentTable = "";
  row = null;
  tableResult = { data: [{ id }], error: null };
});

describe("addPantryItem", () => {
  it("cadastra na casa atual", async () => {
    const res = await addPantryItem({ name: " Arroz ", quantity: 1, unit: "kg", lowThreshold: 2 });
    expect(res.ok).toBe(true);
    expect(builder.insert).toHaveBeenCalledWith({ home_id: "h1", name: "Arroz", quantity: 1, unit: "kg", low_threshold: 2 });
  });

  it("abaixo do mínimo NÃO mexe na lista de compras", async () => {
    await addPantryItem({ name: "Arroz", quantity: 0, unit: "kg", lowThreshold: 2 });
    expect(rpc).not.toHaveBeenCalled();
    expect(tables).not.toContain("shopping_items");
  });

  it("recusa quantidade negativa", async () => {
    expect((await addPantryItem({ name: "Arroz", quantity: -1, unit: "kg", lowThreshold: 2 })).ok).toBe(false);
    expect(builder.insert).not.toHaveBeenCalled();
  });
});

describe("updatePantryItemQuantity", () => {
  it("abaixo do mínimo NÃO mexe na lista de compras", async () => {
    expect((await updatePantryItemQuantity(id, 0)).ok).toBe(true);
    expect(builder.update).toHaveBeenCalledWith({ quantity: 0 });
    expect(rpc).not.toHaveBeenCalled();
    expect(tables).not.toContain("shopping_items");
  });

  it("falha se o item não é da casa atual", async () => {
    tableResult = { data: [], error: null };
    expect((await updatePantryItemQuantity(id, 3)).ok).toBe(false);
  });
});

describe("deletePantryItem", () => {
  it("apaga só na casa atual", async () => {
    expect((await deletePantryItem(id)).ok).toBe(true);
    expect(builder.eq).toHaveBeenCalledWith("home_id", "h1");
  });
});

describe("restockPantryItem", () => {
  it("chama add_shopping_item com nome e unidade, sem tocar na quantidade do estoque", async () => {
    row = { name: "Arroz", unit: "kg" };
    rpc.mockResolvedValue({ data: { result: "inserted", id: "x" }, error: null });
    expect(await restockPantryItem(id)).toEqual({ ok: true, message: "Arroz adicionado à lista de compras." });
    expect(rpc).toHaveBeenCalledWith("add_shopping_item", expect.objectContaining({ p_name: "Arroz", p_unit: "kg", p_quantity: 1, p_home_id: "h1" }));
    expect(builder.update).not.toHaveBeenCalled();
    expect(currentTable).toBe("pantry_items");
  });

  it("avisa quando já está na lista com outra unidade", async () => {
    row = { name: "Arroz", unit: "kg" };
    rpc.mockResolvedValue({ data: { result: "conflict", name: "Arroz", quantity: 1, unit: "pacote" }, error: null });
    expect((await restockPantryItem(id)).ok).toBe(false);
  });

  it("item inexistente", async () => {
    expect(await restockPantryItem(id)).toEqual({ ok: false, message: "Item não encontrado." });
    expect(rpc).not.toHaveBeenCalled();
  });
});
