import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
let tableResult: unknown = { data: null, error: null };
const builder: Record<string, unknown> = {};
for (const m of ["select", "eq", "in", "update", "delete", "order"]) builder[m] = vi.fn(() => builder);
builder.maybeSingle = vi.fn(async () => ({ data: { current_home_id: "h1" }, error: null }));
builder.then = (ok: (v: unknown) => unknown) => Promise.resolve(tableResult).then(ok);

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ from: () => builder, rpc }),
}));
vi.mock("@/lib/auth/require-user", () => ({ requireUser: async () => ({ id: "u1" }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import {
  addRecipeIngredientsToShoppingList,
  createRecipe,
  deleteRecipe,
  toggleFavoriteRecipe,
  updateRecipe,
} from "./actions";

const id = "11111111-1111-4111-8111-111111111111";
const i1 = "22222222-2222-4222-8222-222222222222";
const i2 = "33333333-3333-4333-8333-333333333333";

beforeEach(() => {
  rpc.mockReset();
  tableResult = { data: null, error: null };
});

describe("createRecipe / updateRecipe", () => {
  const input = { title: "Bolo", personal: true, ingredients: [{ name: "Ovo" }], steps: ["Bata"] };

  it("cria pelo save_recipe e devolve o id", async () => {
    rpc.mockResolvedValue({ data: id, error: null });
    expect(await createRecipe(input)).toEqual({ ok: true, id });
    expect(rpc).toHaveBeenCalledWith("save_recipe", expect.objectContaining({ p_personal: true, p_title: "Bolo", p_steps: ["Bata"] }));
  });

  it("não chama o banco com título vazio", async () => {
    expect((await createRecipe({ ...input, title: "" })).ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("edita passando o id", async () => {
    rpc.mockResolvedValue({ data: id, error: null });
    await updateRecipe(id, input);
    expect(rpc).toHaveBeenCalledWith("save_recipe", expect.objectContaining({ p_id: id }));
  });

  it("devolve mensagem quando o banco recusa", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await createRecipe(input)).toEqual({ ok: false, message: "Não foi possível salvar a receita. Tente novamente." });
  });
});

describe("deleteRecipe / toggleFavoriteRecipe", () => {
  it("falha quando nenhuma linha foi apagada", async () => {
    tableResult = { data: [], error: null };
    expect((await deleteRecipe(id)).ok).toBe(false);
  });

  it("apaga", async () => {
    tableResult = { data: [{ id }], error: null };
    expect((await deleteRecipe(id)).ok).toBe(true);
  });

  it("favorita", async () => {
    tableResult = { data: [{ id }], error: null };
    expect((await toggleFavoriteRecipe(id, true)).ok).toBe(true);
    expect(builder.update).toHaveBeenCalledWith({ favorite: true });
  });
});

describe("addRecipeIngredientsToShoppingList", () => {
  const rows = { data: [{ id: i2, name: "Farinha", quantity: 2, unit: "kg" }], error: null };

  it("só os selecionados viram item, por add_shopping_item", async () => {
    tableResult = rows;
    rpc.mockResolvedValue({ data: { result: "inserted", id: "x" }, error: null });
    const res = await addRecipeIngredientsToShoppingList(id, [i2]);
    expect(builder.in).toHaveBeenCalledWith("id", [i2]);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("add_shopping_item", expect.objectContaining({ p_name: "Farinha", p_quantity: 2, p_unit: "kg", p_home_id: "h1" }));
    expect(res).toEqual({ ok: true, message: "1 ingrediente na lista de compras." });
  });

  it("ingrediente sem quantidade nem unidade vai como 1 un", async () => {
    tableResult = { data: [{ id: i1, name: "Sal", quantity: null, unit: null }], error: null };
    rpc.mockResolvedValue({ data: { result: "inserted", id: "x" }, error: null });
    await addRecipeIngredientsToShoppingList(id, [i1]);
    expect(rpc).toHaveBeenCalledWith("add_shopping_item", expect.objectContaining({ p_quantity: 1, p_unit: "un" }));
  });

  it("chamar duas vezes chama o banco duas vezes: a soma é dele", async () => {
    tableResult = rows;
    rpc.mockResolvedValue({ data: { result: "merged", name: "Farinha", quantity: 4, unit: "kg" }, error: null });
    await addRecipeIngredientsToShoppingList(id, [i2]);
    await addRecipeIngredientsToShoppingList(id, [i2]);
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it("avisa quais ficaram de fora por unidade diferente", async () => {
    tableResult = rows;
    rpc.mockResolvedValue({ data: { result: "conflict", name: "Farinha", quantity: 1, unit: "pacote" }, error: null });
    const res = await addRecipeIngredientsToShoppingList(id, [i2]);
    expect(res).toEqual({ ok: false, message: "Já estão na lista com outra unidade: Farinha." });
  });

  it("sem permissão de compras", async () => {
    tableResult = rows;
    rpc.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await addRecipeIngredientsToShoppingList(id, [i2])).toEqual({ ok: false, message: "Sem permissão para gerenciar compras." });
  });
});
