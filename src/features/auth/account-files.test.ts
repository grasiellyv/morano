import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

type Row = { home_id: string; attempts: number; last_attempt_at: string | null };
let queue: Row[];
let files: Record<string, string[]>;
let failRemoveFor: Set<string>;
let membersResult: { data: { home_id: string }[] | null; error: unknown };
let queueError: unknown;

const bucket = {
  list: async (prefix: string) => ({
    data: (files[prefix] ?? []).map((name) => ({ name, id: name })),
    error: null,
  }),
  remove: async (paths: string[]) => {
    const home = paths[0]!.split("/")[0]!;
    if (failRemoveFor.has(home)) return { error: { message: "storage fora do ar" } };
    delete files[home];
    return { error: null };
  },
};

function queueSelect() {
  let rows = [...queue];
  const q = {
    in: (_: string, ids: string[]) => ((rows = rows.filter((r) => ids.includes(r.home_id))), q),
    order: () => q,
    limit: () => q,
    then: (resolve: (v: unknown) => void) => resolve(queueError ? { data: null, error: queueError } : { data: rows, error: null }),
  };
  return q;
}

const admin = {
  storage: { from: () => bucket },
  from: (table: string) => {
    if (table === "home_members") return { select: () => ({ eq: async () => membersResult }) };
    if (table !== "home_files_cleanup") throw new Error(`tabela inesperada: ${table}`);
    return {
      select: queueSelect,
      delete: () => ({
        eq: async (_: string, id: string) => {
          queue = queue.filter((r) => r.home_id !== id);
          return { error: null };
        },
      }),
      update: (patch: Partial<Row>) => ({
        eq: async (_: string, id: string) => {
          queue = queue.map((r) => (r.home_id === id ? { ...r, ...patch } : r));
          return { error: null };
        },
      }),
    };
  },
};
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => admin }));

import { collectHomeIds, removeFilesOfDeletedHomes, retryPendingHomeFilesCleanup } from "./account-files";

const row = (home_id: string): Row => ({ home_id, attempts: 0, last_attempt_at: null });

beforeEach(() => {
  queue = [];
  files = {};
  failRemoveFor = new Set();
  membersResult = { data: [], error: null };
  queueError = null;
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("collectHomeIds", () => {
  it("devolve as casas da pessoa", async () => {
    membersResult = { data: [{ home_id: "h1" }, { home_id: "h2" }], error: null };
    await expect(collectHomeIds("u1")).resolves.toEqual(["h1", "h2"]);
  });

  it("se não dá para listar, falha em vez de fingir que não há casas", async () => {
    membersResult = { data: null, error: new Error("sem conexão") };
    await expect(collectHomeIds("u1")).rejects.toThrow("sem conexão");
  });
});

describe("removeFilesOfDeletedHomes", () => {
  it("apaga os arquivos da casa apagada e tira a pendência da fila", async () => {
    queue = [row("h1")];
    files = { h1: ["nota.pdf"] };
    await removeFilesOfDeletedHomes(["h1"]);
    expect(files.h1).toBeUndefined();
    expect(queue).toEqual([]);
  });

  it("casa que não está na fila (continua existindo) não perde arquivo", async () => {
    files = { h2: ["nota.pdf"] };
    await removeFilesOfDeletedHomes(["h2"]);
    expect(files.h2).toEqual(["nota.pdf"]);
  });

  it("se o Storage falha, a pendência fica registrada com a tentativa contada", async () => {
    queue = [row("h1")];
    files = { h1: ["nota.pdf"] };
    failRemoveFor.add("h1");
    await removeFilesOfDeletedHomes(["h1"]);
    expect(queue).toEqual([{ home_id: "h1", attempts: 1, last_attempt_at: expect.any(String) }]);
  });

  it("não lança se a fila não pode ser lida: a conta já foi apagada", async () => {
    queueError = new Error("sem conexão");
    await expect(removeFilesOfDeletedHomes(["h1"])).resolves.toBeUndefined();
  });
});

describe("retryPendingHomeFilesCleanup", () => {
  it("limpa o que ficou pendente; uma casa que falha não impede as outras", async () => {
    queue = [row("h1"), row("h2")];
    files = { h1: ["a.pdf"], h2: ["b.pdf"] };
    failRemoveFor.add("h1");
    await expect(retryPendingHomeFilesCleanup()).resolves.toEqual({ cleaned: 1, failed: 1 });
    expect(files.h2).toBeUndefined();
    expect(queue.map((r) => r.home_id)).toEqual(["h1"]);
  });

  it("casa apagada sem nenhum arquivo sai da fila", async () => {
    queue = [row("h1")];
    await expect(retryPendingHomeFilesCleanup()).resolves.toEqual({ cleaned: 1, failed: 0 });
    expect(queue).toEqual([]);
  });

  it("se a fila não pode ser lida, devolve null sem lançar", async () => {
    queueError = new Error("sem conexão");
    await expect(retryPendingHomeFilesCleanup()).resolves.toBeNull();
  });
});
