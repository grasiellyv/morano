import { beforeEach, describe, expect, it, vi } from "vitest";

const insert = vi.fn();
let result: unknown;
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (t: string) =>
      t === "profiles"
        ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { current_home_id: "h1" } }) }) }) }
        : {
            insert: (row: unknown) => {
              insert(row);
              return { select: () => ({ single: async () => result }) };
            },
          },
  }),
}));
vi.mock("@/lib/auth/require-user", () => ({ requireUser: async () => ({ id: "u1" }) }));

import { submitFeedback } from "./actions";

const send = (message: string) => {
  const fd = new FormData();
  fd.set("message", message);
  return submitFeedback({ status: "idle" }, fd);
};

beforeEach(() => {
  insert.mockClear();
  result = { data: { ticket_number: 42 }, error: null };
});

describe("submitFeedback", () => {
  it.each(["", "   "])("rejeita mensagem vazia (%j) sem tocar no banco", async (m) => {
    expect((await send(m)).status).toBe("error");
    expect(insert).not.toHaveBeenCalled();
  });

  it("rejeita mensagem com mais de 2000 caracteres", async () => {
    expect((await send("a".repeat(2001))).status).toBe("error");
  });

  it("devolve o número do ticket", async () => {
    expect(await send("Quero modo offline")).toEqual({ status: "success", message: "Ticket #42 registrado. Obrigada por colaborar!" });
    expect(insert).toHaveBeenCalledWith({ home_id: "h1", message: "Quero modo offline" });
  });

  it("falha do banco vira mensagem", async () => {
    result = { data: null, error: { code: "x" } };
    expect(await send("oi")).toEqual({ status: "error", message: "Não foi possível enviar. Tente novamente." });
  });
});
