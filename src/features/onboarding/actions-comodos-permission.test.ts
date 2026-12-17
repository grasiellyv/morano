import { describe, expect, it, vi } from "vitest";

const del = vi.fn();
let bypass = false;

vi.mock("@/lib/auth/require-user", () => ({ requireUser: async () => ({ id: "u1" }) }));
vi.mock("@/features/members/permissions", () => ({
  getMemberPermissions: async () => ({ bypass }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from(table: string) {
      if (table === "profiles") {
        const b = {
          select: () => b,
          eq: () => b,
          single: async () => ({ data: { current_home_id: "h1" } }),
        };
        return b;
      }
      return {
        delete: () => {
          del(table);
          return { eq: async () => ({ error: { message: "parar aqui" } }) };
        },
      };
    },
  }),
}));

import { saveComodos } from "./actions";

const form = () => {
  const fd = new FormData();
  fd.set("rooms", JSON.stringify([{ name: "Cozinha", room_type: "cozinha" }]));
  return fd;
};

describe("saveComodos", () => {
  it("morador comum não apaga os cômodos da casa de outra pessoa", async () => {
    bypass = false;
    const state = await saveComodos({ status: "idle" } as never, form());
    expect(state).toEqual({
      status: "error",
      message: "Só quem administra a casa pode refazer os cômodos.",
    });
    expect(del).not.toHaveBeenCalled();
  });

  it("dona ou admin seguem normalmente", async () => {
    bypass = true;
    await saveComodos({ status: "idle" } as never, form());
    expect(del).toHaveBeenCalledWith("rooms");
  });
});
