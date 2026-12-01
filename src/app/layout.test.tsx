import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import RootLayout from "./layout";

// `next/font/google` e `next/font/local` só funcionam de fato sob o build do
// Next (webpack/turbopack reescreve a chamada); fora dele (aqui, sob Vitest/Vite)
// os módulos reais não exportam nada executável. Mockamos as duas entradas para
// devolver a própria string de `variable` como classe — o suficiente para provar
// que os quatro font loaders estão configurados e aplicados em <html>, sem
// depender da geração real de CSS/@font-face que só o build do Next produz.
vi.mock("next/font/google", () => ({
  DM_Mono: (opts: { variable: string }) => ({ variable: opts.variable, className: opts.variable }),
}));
vi.mock("next/font/local", () => ({
  default: (opts: { variable: string }) => ({ variable: opts.variable, className: opts.variable }),
}));

describe("RootLayout fonts", () => {
  it("exposes the four new local font variables on <html>", () => {
    // `RootLayout`'s root node é <html>, mas o Testing Library sempre renderiza
    // dentro de um <div> anexado a document.body. Em pelo menos um ambiente de
    // revisão isso disparou um console.error do validateDOMNesting do React
    // ("In HTML, <html> cannot be a child of <div>. This will cause a hydration
    // error."); não reproduzimos esse warning localmente em várias reexecuções
    // isoladas, mas como é inerente a renderizar um componente raiz <html> sob o
    // container padrão do RTL (não um defeito do código de fontes), tratamos
    // como esperado e dependente de ambiente. Silenciamos só essa combinação
    // exata de tags (filho "<html>", ancestral "div") — qualquer outro
    // console.error, incluindo outro par de tags do mesmo validateDOMNesting,
    // ainda falha o teste.
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const { container } = render(
        <RootLayout params={Promise.resolve({})}>
          <div>conteúdo</div>
        </RootLayout>,
      );

      const unexpectedErrors = errorSpy.mock.calls.filter((args) => {
        const [message, childTag, ancestorTag] = args;
        const isExpectedHtmlInDivWarning =
          typeof message === "string" &&
          message.includes("cannot be a child of") &&
          childTag === "<html>" &&
          ancestorTag === "div";
        return !isExpectedHtmlInDivWarning;
      });
      expect(unexpectedErrors).toEqual([]);

      const html = container.closest("html") ?? document.documentElement;
      const classAttr = html.className;
      expect(classAttr).toMatch(/--font-ui/);
      expect(classAttr).toMatch(/--font-display/);
      expect(classAttr).toMatch(/--font-serif/);
      expect(classAttr).toMatch(/--font-mono/);
    } finally {
      errorSpy.mockRestore();
    }
  });
});
