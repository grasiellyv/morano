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
    // `RootLayout`'s root node is <html>, mas o Testing Library sempre renderiza
    // dentro de um <div> anexado a document.body — React avisa (via console.error)
    // que "<html> cannot be a child of <div>" porque isso causaria um erro de
    // hidratação em produção, mesmo sendo inofensivo neste teste isolado. Silenciamos
    // só esse aviso específico; qualquer outro console.error inesperado ainda falha
    // o teste, então um warning novo/real não passa despercebido.
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const { container } = render(
      <RootLayout>
        <div>conteúdo</div>
      </RootLayout>,
    );

    const unexpectedErrors = errorSpy.mock.calls.filter(
      (args) => !String(args[0]).includes("cannot be a child of"),
    );
    expect(unexpectedErrors).toEqual([]);
    errorSpy.mockRestore();

    const html = container.closest("html") ?? document.documentElement;
    const classAttr = html.className;
    expect(classAttr).toMatch(/--font-ui/);
    expect(classAttr).toMatch(/--font-display/);
    expect(classAttr).toMatch(/--font-serif/);
    expect(classAttr).toMatch(/--font-mono/);
  });
});
