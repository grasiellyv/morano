import { describe, expect, it } from "vitest";
import { addEventTaskSchema, nextEventTaskStatus } from "./event-tasks";

describe("nextEventTaskStatus", () => {
  it("avança num ciclo fechado: pendente → andamento → feito → pendente", () => {
    expect(nextEventTaskStatus("pendente")).toBe("andamento");
    expect(nextEventTaskStatus("andamento")).toBe("feito");
    expect(nextEventTaskStatus("feito")).toBe("pendente");
  });
});

describe("addEventTaskSchema", () => {
  const EV = "11111111-1111-4111-8111-111111111111";
  it("aceita título válido e apara espaços", () => {
    const r = addEventTaskSchema.safeParse({ event_id: EV, title: "  Comprar bolo  " });
    expect(r.success && r.data.title).toBe("Comprar bolo");
  });
  it("rejeita título vazio, muito longo e evento que não é UUID", () => {
    expect(addEventTaskSchema.safeParse({ event_id: EV, title: "   " }).success).toBe(false);
    expect(addEventTaskSchema.safeParse({ event_id: EV, title: "x".repeat(201) }).success).toBe(false);
    expect(addEventTaskSchema.safeParse({ event_id: "x", title: "ok" }).success).toBe(false);
  });
});
