import { describe, expect, it, vi } from "vitest";
import { hasAnyTask } from "./queries";

function makeSupabase(rows: unknown[] | null, error: unknown = null) {
  const calls: Record<string, ReturnType<typeof vi.fn>> = {};
  const from = vi.fn();
  const chain: Record<string, unknown> = {
    then: (res: (v: unknown) => unknown) => Promise.resolve({ data: rows, error }).then(res),
  };
  for (const m of ["select", "eq", "in", "limit"]) {
    calls[m] = vi.fn(() => chain);
    chain[m] = calls[m];
  }
  from.mockReturnValue(chain);
  return { supabase: { from } as never, calls, from };
}

describe("hasAnyTask", () => {
  it("é verdadeiro quando há ao menos uma tarefa ativa/pausada", async () => {
    const { supabase } = makeSupabase([{ id: "t1" }]);
    expect(await hasAnyTask(supabase, "h1")).toBe(true);
  });

  it("é falso quando não há linhas", async () => {
    const { supabase } = makeSupabase([]);
    expect(await hasAnyTask(supabase, "h1")).toBe(false);
  });

  it("com um erro na consulta, assume que há tarefas (não mostra casa vazia)", async () => {
    const { supabase } = makeSupabase(null, { message: "boom" });
    expect(await hasAnyTask(supabase, "h1")).toBe(true);
  });

  it("consulta tasks da casa, só ativas e pausadas, com limit(1)", async () => {
    const { supabase, calls, from } = makeSupabase([]);
    await hasAnyTask(supabase, "h1");
    expect(from).toHaveBeenCalledWith("tasks");
    expect(calls.eq).toHaveBeenCalledWith("home_id", "h1");
    expect(calls.in).toHaveBeenCalledWith("status", ["active", "paused"]);
    expect(calls.limit).toHaveBeenCalledWith(1);
  });
});
