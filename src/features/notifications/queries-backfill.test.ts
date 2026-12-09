import { describe, expect, it, vi } from "vitest";
import { backfillDueTodayNotifications } from "./queries";

function makeSupabase(occRows: unknown[]) {
  const occ: Record<string, ReturnType<typeof vi.fn>> = {};
  const result = { data: occRows, error: null };
  const chain: Record<string, unknown> = {
    then: (res: (v: unknown) => unknown) => Promise.resolve(result).then(res),
  };
  for (const m of ["select", "eq", "in", "lte"]) {
    occ[m] = vi.fn(() => chain);
    chain[m] = occ[m];
  }
  const inserted: unknown[] = [];
  const notifChain: Record<string, unknown> = {
    then: (res: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(res),
    insert: vi.fn((row: unknown) => {
      inserted.push(row);
      return Promise.resolve({ error: null });
    }),
  };
  notifChain.select = () => notifChain;
  notifChain.eq = () => notifChain;
  const supabase = {
    from: (t: string) => (t === "task_occurrences" ? chain : notifChain),
  };
  return { supabase: supabase as never, occ, inserted };
}

describe("backfillDueTodayNotifications - tarefas arquivadas", () => {
  it("seleciona o embed com !inner e filtra task.status em active/paused", async () => {
    const { supabase, occ } = makeSupabase([]);
    await backfillDueTodayNotifications(supabase, "h1", "2026-12-09");
    expect(occ.select).toHaveBeenCalledWith(
      "id, task_id, scheduled_for, task:tasks!inner(title, status)",
    );
    expect(occ.in).toHaveBeenCalledWith("task.status", ["active", "paused"]);
  });
});
