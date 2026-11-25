import { describe, expect, it } from "vitest";
import { parseMaintenanceItems, MAX_MAINTENANCE_ITEMS } from "./maintenance-items";

describe("parseMaintenanceItems", () => {
  it("vazio retorna lista vazia", () => {
    expect(parseMaintenanceItems(null)).toEqual({ ok: true, items: [] });
  });
  it("acima do limite retorna erro com o substantivo certo", () => {
    const many = JSON.stringify(
      Array.from({ length: MAX_MAINTENANCE_ITEMS + 1 }, (_, i) => ({
        name: `item${i}`, quantity: 1, unit: "un", category_id: null,
      })),
    );
    const result = parseMaintenanceItems(many);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain("ocorrência");
  });
});
