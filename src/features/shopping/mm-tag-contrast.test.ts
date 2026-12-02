import { describe, expect, it } from "vitest";

// Mesma fórmula de src/app/tokens.contrast.test.ts (relative luminance WCAG),
// mas para um `rgba()` literal em vez de um token hex nomeado — a etiqueta
// `.mm-tag` (src/styles/design-system.css) usa branco translúcido sobre um
// fundo escuro fixo (#111017), fora do sistema de tokens claros.
function luminance(r: number, g: number, b: number): number {
  const channels = [r, g, b].map((c) => c / 255);
  const [cr, cg, cb] = channels.map((c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4),
  ) as [number, number, number];
  return 0.2126 * cr + 0.7152 * cg + 0.0722 * cb;
}

/** Composita branco a `alpha` sobre `bg` (sRGB, por canal): alpha*255 + (1-alpha)*bgChannel. */
function blendWhiteOverBg(alpha: number, bg: [number, number, number]): [number, number, number] {
  return bg.map((channel) => alpha * 255 + (1 - alpha) * channel) as [number, number, number];
}

function contrast(fg: [number, number, number], bg: [number, number, number]): number {
  const a = luminance(...fg);
  const b = luminance(...bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe("contraste da etiqueta .mm-tag (modo mercado)", () => {
  const bg: [number, number, number] = [0x11, 0x10, 0x17]; // #111017

  it("branco a .52 de opacidade sobre #111017 tem contraste >= 4.5 (WCAG AA)", () => {
    const fg = blendWhiteOverBg(0.52, bg);
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("não usa um valor arbitrário: o cálculo real fica abaixo de 4.5 em .4 (piso anterior, insuficiente)", () => {
    const fg = blendWhiteOverBg(0.4, bg);
    expect(contrast(fg, bg)).toBeLessThan(4.5);
  });
});
