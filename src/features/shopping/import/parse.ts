import { SHOPPING_CATALOG } from "@/features/shopping/catalog";
import type { ShoppingUnit } from "@/features/shopping/suggest";

export type ImportItem = {
  name: string;
  quantity: number;
  unit: ShoppingUnit;
  categoryId: string | null;
  /** Leitura duvidosa: chega desmarcada na conferência. */
  unsure: boolean;
};

export const MAX_ITEMS = 100;
export const UNITS = ["un", "kg", "g", "l", "ml", "pacote", "caixa"] as const satisfies readonly ShoppingUnit[];

type Category = { id: string; default_slug: string | null };

const UNIT_WORDS: Record<string, ShoppingUnit> = {
  un: "un", und: "un", unid: "un", unidade: "un", unidades: "un", x: "un",
  kg: "kg", kgs: "kg", kilo: "kg", kilos: "kg", quilo: "kg", quilos: "kg",
  g: "g", gr: "g", grs: "g", grama: "g", gramas: "g",
  l: "l", lt: "l", lts: "l", litro: "l", litros: "l",
  ml: "ml",
  pacote: "pacote", pacotes: "pacote", pct: "pacote", pcts: "pacote",
  caixa: "caixa", caixas: "caixa", cx: "caixa", cxs: "caixa",
};

const UNIT_RE = Object.keys(UNIT_WORDS).sort((a, b) => b.length - a.length).join("|");
const NUM = String.raw`(\d+(?:[.,]\d+)?)`;
const LEADING = new RegExp(String.raw`^${NUM}\s*(?:(${UNIT_RE})(?=\s|$))?\s*(?:de\s+)?(.+)$`, "i");
const TRAILING = new RegExp(String.raw`^(.+?)[\s:,–-]+${NUM}\s*(${UNIT_RE})?$`, "i");

const fold = (s: string) =>
  s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase("pt-BR") + s.slice(1);

function validQuantity(n: number): number {
  const rounded = Math.round(n * 100) / 100;
  return Number.isFinite(rounded) && rounded > 0 && rounded <= 9999 ? rounded : 1;
}

function guessCategory(name: string, categories: Category[]): string | null {
  const folded = fold(name);
  const hit =
    SHOPPING_CATALOG.find((p) => fold(p.name) === folded) ??
    SHOPPING_CATALOG.find((p) => folded.startsWith(`${fold(p.name)} `));
  if (!hit) return null;
  return categories.find((c) => c.default_slug === hit.category_slug)?.id ?? null;
}

/** Leitor sem IA: uma linha por item, quantidade e unidade antes ou depois do nome. */
export function parseLocal(text: string, categories: Category[]): ImportItem[] {
  const items: ImportItem[] = [];
  for (const raw of text.split(/[\n;]+/)) {
    if (items.length >= MAX_ITEMS) break;
    const line = raw
      .replace(/^\s*(?:(?:[-*•◦▪☐☑✓✔]|\[[ xX]?\]|\d+[.)](?=\s))\s*)+/, "")
      .trim();
    if (!/\p{L}/u.test(line)) continue;

    let name = line;
    let quantity = 1;
    let unit: ShoppingUnit = "un";
    const lead = LEADING.exec(line);
    const trail = lead ? null : TRAILING.exec(line);
    if (lead) {
      name = lead[3]!;
      quantity = validQuantity(Number(lead[1]!.replace(",", ".")));
      if (lead[2]) unit = UNIT_WORDS[lead[2].toLowerCase()]!;
    } else if (trail) {
      name = trail[1]!;
      quantity = validQuantity(Number(trail[2]!.replace(",", ".")));
      if (trail[3]) unit = UNIT_WORDS[trail[3].toLowerCase()]!;
    }
    name = capitalize(name.trim().slice(0, 120));
    items.push({ name, quantity, unit, categoryId: guessCategory(name, categories), unsure: false });
  }
  return items;
}

/** Valida a resposta do modelo: `[{"n","q","u","c","d"}]`, com `c` = índice da categoria. */
export function parseModel(raw: string, categories: { id: string }[]): ImportItem[] | null {
  let data: unknown;
  try {
    data = JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
  } catch {
    return null;
  }
  if (!Array.isArray(data)) return null;

  const items: ImportItem[] = [];
  for (const row of data as unknown[]) {
    if (items.length >= MAX_ITEMS) break;
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    if (typeof r.n !== "string" || !r.n.trim()) continue;
    items.push({
      name: capitalize(r.n.trim().slice(0, 120)),
      quantity: validQuantity(Number(r.q)),
      unit: UNITS.includes(r.u as ShoppingUnit) ? (r.u as ShoppingUnit) : "un",
      categoryId: typeof r.c === "number" ? (categories[r.c]?.id ?? null) : null,
      unsure: r.d === true,
    });
  }
  return items;
}
