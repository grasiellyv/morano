// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({
    auth: { getClaims: async () => ({ data: null }) },
  }),
}));
vi.mock("@/lib/env", () => ({
  publicEnv: { supabaseUrl: "http://localhost", supabasePublishableKey: "test" },
}));

import { updateSession } from "./proxy";

describe("updateSession sem sessão", () => {
  it.each(["/receitas", "/receitas/abc", "/lembretes"])(
    "%s vai para o login guardando o endereço de volta",
    async (path) => {
      const response = await updateSession(new NextRequest(`http://localhost:3000${path}`));

      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe(
        `http://localhost:3000/entrar?next=${encodeURIComponent(path)}`,
      );
    },
  );
});
