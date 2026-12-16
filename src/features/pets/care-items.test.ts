import { describe, expect, it, vi } from "vitest";
import { getCareItems } from "./care-items";

type Call = { eq: Array<[string, unknown]>; order: string[] };

function raw(id: string, petId: string, createdAt: string) {
  return {
    id,
    pet_id: petId,
    kind: "remedio",
    name: id,
    dose: "1 comprimido",
    schedule: "Diário, 8h",
    created_at: createdAt,
  };
}

function fakeSupabase(rows: unknown[]) {
  const calls: Call[] = [];
  const from = vi.fn(() => {
    const call: Call = { eq: [], order: [] };
    calls.push(call);
    const b: Record<string, unknown> = {};
    b.select = () => b;
    b.eq = (c: string, v: unknown) => {
      call.eq.push([c, v]);
      return b;
    };
    b.order = (c: string) => {
      call.order.push(c);
      return b;
    };
    b.then = (resolve: (v: unknown) => void) => resolve({ data: rows, error: null });
    return b;
  });
  return { client: { from } as never, calls };
}

describe("getCareItems", () => {
  it("lista os cuidados de um pet, ordenados do mais antigo para o mais novo", async () => {
    const { client, calls } = fakeSupabase([
      raw("c1", "pet1", "2026-12-10T09:00:00Z"),
      raw("c2", "pet1", "2026-12-14T09:00:00Z"),
    ]);
    const items = await getCareItems(client, "pet1");
    expect(items.map((i) => i.id)).toEqual(["c1", "c2"]);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.eq).toContainEqual(["pet_id", "pet1"]);
    expect(calls[0]!.order).toEqual(["created_at"]);
  });

  it("retorna lista vazia quando o pet não tem cuidados", async () => {
    const { client } = fakeSupabase([]);
    const items = await getCareItems(client, "pet2");
    expect(items).toEqual([]);
  });

  it("propaga erro do banco em vez de engolir silenciosamente", async () => {
    const from = vi.fn(() => {
      const b: Record<string, unknown> = {};
      b.select = () => b;
      b.eq = () => b;
      b.order = () => b;
      b.then = (resolve: (v: unknown) => void) => resolve({ data: null, error: new Error("boom") });
      return b;
    });
    const client = { from } as never;
    await expect(getCareItems(client, "pet1")).rejects.toThrow("boom");
  });
});
