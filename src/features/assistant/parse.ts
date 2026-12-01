import { modelOutputSchema, type ModelOutput } from "./schemas";

/**
 * Lê a resposta crua do modelo. Tolera cerca de markdown ou texto solto em volta
 * (pega do primeiro "{" ao último "}") e valida com zod. Retorna null se inválida.
 */
export function parseModelOutput(raw: string): ModelOutput | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  let json: unknown;
  try {
    json = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
  const parsed = modelOutputSchema.safeParse(json);
  return parsed.success ? parsed.data : null;
}
