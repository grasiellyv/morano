import { describe, expect, it } from "vitest";
import { buildAttention } from "./attention";

const build = (warranty_until: string | null) =>
  buildAttention({
    overdue: [],
    shoppingPending: [],
    reorder: [],
    maintenance: [],
    appliances: [{ id: "a1", name: "Geladeira", warranty_until }],
    today: "2026-12-16",
    assigneeName: () => null,
  });

describe("aviso de garantia no Início", () => {
  it("avisa quando a garantia acaba em até 30 dias", () => {
    expect(build("2027-01-05")).toEqual([
      expect.objectContaining({ kind: "warranty", title: "Geladeira", href: "/casa/equipamentos/a1", badge: "Garantia" }),
    ]);
  });

  it.each([null, "2027-06-01", "2026-12-01"])("não avisa com garantia %s", (date) => {
    expect(build(date)).toEqual([]);
  });
});
