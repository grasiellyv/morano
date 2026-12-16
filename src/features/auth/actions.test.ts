import { beforeEach, describe, expect, it, vi } from "vitest";

const updateProfile = vi.fn();
let updateError: { message: string } | null = null;

let profileRow: Record<string, unknown> | null = {
  full_name: "Ana",
  theme: "claro",
  large_text: false,
  high_contrast: false,
  current_home_id: "h1",
  created_at: "2026-01-01T00:00:00Z",
};
let homeRow: { id: string; name: string } | null = { id: "h1", name: "Casa da Ana" };
let shoppingRows: Record<string, unknown>[] = [];
let taskRows: Record<string, unknown>[] = [];
let petRows: Record<string, unknown>[] = [];
let eventTaskRows: Record<string, unknown>[] = [];
let petCareItemRows: Record<string, unknown>[] = [];
const extraRows: Record<string, Record<string, unknown>[]> = {};



function fakeSupabase() {
  return {
    from(table: string) {
      const b: Record<string, unknown> = {};
      const self = () => b;
      b.select = self;
      b.eq = self;
      b.or = self;
      b.order = self;
      b.range = async () => {
        const data =
          table === "shopping_items"
            ? shoppingRows
            : table === "tasks"
              ? taskRows
              : table === "pets"
                ? petRows
                : table === "event_tasks"
                  ? eventTaskRows
                  : table === "pet_care_items"
                    ? petCareItemRows
                    : (extraRows[table] ?? []);
        return { data, error: null };
      };
      b.maybeSingle = async () => {
        if (table === "profiles") return { data: profileRow, error: null };
        if (table === "homes") return { data: homeRow, error: null };
        return { data: null, error: null };
      };
      b.update = (payload: unknown) => {
        updateProfile(payload);
        return { eq: async () => ({ error: updateError }) };
      };
      return b;
    },
  };
}

