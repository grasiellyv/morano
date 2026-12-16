import { describe, expect, it } from "vitest";
import { applianceSchema, attachmentSchema, storageFileName } from "./schemas";

const base = { name: "Geladeira", category: "geladeira", room_id: "", brand: "", model: "", serial_number: "", purchase_date: "", warranty_until: "", notes: "" };

describe("applianceSchema", () => {
  it("campos opcionais em branco viram null", () => {
    expect(applianceSchema.parse(base)).toEqual({ name: "Geladeira", category: "geladeira", room_id: null, brand: null, model: null, serial_number: null, purchase_date: null, warranty_until: null, notes: null });
  });
  it.each([{ name: "   " }, { category: "foguete" }, { room_id: "xpto" }, { warranty_until: "amanhã" }])("recusa %j", (over) => {
    expect(applianceSchema.safeParse({ ...base, ...over }).success).toBe(false);
  });
});

describe("attachmentSchema", () => {
  const file = { applianceId: "11111111-1111-4111-8111-111111111111", fileName: "nota.pdf", mimeType: "application/pdf", size: 1000 };
  it("aceita PDF pequeno", () => expect(attachmentSchema.safeParse(file).success).toBe(true));
  it("recusa tipo não permitido", () => expect(attachmentSchema.safeParse({ ...file, mimeType: "text/html" }).success).toBe(false));
  it("recusa acima de 10 MB", () => expect(attachmentSchema.safeParse({ ...file, size: 10 * 1024 * 1024 + 1 }).success).toBe(false));
});

describe("storageFileName", () => {
  it.each([
    ["Nota fiscal - março.pdf", "Nota-fiscal-marco.pdf"],
    ["../../etc/passwd", "etc-passwd"],
    ["💥", "arquivo"],
  ])("%s → %s", (input, expected) => expect(storageFileName(input)).toBe(expected));
});
