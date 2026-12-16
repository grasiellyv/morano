import { describe, expect, it, vi } from "vitest";
import { getPantryItems } from "./queries";

function client(rows: unknown[]) {
  const builder: Record<string, unknown> = {};
  for (const m of ["from", "select", "eq", "order", "limit"]) builder[m] = vi.fn(() => builder);
  builder.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok);
  return builder as never;
}

const row = (quantity: number, low_threshold: number) => ({
  id: "1", name: "Arroz", unit: "kg", quantity, low_threshold,
});

describe("getPantryItems", () => {
  it.each([
    [5, 2, "ok"],
    [2.01, 2, "ok"],
    [2, 2, "low"],
    [0.5, 2, "low"],
    [0, 2, "critical"],
    [0, 0, "critical"],
    [1, 0, "ok"],
  ])("quantidade %s com mínimo %s → %s", async (quantity, threshold, state) => {
    const [item] = await getPantryItems(client([row(quantity, threshold)]), "h1");
    expect(item!.state).toBe(state);
  });
});
