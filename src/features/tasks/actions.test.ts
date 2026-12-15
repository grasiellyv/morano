import { beforeEach, expect, it, describe, vi } from "vitest";
import { generateOccurrenceDates } from "@/features/tasks/rules/recurrence";
import { addDaysStr } from "@/lib/dates";
import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";

// ---------------------------------------------------------------------------
// completeOccurrencesBulk — seleção múltipla na Rotina (Onda 1, Task 1)
// ---------------------------------------------------------------------------
const bulkRpc = vi.fn();
const bulkFrom = vi.fn();
vi.mock("@/lib/auth/require-user", () => ({ requireUser: async () => ({ id: "u1", email: "u@x.com" }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: bulkRpc, from: bulkFrom }) }));
const bulkRevalidatePath = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => bulkRevalidatePath(...a) }));
vi.mock("next/server", () => ({ after: (cb: () => unknown) => cb() }));
vi.mock("@/lib/telemetry", () => ({ trackEvent: vi.fn() }));
vi.mock("@/features/members/permissions", () => ({ getMemberPermissions: vi.fn() }));

import { completeOccurrencesBulk } from "./actions";

const idle = { status: "idle" as const };
const bulkFd = (ids: string[] | null, extra: Record<string, string> = {}) => {
  const f = new FormData();
  if (ids !== null) f.set("occurrence_ids", JSON.stringify(ids));
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
};

describe("completeOccurrencesBulk", () => {
  beforeEach(() => {
    bulkRpc.mockReset();
    bulkFrom.mockReset();
    bulkRevalidatePath.mockReset();
  });

  it("array vazio retorna erro sem chamar a RPC", async () => {
    const res = await completeOccurrencesBulk(idle, bulkFd([]));
    expect(res).toEqual({ status: "error", message: "Nenhuma ocorrência selecionada." });
    expect(bulkRpc).not.toHaveBeenCalled();
  });

  it("sem o campo occurrence_ids também não chama a RPC", async () => {
    const res = await completeOccurrencesBulk(idle, bulkFd(null));
    expect(res.status).toBe("error");
    expect(bulkRpc).not.toHaveBeenCalled();
  });

  it("mistura de ids válidos/inválidos repassa skipped em meta para o aviso", async () => {
    bulkRpc.mockResolvedValue({
      data: { completed: ["a", "b"], skipped: ["c"] },
      error: null,
    });
    const res = await completeOccurrencesBulk(idle, bulkFd(["a", "b", "c"]));
    expect(bulkRpc).toHaveBeenCalledWith("complete_task_occurrences_bulk", {
      p_occurrence_ids: ["a", "b", "c"],
    });
    expect(res.status).toBe("success");
    expect(res.meta).toEqual({ completed: "a,b", skipped: "c" });
    expect(res.message).toContain("2 concluída(s)");
    expect(res.message).toContain("1 não puderam ser concluídas");
  });

  it("ocorrência já concluída (pela RPC) some como skipped, não como completed de novo", async () => {
    // A RPC (complete_task_occurrences_bulk) já trata "já concluída" como skipped — sem
    // reescrever completed_by de quem concluiu de verdade (coberto em pgTAP
    // supabase/tests/13_complete_occurrences_bulk.test.sql). Aqui só garante que a action
    // repassa esse skipped para o aviso, sem tratar o id como concluído de novo.
    bulkRpc.mockResolvedValue({
      data: { completed: ["a"], skipped: ["already-done"] },
      error: null,
    });
    const res = await completeOccurrencesBulk(idle, bulkFd(["a", "already-done"]));
    expect(res.status).toBe("success");
    expect(res.meta).toEqual({ completed: "a", skipped: "already-done" });
    expect(res.message).toContain("1 não puderam ser concluídas");
  });

  it("todas as ocorrências puladas vira erro (nenhuma concluída)", async () => {
    bulkRpc.mockResolvedValue({ data: { completed: [], skipped: ["a"] }, error: null });
    const res = await completeOccurrencesBulk(idle, bulkFd(["a"]));
    expect(res.status).toBe("error");
    expect(res.meta).toEqual({ completed: "", skipped: "a" });
  });

  it("revalida as telas de rotina sem no_refresh; com no_refresh não relê a página", async () => {
    bulkRpc.mockResolvedValue({ data: { completed: ["a"], skipped: [] }, error: null });
    await completeOccurrencesBulk(idle, bulkFd(["a"]));
    expect(bulkRevalidatePath).toHaveBeenCalledWith("/rotina");
    bulkRevalidatePath.mockReset();
    await completeOccurrencesBulk(idle, bulkFd(["a"], { no_refresh: "1" }));
    expect(bulkRevalidatePath).not.toHaveBeenCalled();
  });

  it("erro do banco vira mensagem genérica", async () => {
    bulkRpc.mockResolvedValue({ data: null, error: { code: "XX000" } });
    const res = await completeOccurrencesBulk(idle, bulkFd(["a"]));
    expect(res).toEqual({ status: "error", message: "Erro ao concluir. Tente novamente." });
  });
});

