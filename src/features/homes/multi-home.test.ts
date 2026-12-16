import { beforeEach, describe, expect, it, vi } from "vitest";

/** Supabase falso: registra cada chamada da cadeia e devolve o resultado configurado por tabela. */
type Call = { table: string; method: string; args: unknown[] };
let calls: Call[] = [];
let results: Record<string, { data: unknown; error: unknown }[]> = {};

function from(table: string) {
  const result = results[table]?.shift() ?? { data: null, error: null };
  const builder: Record<string, unknown> = {
    then: (resolve: (v: unknown) => unknown) => Promise.resolve(result).then(resolve),
  };
  for (const method of ["select", "eq", "in", "order", "limit", "update", "insert", "maybeSingle"]) {
    builder[method] = (...args: unknown[]) => {
      calls.push({ table, method, args });
      return builder;
    };
  }
  return builder;
}
const supabase = { from } as never;

vi.mock("server-only", () => ({}));
const rpc = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from, rpc }) }));
vi.mock("@/lib/auth/require-user", () => ({ requireUser: async () => ({ id: "u1" }) }));
const revalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("next/server", () => ({ after: (cb: () => unknown) => cb() }));
vi.mock("@/lib/telemetry", () => ({ trackEvent: vi.fn() }));
vi.mock("@/features/members/permissions", () => ({
  getMemberPermissions: async () => ({ bypass: true, task_room_ids: [] }),
}));

import { getUserHomes } from "./queries";
import { createHome, switchCurrentHome } from "./actions";
import { getHomeInvites } from "@/features/members/queries";
import { getOccurrenceDetail, getTaskWithRoutine } from "@/features/tasks/queries";
import { createTask, updateTask } from "@/features/tasks/actions";
import { PLAN_LIMIT_ERRORS } from "@/constants/plans";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const TASK = "33333333-3333-4333-8333-333333333333";

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};
const filteredBy = (table: string, homeId: string) =>
  calls.some((c) => c.table === table && c.method === "eq" && c.args[0] === "home_id" && c.args[1] === homeId);

beforeEach(() => {
  calls = [];
  results = {};
  revalidatePath.mockClear();
  rpc.mockReset();
});

describe("getUserHomes", () => {
  it("traz a casa de que sou dona e a que me convidaram, com o papel de cada uma e a atual marcada", async () => {
    results = {
      profiles: [{ data: { current_home_id: B }, error: null }],
      home_members: [
        {
          data: [
            { role: "owner", home: { id: A, name: "Casa da praia" } },
            { role: "member", home: { id: B, name: "Apartamento" } },
          ],
          error: null,
        },
      ],
    };
    expect(await getUserHomes("u1")).toEqual([
      { id: B, name: "Apartamento", role: "member", isCurrent: true },
      { id: A, name: "Casa da praia", role: "owner", isCurrent: false },
    ]);
  });
});

describe("switchCurrentHome", () => {
  it("troca quando sou membro da casa", async () => {
    results = {
      home_members: [{ data: { home_id: B }, error: null }],
      profiles: [{ data: [{ id: "u1" }], error: null }],
    };
    const state = await switchCurrentHome({ status: "idle" }, form({ homeId: B }));
    expect(state.status).toBe("success");
    expect(calls).toContainEqual({ table: "profiles", method: "update", args: [{ current_home_id: B }] });
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("não troca quando não sou mais membro", async () => {
    results = { home_members: [{ data: null, error: null }] };
    const state = await switchCurrentHome({ status: "idle" }, form({ homeId: B }));
    expect(state.status).toBe("error");
    expect(calls.some((c) => c.method === "update")).toBe(false);
  });

  it("recusa id que não é uuid, sem tocar no banco", async () => {
    const state = await switchCurrentHome({ status: "idle" }, form({ homeId: "qualquer" }));
    expect(state.status).toBe("error");
    expect(calls).toEqual([]);
  });

  it("avisa quando o banco não grava", async () => {
    results = {
      home_members: [{ data: { home_id: B }, error: null }],
      profiles: [{ data: [], error: null }],
    };
    expect((await switchCurrentHome({ status: "idle" }, form({ homeId: B }))).status).toBe("error");
  });
});

describe("com duas casas, nada vaza de uma para a outra", () => {
  it("convites são só os da casa atual", async () => {
    results = { home_invites: [{ data: [], error: null }] };
    await getHomeInvites(supabase, A);
    expect(filteredBy("home_invites", A)).toBe(true);
  });

  it("abrir tarefa para editar exige que ela seja da casa atual", async () => {
    await getTaskWithRoutine(supabase, TASK, A);
    expect(filteredBy("tasks", A)).toBe(true);
  });

  it("abrir ocorrência exige que ela seja da casa atual", async () => {
    await getOccurrenceDetail(supabase, TASK, A);
    expect(filteredBy("task_occurrences", A)).toBe(true);
  });

  it("salvar tarefa de outra casa (aba antiga) não grava e devolve erro", async () => {
    results = {
      profiles: [{ data: { current_home_id: B }, error: null }],
      tasks: [{ data: [], error: null }],
    };
    const state = await updateTask(
      { status: "idle" },
      form({ id: TASK, title: "Regar", priority: "media", is_essential: "false" }),
    );
    expect(filteredBy("tasks", B)).toBe(true);
    expect(state.status).toBe("error");
  });
});

describe("createHome", () => {
  it("cria a casa com o nome informado", async () => {
    rpc.mockResolvedValue({ data: A, error: null });
    const state = await createHome({ status: "idle" }, form({ name: "  Casa dos pais  " }));
    expect(state.status).toBe("success");
    expect(rpc).toHaveBeenCalledWith("onboarding_create_home", expect.objectContaining({ p_name: "Casa dos pais" }));
  });

  it("no limite do plano, explica em vez de mostrar erro genérico", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "plan_limit_homes" } });
    const state = await createHome({ status: "idle" }, form({ name: "Outra" }));
    expect(state).toEqual({ status: "error", message: expect.stringContaining("plano grátis") });
  });

  it("nome vazio não chega ao banco", async () => {
    const state = await createHome({ status: "idle" }, form({ name: "   " }));
    expect(state.status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("createTask no plano grátis", () => {
  it("ao bater o limite de tarefas, explica o limite em vez do erro genérico", async () => {
    results = {
      profiles: [{ data: { current_home_id: A }, error: null }],
      homes: [{ data: { timezone: "America/Sao_Paulo" }, error: null }],
      tasks: [{ data: null, error: { code: "P0001", message: "plan_limit_tasks" } }],
    };
    const state = await createTask(
      { status: "idle" },
      form({ title: "Regar", priority: "media", is_essential: "false", frequency_type: "daily", start_date: "2026-12-16" }),
    );
    expect(state).toEqual({ status: "error", message: PLAN_LIMIT_ERRORS.plan_limit_tasks });
  });
});
