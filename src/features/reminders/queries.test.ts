import { describe, expect, it, vi } from "vitest";
import { getReminders } from "./queries";

describe("getReminders", () => {
  it("lista os do usuário na casa atual, ordenados por due_at", async () => {
    const b: Record<string, unknown> = {};
    for (const m of ["from", "select", "eq", "order", "limit"]) b[m] = vi.fn(() => b);
    b.then = (ok: (v: unknown) => unknown) =>
      Promise.resolve({
        data: [{ id: "1", title: "Pagar", kind: "livre", task_id: null, due_at: "2026-12-20T12:00:00Z", lead_minutes: 15, repeat_rule: "mensal", notified_at: null }],
        error: null,
      }).then(ok);
    expect(await getReminders(b as never, { homeId: "h1", userId: "u1" })).toEqual([
      { id: "1", title: "Pagar", kind: "livre", taskId: null, dueAt: "2026-12-20T12:00:00Z", leadMinutes: 15, repeat: "mensal", done: false },
    ]);
    expect(b.eq).toHaveBeenCalledWith("user_id", "u1");
    expect(b.eq).toHaveBeenCalledWith("home_id", "h1");
    expect(b.order).toHaveBeenCalledWith("due_at", { ascending: true });
  });
});