vi.mock("@/lib/auth/require-user", () => ({
  requireUser: async () => ({ id: "u1", email: "u1@x.com" }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => fakeSupabase() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { exportAccountData, updatePreferences } from "./actions";

beforeEach(() => {
  updateProfile.mockReset();
  updateError = null;
  profileRow = {
    full_name: "Ana",
    theme: "claro",
    large_text: false,
    high_contrast: false,
    current_home_id: "h1",
    created_at: "2026-01-01T00:00:00Z",
  };
  homeRow = { id: "h1", name: "Casa da Ana" };
  shoppingRows = [];
  taskRows = [];
  petRows = [];
  eventTaskRows = [];
  petCareItemRows = [];
});

function preferencesForm(theme: string, largeText: string, highContrast: string) {
  const fd = new FormData();
  fd.set("theme", theme);
  fd.set("large_text", largeText);
  fd.set("high_contrast", highContrast);
  return fd;
}

describe("updatePreferences", () => {
  it("rejeita theme fora de claro/escuro", async () => {
    const res = await updatePreferences({ status: "idle" }, preferencesForm("azul", "false", "false"));
    expect(res.status).toBe("error");
    expect(res.fieldErrors?.theme).toBeTruthy();
    expect(updateProfile).not.toHaveBeenCalled();
  });

  // PreferencesForm só renderiza state.message (é feito de toggles, sem erro
  // inline por campo) — sem um message aqui, uma validação que falhasse não
  // mostraria feedback nenhum ao usuário. Ver review da Task 2.
  it("manda message genérico junto com fieldErrors quando a validação falha", async () => {
    const res = await updatePreferences({ status: "idle" }, preferencesForm("azul", "false", "false"));
    expect(res.status).toBe("error");
    expect(res.message).toBeTruthy();
  });

  it("persiste os três campos quando válido", async () => {
    const res = await updatePreferences({ status: "idle" }, preferencesForm("escuro", "true", "true"));
    expect(updateProfile).toHaveBeenCalledWith({ theme: "escuro", large_text: true, high_contrast: true });
    expect(res.status).toBe("success");
  });

  it("volta ao claro e desliga os dois toggles quando enviados como false", async () => {
    const res = await updatePreferences({ status: "idle" }, preferencesForm("claro", "false", "false"));
    expect(updateProfile).toHaveBeenCalledWith({ theme: "claro", large_text: false, high_contrast: false });
    expect(res.status).toBe("success");
  });

  it("propaga erro de banco como mensagem de erro, sem derrubar a action", async () => {
    updateError = { message: "boom" };
    const res = await updatePreferences({ status: "idle" }, preferencesForm("claro", "false", "false"));
    expect(res.status).toBe("error");
  });
});

describe("exportAccountData", () => {
  it("inclui perfil e os dados da casa atual que o RLS já deixaria o usuário ler", async () => {
    shoppingRows = [{ id: "s1", name: "Leite" }];
    taskRows = [{ id: "t1", title: "Lavar louça" }];
    petRows = [{ id: "p1", name: "Rex" }];
    eventTaskRows = [{ id: "e1", event_id: "ev1", title: "Comprar bolo" }];
    petCareItemRows = [{ id: "c1", pet_id: "p1", kind: "remedio", name: "Vermífugo" }];

    const json = await exportAccountData();
    const data = JSON.parse(json);

    expect(data.profile.email).toBe("u1@x.com");
    expect(data.profile.full_name).toBe("Ana");
    expect(data.profile.theme).toBe("claro");
    expect(data.home).toEqual({ id: "h1", name: "Casa da Ana" });
    expect(data.shopping_items).toEqual(shoppingRows);
    expect(data.tasks).toEqual(taskRows);
    expect(data.pets).toEqual(petRows);
    expect(data.event_tasks).toEqual(eventTaskRows);
    expect(data.pet_care_items).toEqual(petCareItemRows);
  });

  it("inclui equipamentos, consertos e a lista de anexos", async () => {
    extraRows.appliances = [{ id: "a1", name: "Geladeira" }];
    extraRows.maintenance_items = [{ id: "m1", title: "Não gela" }];
    extraRows.attachments = [{ id: "f1", file_name: "nota.pdf" }];

    const data = JSON.parse(await exportAccountData());

    expect(data.appliances).toEqual(extraRows.appliances);
    expect(data.maintenance_items).toEqual(extraRows.maintenance_items);
    expect(data.attachments).toEqual(extraRows.attachments);
  });

  it("inclui receitas, estoque, lembretes e mensagens do Colabore", async () => {
    extraRows.recipes = [{ id: "r1", title: "Bolo" }];
    extraRows.pantry_items = [{ id: "d1", name: "Arroz" }];
    extraRows.reminders = [{ id: "l1", title: "Pagar" }];
    extraRows.feedback_submissions = [{ id: "f1", message: "oi" }];

    const data = JSON.parse(await exportAccountData());

    expect(data.recipes).toEqual(extraRows.recipes);
    expect(data.pantry_items).toEqual(extraRows.pantry_items);
    expect(data.reminders).toEqual(extraRows.reminders);
    expect(data.feedback_submissions).toEqual(extraRows.feedback_submissions);
  });

  it("sem casa configurada, exporta só o perfil (sem tentar ler dados de nenhuma casa)", async () => {
    profileRow = { ...profileRow!, current_home_id: null };
    const json = await exportAccountData();
    const data = JSON.parse(json);

    expect(data.home).toBeNull();
    expect(data.shopping_items).toEqual([]);
    expect(data.tasks).toEqual([]);
    expect(data.pets).toEqual([]);
    expect(data.event_tasks).toEqual([]);
    expect(data.pet_care_items).toEqual([]);
  });

  it("é JSON serializável e devolve uma string, não salva nada no banco", async () => {
    const json = await exportAccountData();
    expect(typeof json).toBe("string");
    expect(updateProfile).not.toHaveBeenCalled();
  });
});
