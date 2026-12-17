import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const signOut = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc, auth: { signOut } }) }));
vi.mock("@/lib/auth/require-user", () => ({ requireUser: async () => ({ id: "u1" }) }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));

const collectHomeIds = vi.fn();
const removeFilesOfDeletedHomes = vi.fn();
vi.mock("./account-files", () => ({
  collectHomeIds: (id: string) => collectHomeIds(id),
  removeFilesOfDeletedHomes: (ids: unknown) => removeFilesOfDeletedHomes(ids),
}));

import { deleteAccount } from "./account-actions";

const form = (confirm: string) => {
  const fd = new FormData();
  fd.set("confirm", confirm);
  return fd;
};

beforeEach(() => {
  rpc.mockReset();
  collectHomeIds.mockReset().mockResolvedValue(["h1"]);
  removeFilesOfDeletedHomes.mockReset();
  signOut.mockReset().mockResolvedValue({ error: null });
});

describe("deleteAccount", () => {
  it.each(["", "sim", "EXCLUI"])("sem a palavra certa (%j) não chama o banco", async (value) => {
    const state = await deleteAccount({ status: "idle" }, form(value));
    expect(state.status).toBe("error");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("com a confirmação, apaga, encerra a sessão e vai para a página inicial", async () => {
    rpc.mockResolvedValue({ error: null });
    await expect(deleteAccount({ status: "idle" }, form(" excluir "))).rejects.toThrow("REDIRECT:/");
    expect(rpc).toHaveBeenCalledWith("delete_my_account");
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(removeFilesOfDeletedHomes).toHaveBeenCalledWith(["h1"]);
  });

  it("se não dá para listar as casas, não apaga a conta", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    collectHomeIds.mockRejectedValue(new Error("sem chave secreta"));
    const state = await deleteAccount({ status: "idle" }, form("EXCLUIR"));
    expect(state).toEqual({ status: "error", message: expect.stringContaining("Nada foi apagado") });
    expect(rpc).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("se o banco falha, avisa e não desloga", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    rpc.mockResolvedValue({ error: { message: "boom" } });
    const state = await deleteAccount({ status: "idle" }, form("EXCLUIR"));
    expect(state).toEqual({ status: "error", message: expect.stringContaining("Nada foi apagado") });
    expect(signOut).not.toHaveBeenCalled();
    expect(removeFilesOfDeletedHomes).not.toHaveBeenCalled();
  });
});
