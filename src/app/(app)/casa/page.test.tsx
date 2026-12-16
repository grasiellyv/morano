import { describe, expect, it } from "vitest";
import { ORGANIZATION } from "./page";

describe("ORGANIZATION — grid de organização da casa", () => {
  it("inclui o card de Manutenção apontando para /manutencao", () => {
    const manutencao = ORGANIZATION.find((item) => item.href === "/manutencao");
    expect(manutencao).toBeDefined();
    expect(manutencao?.title).toBe("Manutenção");
  });

  it("lista os cards de organização na ordem", () => {
    const hrefs = ORGANIZATION.map((item) => item.href);
    expect(hrefs).toEqual([
      "/casa/membros",
      "/casa/animais",
      "/casa/produtos",
      "/casa/historico",
      "/receitas", "/casa/despensa", "/lembretes", "/manutencao", "/casa/equipamentos",
    ]);
  });
});
