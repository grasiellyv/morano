import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const run = vi.fn();
vi.mock("@/features/reminders/cron", () => ({ runDueReminders: (...a: unknown[]) => run(...a) }));
const createAdminClient = vi.fn(() => ({ admin: true }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => createAdminClient() }));

import { GET } from "./route";

const req = (headers: Record<string, string> = {}) => new Request("https://morano.app/api/cron/reminders", { headers });

beforeEach(() => {
  run.mockReset().mockResolvedValue({ notified: 3 });
  createAdminClient.mockClear();
  vi.stubEnv("CRON_SECRET", "segredo-do-cron");
});

describe("GET /api/cron/reminders", () => {
  it("sem CRON_SECRET configurado a rota fica desligada (503), nunca aberta", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const res = await GET(req({ authorization: "Bearer " }));
    expect(res.status).toBe(503);
    expect(run).not.toHaveBeenCalled();
  });

  it.each([
    [{}],
    [{ authorization: "Bearer errado" }],
    [{ authorization: "segredo-do-cron" }],
    [{ authorization: "Basic segredo-do-cron" }],
    [{ authorization: "Bearer segredo-do-cron-a-mais" }],
  ])("sem o segredo certo é 401 e não toca no banco (%j)", async (headers) => {
    const res = await GET(req(headers));
    expect(res.status).toBe(401);
    expect(run).not.toHaveBeenCalled();
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it("com o segredo certo dispara os lembretes e devolve o resumo", async () => {
    const res = await GET(req({ authorization: "Bearer segredo-do-cron" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ notified: 3 });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("falha inesperada vira 500 sem vazar detalhes", async () => {
    run.mockRejectedValue(new Error("senha do banco: abc123"));
    const res = await GET(req({ authorization: "Bearer segredo-do-cron" }));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain("abc123");
  });
});
