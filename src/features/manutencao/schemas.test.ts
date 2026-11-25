import { describe, expect, it } from "vitest";
import {
  addMaintenanceNoteSchema,
  assignMaintenanceItemSchema,
  createMaintenanceSchema,
  updateStatusSchema,
} from "./schemas";

describe("createMaintenanceSchema", () => {
  it("rejects empty title", () => {
    expect(createMaintenanceSchema.safeParse({ title: "" }).success).toBe(false);
  });
  it("accepts title only", () => {
    expect(createMaintenanceSchema.safeParse({ title: "Vazamento" }).success).toBe(true);
  });
  it("rejects title with 201 chars", () => {
    expect(createMaintenanceSchema.safeParse({ title: "a".repeat(201) }).success).toBe(false);
  });
  it("accepts all optional fields", () => {
    expect(
      createMaintenanceSchema.safeParse({
        title: "Pintura",
        description: "Quarto principal",
        room_id: "00000000-0000-1000-8000-000000000001",
      }).success
    ).toBe(true);
  });
  it("aceita priority/type/assigned_to", () => {
    expect(createMaintenanceSchema.safeParse({
      title: "Vazamento", priority: "alta", type: "hidraulica",
      assigned_to: "00000000-0000-1000-8000-000000000001",
    }).success).toBe(true);
  });
  it("priority ausente vira media", () => {
    const parsed = createMaintenanceSchema.safeParse({ title: "Vazamento" });
    expect(parsed.success && parsed.data.priority).toBe("media");
  });
  it("não aceita mais notes", () => {
    // notes não faz parte do schema; se enviado, é ignorado pelo Zod (não gera erro,
    // mas também não aparece em parsed.data) — confirmar com .shape que a chave não existe.
    expect("notes" in createMaintenanceSchema.shape).toBe(false);
  });
});

describe("assignMaintenanceItemSchema", () => {
  it("aceita assigned_to null (desatribuir)", () => {
    expect(assignMaintenanceItemSchema.safeParse({
      id: "00000000-0000-1000-8000-000000000001", assigned_to: null,
    }).success).toBe(true);
  });
});

describe("addMaintenanceNoteSchema", () => {
  it("rejeita nota vazia", () => {
    expect(addMaintenanceNoteSchema.safeParse({
      id: "00000000-0000-1000-8000-000000000001", note: "  ",
    }).success).toBe(false);
  });
});

describe("updateStatusSchema", () => {
  it("rejects status pendente", () => {
    expect(
      updateStatusSchema.safeParse({
        id: "00000000-0000-1000-8000-000000000001",
        status: "pendente",
      }).success
    ).toBe(false);
  });
  it("accepts concluido", () => {
    expect(
      updateStatusSchema.safeParse({
        id: "00000000-0000-1000-8000-000000000001",
        status: "concluido",
      }).success
    ).toBe(true);
  });
});
