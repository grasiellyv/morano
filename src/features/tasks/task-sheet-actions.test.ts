import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const from = vi.fn();
vi.mock("@/lib/auth/require-user", () => ({ requireUser: async () => ({ id: "u1", email: "u@x.com" }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc, from }) }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/lib/telemetry", () => ({ trackEvent: vi.fn() }));
const getMemberPermissions = vi.fn();
vi.mock("@/features/members/permissions", () => ({
  getMemberPermissions: (...a: unknown[]) => getMemberPermissions(...a),
}));

import { PLAN_LIMIT_ERRORS } from "@/constants/plans";
import { archiveTask, deleteTask, unarchiveTask, undoSkipOccurrence } from "./actions";

const idle = { status: "idle" as const };
const fd = (extra: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
};

/** Cadeia thenable do supabase-js: qualquer método devolve a própria cadeia; await resolve `result`. */
function chain(result: unknown) {
  const c: Record<string, unknown> = {};
  for (const m of ["select", "update", "delete", "eq", "limit", "maybeSingle"]) {
    c[m] = vi.fn(() => c);
  }
  c.then = (res: (v: unknown) => unknown) => Promise.resolve(result).then(res);
  return c as Record<string, ReturnType<typeof vi.fn>> & { then: unknown };
}

/** Roteia from(tabela) para cadeias pré-programadas, em ordem de chamada por tabela. */
function routeFrom(map: Record<string, ReturnType<typeof chain>[]>) {
  const calls: Record<string, ReturnType<typeof chain>[]> = {};
  from.mockImplementation((table: string) => {
    const next = map[table]?.shift();
    if (!next) throw new Error(`from("${table}") inesperado`);
    (calls[table] ??= []).push(next);
    return next;
  });
  return calls;
}

const profile = () => chain({ data: { current_home_id: "h1" }, error: null });

beforeEach(() => {
  rpc.mockReset();
  from.mockReset();
  revalidatePath.mockReset();
  getMemberPermissions.mockReset();
  getMemberPermissions.mockResolvedValue({ bypass: true, can_manage_tasks: true, task_room_ids: [] });
});

describe("archiveTask — sempre arquiva", () => {
  it.each([
    ["com histórico", [{ id: "occ1" }]],
    ["sem histórico", []],
  ])("%s: update status=archived e nunca delete", async (_label, history) => {
    const tasks = chain({ data: [{ id: "t1" }], error: null });
    void history;
    const calls = routeFrom({ profiles: [profile()], tasks: [tasks] });

    const res = await archiveTask(idle, fd({ id: "t1" }));

    expect(res).toEqual({ status: "success", message: "Tarefa descontinuada." });
    expect(tasks.update).toHaveBeenCalledWith({ status: "archived" });
    expect(tasks.delete).not.toHaveBeenCalled();
    expect(calls.tasks).toHaveLength(1);
    expect(from).not.toHaveBeenCalledWith("task_occurrences");
    expect(revalidatePath).toHaveBeenCalledWith("/rotina");
  });

  it("erro do banco não vira sucesso", async () => {
    routeFrom({ profiles: [profile()], tasks: [chain({ error: { code: "x" } })] });
    expect((await archiveTask(idle, fd({ id: "t1" }))).status).toBe("error");
  });
});

describe("escopo da casa e 0 linhas", () => {
  it("archiveTask filtra por home_id e erra com 0 linhas", async () => {
    const tasks = chain({ data: [], error: null });
    routeFrom({ profiles: [profile()], tasks: [tasks] });
    const res = await archiveTask(idle, fd({ id: "t1" }));
    expect(res.status).toBe("error");
    expect(tasks.eq).toHaveBeenCalledWith("home_id", "h1");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("deleteTask filtra por home_id e erra com 0 linhas", async () => {
    const tasks = chain({ data: [], error: null });
    routeFrom({ profiles: [profile()], tasks: [tasks] });
    const res = await deleteTask(idle, fd({ id: "t1" }));
    expect(res.status).toBe("error");
    expect(tasks.eq).toHaveBeenCalledWith("home_id", "h1");
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("deleteTask com 1 linha: sucesso", async () => {
    const tasks = chain({ data: [{ id: "t1" }], error: null });
    routeFrom({ profiles: [profile()], tasks: [tasks] });
    expect(await deleteTask(idle, fd({ id: "t1" }))).toEqual({ status: "success", message: "Tarefa excluída." });
    expect(tasks.eq).toHaveBeenCalledWith("home_id", "h1");
  });

  it("unarchiveTask filtra por home_id", async () => {
    const tasks = chain({ data: [{ id: "t1" }], error: null });
    routeFrom({ profiles: [profile()], tasks: [tasks] });
    await unarchiveTask(idle, fd({ id: "t1" }));
    expect(tasks.eq).toHaveBeenCalledWith("home_id", "h1");
  });
});

describe("unarchiveTask", () => {
  it("sem permissão: erro e nenhum update", async () => {
    getMemberPermissions.mockResolvedValue({ bypass: false, can_manage_tasks: false, task_room_ids: [] });
    routeFrom({ profiles: [profile()] });
    const res = await unarchiveTask(idle, fd({ id: "t1" }));
    expect(res).toEqual({ status: "error", message: "Sem permissão para gerenciar tarefas." });
    expect(from).not.toHaveBeenCalledWith("tasks");
  });

  it("com permissão: update status=active filtrando status=archived", async () => {
    const tasks = chain({ data: [{ id: "t1" }], error: null });
    routeFrom({ profiles: [profile()], tasks: [tasks] });
    const res = await unarchiveTask(idle, fd({ id: "t1" }));
    expect(res).toEqual({ status: "success", message: "Tarefa reativada." });
    expect(tasks.update).toHaveBeenCalledWith({ status: "active" });
    expect(tasks.eq).toHaveBeenCalledWith("id", "t1");
    expect(tasks.eq).toHaveBeenCalledWith("status", "archived");
    expect(revalidatePath).toHaveBeenCalledWith("/rotina");
  });

  it("0 linhas afetadas: erro, nunca sucesso", async () => {
    routeFrom({ profiles: [profile()], tasks: [chain({ data: [], error: null })] });
    expect(await unarchiveTask(idle, fd({ id: "t1" }))).toEqual({
      status: "error",
      message: "Não foi possível reativar. A tarefa mudou.",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("limite do plano vira a mensagem do plano", async () => {
    routeFrom({ profiles: [profile()], tasks: [chain({ data: null, error: { code: "P0001", message: "plan_limit_tasks" } })] });
    expect(await unarchiveTask(idle, fd({ id: "t1" }))).toEqual({
      status: "error",
      message: PLAN_LIMIT_ERRORS.plan_limit_tasks,
    });
  });

  it("id vazio", async () => {
    expect(await unarchiveTask(idle, new FormData())).toEqual({ status: "error", message: "ID inválido." });
    expect(from).not.toHaveBeenCalled();
  });
});

describe("undoSkipOccurrence", () => {
  it("sucesso quando pulada e o update afeta 1 linha", async () => {
    rpc.mockResolvedValue({ data: { result: "ok", status: "skipped" }, error: null });
    const occ = chain({ data: [{ id: "o1" }], error: null });
    routeFrom({ task_occurrences: [occ] });

    expect(await undoSkipOccurrence(idle, fd({ occurrence_id: "o1" }))).toEqual({ status: "success" });
    expect(rpc).toHaveBeenCalledWith("task_occurrence_access", { p_occurrence_id: "o1" });
    expect(occ.update).toHaveBeenCalledWith({ status: "pending", completed_at: null, completed_by: null });
    expect(occ.eq).toHaveBeenCalledWith("id", "o1");
    expect(occ.eq).toHaveBeenCalledWith("status", "skipped");
    expect(revalidatePath).toHaveBeenCalledWith("/rotina");
  });

  it("no_refresh não revalida", async () => {
    rpc.mockResolvedValue({ data: { result: "ok", status: "skipped" }, error: null });
    routeFrom({ task_occurrences: [chain({ data: [{ id: "o1" }], error: null })] });
    await undoSkipOccurrence(idle, fd({ occurrence_id: "o1", no_refresh: "1" }));
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("status concluída: erro e nenhum update", async () => {
    rpc.mockResolvedValue({ data: { result: "ok", status: "completed" }, error: null });
    expect(await undoSkipOccurrence(idle, fd({ occurrence_id: "o1" }))).toEqual({
      status: "error",
      message: "Não foi possível desfazer. A tarefa mudou.",
    });
    expect(from).not.toHaveBeenCalled();
  });

  it("update afetando 0 linhas: erro, nunca sucesso", async () => {
    rpc.mockResolvedValue({ data: { result: "ok", status: "skipped" }, error: null });
    routeFrom({ task_occurrences: [chain({ data: [], error: null })] });
    const res = await undoSkipOccurrence(idle, fd({ occurrence_id: "o1" }));
    expect(res).toEqual({ status: "error", message: "Não foi possível desfazer. A tarefa mudou." });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("erro do update: erro", async () => {
    rpc.mockResolvedValue({ data: { result: "ok", status: "skipped" }, error: null });
    routeFrom({ task_occurrences: [chain({ data: null, error: { code: "x" } })] });
    expect((await undoSkipOccurrence(idle, fd({ occurrence_id: "o1" }))).status).toBe("error");
  });

  it.each([
    ["not_found", "Ocorrência não encontrada."],
    ["forbidden", "Sem permissão para pular tarefas."],
    ["forbidden_room", "Sem acesso a este cômodo."],
  ])("%s vira a mensagem de skipOccurrence, sem update", async (result, message) => {
    rpc.mockResolvedValue({ data: { result }, error: null });
    expect(await undoSkipOccurrence(idle, fd({ occurrence_id: "o1" }))).toEqual({ status: "error", message });
    expect(from).not.toHaveBeenCalled();
  });

  it("erro do rpc e id vazio", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "XX000" } });
    expect((await undoSkipOccurrence(idle, fd({ occurrence_id: "o1" }))).status).toBe("error");
    rpc.mockClear();
    expect(await undoSkipOccurrence(idle, new FormData())).toEqual({ status: "error", message: "ID inválido." });
    expect(rpc).not.toHaveBeenCalled();
  });
});
