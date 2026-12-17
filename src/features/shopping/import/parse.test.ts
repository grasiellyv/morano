import { describe, expect, it } from "vitest";
import { parseLocal, parseModel } from "./parse";

const cats = [
  { id: "c-ali", default_slug: "alimentacao" },
  { id: "c-lim", default_slug: "limpeza" },
];
const one = (s: string) => parseLocal(s, cats)[0];

describe("parseLocal", () => {
  it.each([
    ["2kg arroz", "Arroz", 2, "kg"],
    ["leite 6", "Leite", 6, "un"],
    ["- [ ] detergente", "Detergente", 1, "un"],
    ["500 g queijo", "Queijo", 500, "g"],
    ["1,5 l suco", "Suco", 1.5, "l"],
    ["2 pacotes de macarrão", "Macarrão", 2, "pacote"],
    ["• café - 2 kg", "Café", 2, "kg"],
    ["3. ovos", "Ovos", 1, "un"],
  ])("%s", (line, name, quantity, unit) => {
    expect(one(line!)).toMatchObject({ name, quantity, unit, unsure: false });
  });

  it("põe na categoria da casa quando o produto é conhecido", () => {
    expect(one("detergente")!.categoryId).toBe("c-lim");
    expect(one("2kg arroz")!.categoryId).toBe("c-ali");
    expect(one("parafuso")!.categoryId).toBeNull();
  });

  it("ignora linhas vazias e separa por ponto e vírgula", () => {
    expect(parseLocal("arroz\n\n  \nfeijão; sal", cats).map((i) => i.name)).toEqual(["Arroz", "Feijão", "Sal"]);
  });

  it("corta em 100 itens", () => {
    const text = Array.from({ length: 150 }, (_, i) => `produto ${String.fromCharCode(97 + (i % 26))}x`).join("\n");
    expect(parseLocal(text, cats)).toHaveLength(100);
  });
});

describe("parseModel", () => {
  it("lê o JSON do modelo, inclusive cercado por ```", () => {
    const raw = '```json\n[{"n":"Arroz","q":2,"u":"kg","c":0},{"n":"Sabao","q":1,"u":"un","c":1,"d":true}]\n```';
    expect(parseModel(raw, cats)).toEqual([
      { name: "Arroz", quantity: 2, unit: "kg", categoryId: "c-ali", unsure: false },
      { name: "Sabao", quantity: 1, unit: "un", categoryId: "c-lim", unsure: true },
    ]);
  });

  it.each(["não sei", "[{", '{"n":"x"}'])("devolve null para %s", (raw) => {
    expect(parseModel(raw, cats)).toBeNull();
  });

  it("conserta unidade inventada, quantidade inválida e categoria fora da lista", () => {
    expect(parseModel('[{"n":"Ovo","q":0,"u":"duzia","c":99}]', cats)).toEqual([
      { name: "Ovo", quantity: 1, unit: "un", categoryId: null, unsure: false },
    ]);
  });

  it("descarta itens sem nome e corta em 100", () => {
    const raw = JSON.stringify([{ q: 1 }, ...Array.from({ length: 130 }, () => ({ n: "Sal" }))]);
    expect(parseModel(raw, cats)).toHaveLength(100);
  });
});
