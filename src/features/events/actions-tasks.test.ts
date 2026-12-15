import { beforeEach, describe, expect, it, vi } from "vitest";

const EV = "11111111-1111-4111-8111-111111111111";
const TASK = "22222222-2222-4222-8222-222222222222";
const OTHER_HOME_TASK = "33333333-3333-4333-8333-333333333333";

const insert = vi.fn();
const update = vi.fn();
const del = vi.fn();
let permissions: { bypass?: boolean; can_manage_events?: boolean } = { bypass: true };
/** Linha devolvida pelo `select(...).maybeSingle()` de `event_tasks` em `cycleEventTaskStatus`.
 * `null` simula a RLS/filtro por `home_id` não encontrando a tarefa — caso de id de outra casa. */
let taskRow: { event_id: string; status: string } | null = { event_id: EV, status: "pendente" };

/**
 * Fake mínimo do client: `from("profiles")` resolve só via `.maybeSingle()` (lookup da casa
 * atual); `from("event_tasks")` resolve via `.maybeSingle()` quando a cadeia termina nele
 * (lookup de uma linha) e via `.then()` quando termina em `.select(...)` sem `.maybeSingle()`
 * (insert/update/delete seguidos de `.select(...)`, como no supabase-js real).
 */
function fakeSupabase() {
  return {
    from(table: string) {
      const b: Record<string, unknown> = {};
      const self = () => b;
      b.select = self;
      b.eq = self;
      b.insert = (row: unknown) => {
        insert(row);
        return b;
      };
      b.update = (row: unknown) => {
        update(row);
        return b;
      };
      b.delete = () => {
        del();
        return b;
      };
      b.maybeSingle = async () =>
        table === "profiles" ? { data: { current_home_id: "h1" }, error: null } : { data: taskRow, error: null };
      b.then = (resolve: (v: unknown) => void) => resolve({ data: [{ id: TASK, event_id: EV }], error: null });
      return b;
    },
  };
}

vi.mock("@/lib/auth/require-user", () => ({ requireUser: async () => ({ id: "u1", email: "u@x.com" }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fakeSupabase() }));
vi.mock("@/features/members/permissions", () => ({ getMemberPermissions: async () => permissions }));
const getEventTasks = vi.fn();
vi.mock("@/features/events/event-tasks-queries", () => ({
  getEventTasks: (...a: unknown[]) => getEventTasks(...a),
}));

import { addEventTask, cycleEventTaskStatus, removeEventTask } from "./actions-tasks";

function addForm(title: string) {
  const fd = new FormData();
  fd.set("event_id", EV);
  fd.set("title", title);
  return fd;
}

function idForm(id: string) {
  const fd = new FormData();
  fd.set("id", id);
  return fd;
}

beforeEach(() => {
  insert.mockReset();
  update.mockReset();
  del.mockReset();
  getEventTasks.mockReset();
  getEventTasks.mockResolvedValue([
    { id: TASK, event_id: EV, title: "Comprar bolo", status: "pendente", created_at: "2026-12-15T00:00:00Z" },
  ]);
  permissions = { bypass: true };
  taskRow = { event_id: EV, status: "pendente" };
});

describe("addEventTask", () => {
  it("adiciona a tarefa e devolve a lista atualizada", async () => {
    const res = await addEventTask(addForm("Comprar bolo"));
    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ home_id: "h1", event_id: EV, title: "Comprar bolo" }),
    );
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.tasks).toHaveLength(1);
  });

  it("sem permissão de gerenciar eventos, recusa e não insere", async () => {
    permissions = { bypass: false, can_manage_events: false };
    const res = await addEventTask(addForm("Comprar bolo"));
    expect(insert).not.toHaveBeenCalled();
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.message).toContain("permissão");
  });
});

describe("cycleEventTaskStatus", () => {
  it("avança pendente → andamento", async () => {
    const res = await cycleEventTaskStatus(idForm(TASK));
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({ status: "andamento" });
    expect(res.ok).toBe(true);
  });

  it("tarefa de outra casa: não encontra a linha (escopo por home_id) e não executa o update", async () => {
    taskRow = null;
    const res = await cycleEventTaskStatus(idForm(OTHER_HOME_TASK));
    expect(update).not.toHaveBeenCalled();
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.message).toBe("Tarefa não encontrada.");
  });
});

describe("removeEventTask", () => {
  it("remove a tarefa e devolve a lista atualizada", async () => {
    const res = await removeEventTask(idForm(TASK));
    expect(del).toHaveBeenCalledTimes(1);
    expect(res.ok).toBe(true);
  });

  it("sem permissão de gerenciar eventos, recusa e não executa o delete", async () => {
    permissions = { bypass: false, can_manage_events: false };
    const res = await removeEventTask(idForm(TASK));
    expect(del).not.toHaveBeenCalled();
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.message).toContain("permissão");
  });
});
