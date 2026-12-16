import { describe, expect, it, vi } from "vitest";
import { dispatchMyDueReminders, runDueReminders } from "./cron";

// Vencimento, idempotência e tarefa já concluída vivem na função SQL: supabase/tests/21_reminders.test.sql
const client = (result: unknown) => {
  const rpc = vi.fn(async () => result);
  return { rpc, supabase: { rpc } as never };
};

describe("runDueReminders", () => {
  it("dispara pelo banco e devolve quantos avisou", async () => {
    const { rpc, supabase } = client({ data: 4, error: null });
    expect(await runDueReminders(supabase)).toEqual({ notified: 4 });
    expect(rpc).toHaveBeenCalledWith("dispatch_due_reminders");
  });

  it("erro do banco sobe, para o cron responder 500", async () => {
    const { supabase } = client({ data: null, error: { message: "boom" } });
    await expect(runDueReminders(supabase)).rejects.toThrow();
  });
});

describe("dispatchMyDueReminders", () => {
  it("chama a variante do usuário logado", async () => {
    const { rpc, supabase } = client({ data: 1, error: null });
    await dispatchMyDueReminders(supabase);
    expect(rpc).toHaveBeenCalledWith("dispatch_my_due_reminders");
  });

  it("nunca derruba a página, nem com erro nem com exceção", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(dispatchMyDueReminders(client({ data: null, error: { message: "x" } }).supabase)).resolves.toBeUndefined();
    const throwing = { rpc: vi.fn(() => { throw new Error("rede"); }) } as never;
    await expect(dispatchMyDueReminders(throwing)).resolves.toBeUndefined();
  });
});