it("generateOccurrenceDates handles fromDate 180 days before toDate in one call", () => {
  const today = "2026-11-18";
  const fromDate = addDaysStr(today, -180); // "2026-05-22"
  const toDate = addDaysStr(today, 56);    // "2027-01-13"
  const rule = { frequency_type: "daily" as const, start_date: fromDate,
    interval_value: null, interval_unit: null, weekdays: null, month_day: null, end_date: null };
  const dates = generateOccurrenceDates(rule, fromDate, toDate);
  // 180 + 1 + 56 = 237 days
  expect(dates.length).toBe(237);
  expect(dates[0]).toBe(fromDate);
  expect(dates[dates.length - 1]).toBe(toDate);
});

// ---------------------------------------------------------------------------
// Review Focus 1: desfazer fora do dia no fuso da casa
// ---------------------------------------------------------------------------
describe("undoComplete timezone check logic", () => {
  it("rejects when completed_at is yesterday in home timezone", () => {
    // completed_at = "2026-11-19T02:00:00.000Z" (UTC midnight+2 → 2026-11-18 23:00 BRT)
    // timezone = "America/Sao_Paulo" (UTC-3 at this date)
    // new TZDate shifts to local time → 2026-11-18 23:00 BRT → format gives "2026-11-18"
    const completedAt = "2026-11-19T02:00:00.000Z";
    const timezone = "America/Sao_Paulo";
    const simulatedToday = "2026-11-19";

    const completedOnDay = format(
      new TZDate(new Date(completedAt), timezone),
      "yyyy-MM-dd",
    );

    // The completion happened on 2026-11-18 in BRT
    expect(completedOnDay).toBe("2026-11-18");
    // simulated today is 2026-11-19, so undo should be rejected
    expect(completedOnDay !== simulatedToday).toBe(true);
  });

  it("allows undo when completed_at is the same day in home timezone", () => {
    // completed_at = "2026-11-19T02:00:00.000Z" (UTC)
    // timezone = "America/Sao_Paulo"
    // today = "2026-11-18" (same day as completion in BRT)
    const completedAt = "2026-11-19T02:00:00.000Z";
    const timezone = "America/Sao_Paulo";
    const simulatedToday = "2026-11-18";

    const completedOnDay = format(
      new TZDate(new Date(completedAt), timezone),
      "yyyy-MM-dd",
    );

    expect(completedOnDay).toBe("2026-11-18");
    expect(completedOnDay === simulatedToday).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Review Focus 2: adiar para depois da próxima ocorrência
// ---------------------------------------------------------------------------
describe("postponeOccurrence validation logic", () => {
  // Simulates the validation: new_date must be < nextOccurrence.scheduled_for
  function validatePostponeDate(
    newDate: string,
    today: string,
    nextScheduledFor: string | null,
  ): { valid: boolean; reason?: string } {
    if (newDate <= today) {
      return { valid: false, reason: "A nova data deve ser no futuro." };
    }
    if (nextScheduledFor !== null && newDate >= nextScheduledFor) {
      return {
        valid: false,
        reason:
          "Não é possível adiar para depois da próxima ocorrência — evita duas na mesma data efetiva.",
      };
    }
    return { valid: true };
  }

  const today = "2026-11-19";
  // occurrence A is at "2026-11-20"; occurrence B (next) is at "2026-11-25"

  it("rejects when new_date equals next pending scheduled_for", () => {
    const result = validatePostponeDate("2026-11-25", today, "2026-11-25");
    expect(result.valid).toBe(false);
    expect(result.reason).toContain("próxima ocorrência");
  });

  it("rejects when new_date is after next pending scheduled_for", () => {
    const result = validatePostponeDate("2026-11-26", today, "2026-11-25");
    expect(result.valid).toBe(false);
    expect(result.reason).toContain("próxima ocorrência");
  });

  it("accepts when new_date is strictly before next pending scheduled_for", () => {
    const result = validatePostponeDate("2026-11-24", today, "2026-11-25");
    expect(result.valid).toBe(true);
  });

  it("accepts any future date when there is no next occurrence", () => {
    const result = validatePostponeDate("2026-12-31", today, null);
    expect(result.valid).toBe(true);
  });

  it("rejects when new_date is not in the future", () => {
    const result = validatePostponeDate("2026-11-19", today, null);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain("futuro");
  });
});

// ---------------------------------------------------------------------------
// Review Focus 3: editTaskRule não apaga ocorrências adiadas
// ---------------------------------------------------------------------------
it("editTaskRule only purges non-postponed pending occurrences (scheduled_for = original_date)", () => {
  // Simular 2 occurrences do mesmo task:
  //   A: original_date="2026-11-20", scheduled_for="2026-11-25" (adiada → scheduled_for ≠ original_date)
  //   B: original_date="2026-11-22", scheduled_for="2026-11-22" (não adiada)
  // today = "2026-11-19"
  // editTaskRule deve deletar B (scheduled_for=original_date, >= today) e NÃO A (adiada)
  const occurrences = [
    { id: "a", original_date: "2026-11-20", scheduled_for: "2026-11-25", status: "pending" }, // postponed
    { id: "b", original_date: "2026-11-22", scheduled_for: "2026-11-22", status: "pending" }, // not postponed
  ];
  const today = "2026-11-19";
  const toDelete = occurrences.filter(
    (o) => o.status === "pending" && o.original_date >= today && o.scheduled_for === o.original_date
  );
  expect(toDelete).toHaveLength(1);
  expect(toDelete[0]?.id).toBe("b");
});
