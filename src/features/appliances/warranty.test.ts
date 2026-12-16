import { describe, expect, it } from "vitest";
import { warrantyStatus } from "./warranty";

const today = "2026-12-16";

describe("warrantyStatus", () => {
  it.each([
    [null, "none", undefined],
    ["2026-12-15", "expired", "Fora da garantia"],
    ["2026-12-16", "expiring", "Garantia acaba hoje"],
    ["2026-12-17", "expiring", "Garantia acaba amanhã"],
    ["2027-01-05", "expiring", "Garantia acaba em 20 dias"],
    ["2027-01-15", "expiring", "Garantia acaba em 30 dias"],
    ["2027-01-16", "active", "Na garantia"],
    ["2029-01-01", "active", "Na garantia"],
  ])("%s → %s", (until, kind, label) => {
    const status = warrantyStatus(until, today);
    expect(status.kind).toBe(kind);
    if (label) expect(status).toHaveProperty("label", label);
  });

  it("conta dias de calendário na virada do ano", () => {
    expect(warrantyStatus("2027-01-01", "2026-12-31")).toMatchObject({ kind: "expiring", days: 1 });
  });
});
