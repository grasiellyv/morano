import "server-only";
import { SYSTEM_PROMPT } from "./prompt";

const API_URL = "https://api.anthropic.com/v1/messages";
const DEFAULT_MODEL = "claude-haiku-4-5";
/** O JSON de até 5 ações cabe folgado; limite baixo corta qualquer divagação. */
const MAX_TOKENS = 400;
const TIMEOUT_MS = 12_000;

export class LlmNotConfiguredError extends Error {}
export class LlmFailedError extends Error {}

/**
 * Uma única chamada ao Messages API (fetch direto, sem SDK: nenhuma dependência nova).
 * temperature 0, max_tokens baixo, sem histórico: o modelo é só um parser.
 */
export async function callParser(userText: string, contextText: string): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new LlmNotConfiguredError("ANTHROPIC_API_KEY ausente");

  const content = contextText ? `${contextText}\n\nFrase: ${userText}` : `Frase: ${userText}`;

  let res: Response;
  try {
    res = await fetch(API_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
        max_tokens: MAX_TOKENS,
        temperature: 0,
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new LlmFailedError("falha de rede ou tempo esgotado");
  }

  if (!res.ok) throw new LlmFailedError(`HTTP ${res.status}`);

  const data = (await res.json()) as { content?: { type: string; text?: string }[] };
  const text = data.content?.find((b) => b.type === "text")?.text;
  if (!text) throw new LlmFailedError("resposta vazia");
  return text;
}
