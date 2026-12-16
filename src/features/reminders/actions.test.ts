import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let result: unknown = { data: [{ id: "x" }], error: null };
const b: Record<string, unknown> = {};
for (const m of ["select", "eq", "insert", "update", "delete"]) b[m] = vi.fn(() => b);
b.then = (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok);
const single = (data: unknown) => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data }) }) }) });

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (t: string) =>
      t === "profiles" ? single({ current_home_id: "h1" }) : t === "homes" ? single({ timezone: "America/Sao_Paulo" }) : b,
  }),
}));
vi.mock("@/lib/auth/require-user", () => ({ requireUser: async () => ({ id: "u1" }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { createReminder, deleteReminder, updateReminder } from "./actions";

const id = "11111111-1111-4111-8111-111111111111";
const input = { title: "Pagar condomínio", kind: "livre" as const, taskId: null, dueLocal: "2026-12-20T09:30", leadMinutes: 60, repeat: "nenhuma" as const };

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-16T15:00:00Z"));
  result = { data: [{ id }], error: null };
});
afterEach(() => vi.useRealTimers());

describe("createReminder", () => {
  it("grava a hora no fuso da casa", async () => {
    expect((await createReminder(input)).ok).toBe(true);
    expect(b.insert).toHaveBeenCalledWith({
      home_id: "h1", title: "Pagar condomínio", kind: "livre", task_id: null,
      due_at: "2026-12-20T12:30:00.000Z", lead_minutes: 60, repeat_rule: "nenhuma",
    });
  });

  it("kind tarefa exige tarefa", async () => {
    expect(await createReminder({ ...input, kind: "tarefa" })).toEqual({ ok: false, message: "Escolha a tarefa do lembrete." });
    expect(b.insert).not.toHaveBeenCalled();
  });

  it("recusa data no passado", async () => {
    expect(await createReminder({ ...input, dueLocal: "2026-12-10T09:30" })).toEqual({ ok: false, message: "Escolha uma data e hora no futuro." });
  });

  it("recusa data que não existe", async () => {
    expect((await createReminder({ ...input, dueLocal: "amanhã" })).ok).toBe(false);
  });
});

describe("updateReminder", () => {
  it("reabre o lembrete para avisar de novo", async () => {
    expect((await updateReminder(id, input)).ok).toBe(true);
    expect(b.update).toHaveBeenCalledWith(expect.objectContaining({ notified_at: null, due_at: "2026-12-20T12:30:00.000Z" }));
    expect(b.eq).toHaveBeenCalledWith("home_id", "h1");
  });

  it("falha se não achou o lembrete", async () => {
    result = { data: [], error: null };
    expect((await updateReminder(id, input)).ok).toBe(false);
  });
});

describe("deleteReminder", () => {
  it("apaga", async () => {
    expect((await deleteReminder(id)).ok).toBe(true);
    expect(b.delete).toHaveBeenCalled();
  });
});
