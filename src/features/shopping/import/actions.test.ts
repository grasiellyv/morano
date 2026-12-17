import { beforeEach, describe, expect, it, vi } from "vitest";

const add = vi.fn();
let perms: { bypass: boolean; can_manage_shopping?: boolean } = { bypass: true };
const revalidatePath = vi.fn();
const CAT = "00000000-0000-4000-8000-000000000002";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/require-user", () => ({ requireUser: async () => ({ id: "u1" }) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => {
      const b: Record<string, unknown> = {};
      b.select = () => b;
      b.eq = () => b;
      b.maybeSingle = async () => ({ data: { current_home_id: "h1" } });
      return b;
    },
  }),
}));
vi.mock("@/features/members/permissions", () => ({ getMemberPermissions: async () => perms }));
vi.mock("@/features/shopping/queries-categories", () => ({ getCategories: async () => [{ id: CAT }] }));
vi.mock("@/features/shopping/add-item", () => ({ addShoppingItem: (...a: unknown[]) => add(...a) }));
vi.mock("@/lib/telemetry", () => ({ trackEvent: async () => {} }));
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));

import { importItems } from "./actions";

const item = (name: string, categoryId: string | null = CAT) => ({ name, quantity: 2, unit: "kg", categoryId });

beforeEach(() => {
  add.mockReset().mockResolvedValue({ result: "inserted", id: "i1" });
  revalidatePath.mockReset();
  perms = { bypass: true };
});

describe("importItems", () => {
  it("não grava sem permissão", async () => {
    perms = { bypass: false, can_manage_shopping: false };
    expect(await importItems([item("Arroz")])).toMatchObject({ ok: false });
    expect(add).not.toHaveBeenCalled();
  });

  it.each([[[]], [Array.from({ length: 101 }, () => item("Sal"))], [[{ name: "" }]]])("rejeita entrada inválida %#", async (input) => {
    expect(await importItems(input)).toMatchObject({ ok: false });
    expect(add).not.toHaveBeenCalled();
  });

  it("conta o que entrou, somou, conflitou e falhou, sem parar no meio", async () => {
    add
      .mockResolvedValueOnce({ result: "inserted", id: "a" })
      .mockResolvedValueOnce({ result: "merged", name: "Leite", quantity: 4, unit: "kg" })
      .mockResolvedValueOnce({ result: "conflict", name: "Queijo", quantity: 1, unit: "un" })
      .mockResolvedValueOnce({ result: "error", forbidden: false })
      .mockResolvedValueOnce({ result: "inserted", id: "b" });
    const res = await importItems(["Arroz", "Leite", "Queijo", "Café", "Sal"].map((n) => item(n)));
    expect(res).toEqual({ ok: true, added: 2, merged: 1, conflicts: ["Queijo"], failed: ["Café"] });
    expect(revalidatePath).toHaveBeenCalledWith("/compras");
    expect(revalidatePath).toHaveBeenCalledWith("/inicio");
  });

  it("categoria que não é da casa vira sem categoria", async () => {
    await importItems([item("Arroz", "00000000-0000-4000-8000-000000000099")]);
    expect(add.mock.calls[0]![1]).toMatchObject({ homeId: "h1", categoryId: null, mission: "abastecimento" });
  });
});
