import { describe, expect, it } from "vitest";
import { ORGANIZATION } from "./page";

describe("ORGANIZATION — grid de organização da casa", () => {
  it("inclui o card de Manutenção apontando para /manutencao", () => {
    const manutencao = ORGANIZATION.find((item) => item.href === "/manutencao");
    expect(manutencao).toBeDefined();
    expect(manutencao?.title).toBe("Manutenção");
  });

  it("mantém os 4 cards existentes", () => {
    const hrefs = ORGANIZATION.map((item) => item.href);
    expect(hrefs).toEqual([
      "/casa/membros",
      "/casa/animais",
      "/casa/produtos",
      "/casa/historico",
      "/manutencao",
    ]);
  });
});
