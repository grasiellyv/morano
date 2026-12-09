import { describe, expect, it, vi } from "vitest";
import { getOccurrencesForMonth, getOccurrencesForWeek } from "./queries";

function makeSupabase(rows: unknown[]) {
  const calls: Record<string, ReturnType<typeof vi.fn>> = {};
  const chain: Record<string, unknown> = {
    then: (res: (v: unknown) => unknown) =>
      Promise.resolve({ data: rows, error: null }).then(res),
  };
  for (const m of ["select", "eq", "in", "gte", "lte"]) {
    calls[m] = vi.fn(() => chain);
    chain[m] = calls[m];
  }
  return { supabase: { from: () => chain } as never, calls };
}

describe("getOccurrencesForMonth - tarefas arquivadas", () => {
  it("usa tasks!inner e filtra task.status em active/paused", async () => {
    const { supabase, calls } = makeSupabase([]);
    await getOccurrencesForMonth(supabase, "h1", 2026, 12);
    expect(calls.select).toHaveBeenCalledWith("scheduled_for, status, task:tasks!inner(status)");
    expect(calls.in).toHaveBeenCalledWith("task.status", ["active", "paused"]);
  });
});

describe("getOccurrencesForWeek - tarefas arquivadas", () => {
  it("descarta ocorrências de tarefa arquivada", async () => {
    const mk = (id: string, status: string) => ({ id, task: { status, title: id } });
    const { supabase } = makeSupabase([mk("a", "active"), mk("b", "archived"), mk("c", "paused")]);
    const rows = await getOccurrencesForWeek(supabase, "h1", "2026-12-06");
    expect(rows.map((r) => r.id)).toEqual(["a", "c"]);
  });
});
