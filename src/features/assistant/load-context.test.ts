import { describe, expect, it, vi } from "vitest";
import { loadContext } from "./load-context";

/**
 * Builder encadeável e "thenable": cada método devolve o próprio objeto, e o
 * `await` final (em qualquer ponto da cadeia) resolve pro resultado mockado —
 * assim não importa quantos `.eq`/`.order`/`.limit` o código real encadeia.
 */
function chainable(result: { data: unknown; count: number | null; error: unknown }) {
  const builder: Record<string, unknown> = {
    select: vi.fn(() => builder),
    eq: vi.fn(() => builder),
    in: vi.fn(() => builder),
    lte: vi.fn(() => builder),
    gte: vi.fn(() => builder),
    order: vi.fn(() => builder),
    limit: vi.fn(() => builder),
    then: (resolve: (v: typeof result) => unknown) => Promise.resolve(result).then(resolve),
  };
  return builder;
}

function fakeSupabase(results: {
  shopping: { data: unknown; count: number | null; error: unknown };
  occurrences: { data: unknown; count: number | null; error: unknown };
  maintenance: { data: unknown; count: number | null; error: unknown };
}) {
  const builders: Record<string, unknown> = {
    shopping_items: chainable(results.shopping),
    task_occurrences: chainable(results.occurrences),
    maintenance_items: chainable(results.maintenance),
  };
  const from = vi.fn((table: string) => builders[table]);
  return { client: { from } as never };
}

describe("loadContext", () => {
  it("usa a contagem exata (count), não o tamanho capado pelo LIMIT", async () => {
    // 75 itens de compra pendentes, mas a seção capa em 60 linhas no `data`.
    const cappedData = Array.from({ length: 60 }, (_, i) => ({ id: `s${i}`, name: `Item ${i}` }));
    const { client } = fakeSupabase({
      shopping: { data: cappedData, count: 75, error: null },
      occurrences: { data: [], count: 0, error: null },
      maintenance: { data: [], count: 0, error: null },
    });

    const { counts } = await loadContext(client, "home-1", "2026-12-15");

    expect(counts.shopping).toBe(75);
    expect(counts.shopping).not.toBe(cappedData.length);
  });

  it("cai pro length capado quando o Postgrest devolve count null", async () => {
    const data = [{ id: "s1", name: "Leite" }];
    const { client } = fakeSupabase({
      shopping: { data, count: null, error: null },
      occurrences: { data: [], count: null, error: null },
      maintenance: { data: [], count: null, error: null },
    });

    const { counts } = await loadContext(client, "home-1", "2026-12-15");

    expect(counts).toEqual({ shopping: 1, occurrences: 0, maintenance: 0 });
  });
});
