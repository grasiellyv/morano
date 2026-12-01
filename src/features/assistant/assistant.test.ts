import { describe, expect, it } from "vitest";
import { formatContext } from "./context";
import { parseModelOutput } from "./parse";
import { planActions } from "./plan";
import { buildMessage } from "./messages";

const BEET = "11111111-1111-4111-8111-111111111111";
const FILTER = "22222222-2222-4222-8222-222222222222";

const { text, aliases } = formatContext({
  shopping: [{ id: BEET, label: "Beterraba" }],
  occurrences: [],
  maintenance: [{ id: FILTER, label: "Filtro do ar-condicionado" }],
});

describe("formatContext", () => {
  it("gera linhas compactas com apelidos curtos e omite seções vazias", () => {
    expect(text).toBe(
      "Compras pendentes:\ns1: Beterraba\nManutenção aberta:\nm1: Filtro do ar-condicionado",
    );
    expect(aliases.get("s1")).toEqual({ id: BEET, label: "Beterraba", kind: "shopping" });
  });
});

describe("parseModelOutput", () => {
  it("aceita JSON dentro de cerca de markdown", () => {
    const raw = '```json\n{"actions":[{"type":"COMPLETE_SHOPPING_ITEM","targetId":"s1","label":"beterraba","confidence":0.95}],"unrecognized":null}\n```';
    expect(parseModelOutput(raw)?.actions).toHaveLength(1);
  });
  it("rejeita lixo e tipos desconhecidos", () => {
    expect(parseModelOutput("não sei")).toBeNull();
    expect(parseModelOutput('{"actions":[{"type":"DELETE_ALL","label":"x","confidence":1}]}')).toBeNull();
  });
});

describe("planActions", () => {
  const out = (actions: unknown[]) => parseModelOutput(JSON.stringify({ actions }))!;

  it("resolve apelidos para UUIDs e usa o nome do banco", () => {
    const plan = planActions(
      out([
        { type: "COMPLETE_SHOPPING_ITEM", targetId: "s1", label: "beterraba", confidence: 0.95 },
        { type: "COMPLETE_MAINTENANCE", targetId: "m1", label: "filtro", confidence: 0.8 },
      ]),
      aliases,
    );
    expect(plan.auto).toEqual([
      { type: "COMPLETE_SHOPPING_ITEM", targetId: BEET, label: "Beterraba" },
      { type: "COMPLETE_MAINTENANCE", targetId: FILTER, label: "Filtro do ar-condicionado" },
    ]);
  });

  it("manda confiança < 0.8 para confirmação", () => {
    const plan = planActions(
      out([{ type: "COMPLETE_SHOPPING_ITEM", targetId: "s1", label: "beterraba", confidence: 0.79 }]),
      aliases,
    );
    expect(plan.auto).toHaveLength(0);
    expect(plan.confirm).toHaveLength(1);
  });

  it("não executa apelido inventado nem de outro tipo", () => {
    const plan = planActions(
      out([
        { type: "COMPLETE_SHOPPING_ITEM", targetId: "s9", label: "leite", confidence: 0.99 },
        { type: "COMPLETE_OCCURRENCE", targetId: "s1", label: "beterraba", confidence: 0.99 },
      ]),
      aliases,
    );
    expect(plan.auto).toHaveLength(0);
    expect(plan.unresolved).toEqual(["leite", "beterraba"]);
  });

  it("criações ignoram targetId e deduplicam", () => {
    const plan = planActions(
      out([
        { type: "CREATE_SHOPPING_ITEM", targetId: "s1", label: "Leite", confidence: 0.9 },
        { type: "CREATE_SHOPPING_ITEM", targetId: null, label: "leite", confidence: 0.9 },
      ]),
      aliases,
    );
    expect(plan.auto).toEqual([{ type: "CREATE_SHOPPING_ITEM", targetId: null, label: "Leite" }]);
  });
});

describe("buildMessage", () => {
  it("monta a confirmação por template", () => {
    const msg = buildMessage({
      done: [
        { ok: true, action: { type: "COMPLETE_SHOPPING_ITEM", targetId: BEET, label: "Beterraba" } },
        { ok: true, action: { type: "COMPLETE_MAINTENANCE", targetId: FILTER, label: "Filtro do ar-condicionado" } },
      ],
      pendingCount: 0,
      unrecognized: null,
    });
    expect(msg).toBe(
      "Atualizado: Beterraba marcado como comprado e Filtro do ar-condicionado resolvido.",
    );
  });
  it("avisa falhas, pendências e trechos não entendidos", () => {
    const msg = buildMessage({
      done: [{ ok: false, error: "Sem permissão", action: { type: "CREATE_MAINTENANCE", targetId: null, label: "Torneira" } }],
      pendingCount: 2,
      unrecognized: "blá",
    });
    expect(msg).toContain("Não consegui: Torneira (Sem permissão).");
    expect(msg).toContain("confirmação em 2 itens");
    expect(msg).toContain("“blá”");
  });
});
