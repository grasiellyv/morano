import { createClient } from "@/lib/supabase/server";
import { getLocalDateString } from "@/lib/dates";
import { LlmFailedError, LlmNotConfiguredError, callParser } from "@/features/assistant/llm";
import { loadContext } from "@/features/assistant/load-context";
import { parseModelOutput } from "@/features/assistant/parse";
import { planActions } from "@/features/assistant/plan";
import { executeActions } from "@/features/assistant/execute";
import { buildMessage } from "@/features/assistant/messages";
import {
  assistantRequestSchema,
  type AssistantErrorCode,
  type AssistantResponse,
} from "@/features/assistant/schemas";

export const maxDuration = 30;

/** Chamadas ao LLM por usuário por janela. */
const RATE_LIMIT = 6;
const RATE_WINDOW_SECONDS = 60;

function fail(status: number, error: AssistantErrorCode, message: string) {
  const body: AssistantResponse = { ok: false, error, message };
  return Response.json(body, { status });
}

/**
 * Assistente de comando rápido. Dois modos:
 *  - `{ text }`: 1 chamada ao LLM (parser) → executa o que tem confiança ≥ 0.8 e é citado na frase, e devolve o resto
 *    como `pending`.
 *  - `{ confirm: [...] }`: executa ações já resolvidas que o usuário confirmou. Sem LLM, sem custo.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) return fail(401, "unauthenticated", "Entre na sua conta para usar o assistente.");

  const body = assistantRequestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail(400, "invalid", "Escreva um pouco mais para eu entender.");

  // Confirmação: ações já resolvidas; as server actions revalidam permissão e casa de cada uma.
  if ("confirm" in body.data) {
    const done = await executeActions(body.data.confirm);
    const res: AssistantResponse = {
      ok: true,
      message: buildMessage({ done, pendingCount: 0, unrecognized: null }),
      done,
      pending: [],
      unrecognized: null,
    };
    return Response.json(res);
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    return fail(503, "not_configured", "O assistente ainda não está ativado neste ambiente.");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();
  const homeId = profile?.current_home_id;
  if (!homeId) return fail(409, "no_home", "Casa não encontrada.");

  // Limite ANTES de qualquer chamada paga.
  const { data: allowed, error: limitError } = await supabase.rpc("assistant_rate_limit_hit", {
    p_limit: RATE_LIMIT,
    p_window_seconds: RATE_WINDOW_SECONDS,
  });
  // Sem resposta do limitador não há como saber se pode gastar: não chama o modelo.
  if (limitError) {
    return fail(503, "llm_failed", "Não consegui entender agora. Tente de novo em instantes.");
  }
  if (allowed === false) {
    return fail(429, "rate_limited", "Muitos comandos seguidos. Aguarde um minuto e tente de novo.");
  }

  const { data: home } = await supabase.from("homes").select("timezone").eq("id", homeId).maybeSingle();
  const today = getLocalDateString(home?.timezone ?? "America/Sao_Paulo");
  const { text: contextText, aliases, counts } = await loadContext(supabase, homeId, today);

  let raw: string;
  try {
    const now = new Intl.DateTimeFormat("pt-BR", {
      timeZone: home?.timezone ?? "America/Sao_Paulo",
      weekday: "long",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date());
    raw = await callParser(body.data.text, [`Agora: ${today} (${now})`, contextText].filter(Boolean).join("\n"));
  } catch (e) {
    if (e instanceof LlmNotConfiguredError) {
      return fail(503, "not_configured", "O assistente ainda não está ativado neste ambiente.");
    }
    if (e instanceof LlmFailedError) {
      return fail(502, "llm_failed", "Não consegui entender agora. Tente de novo em instantes.");
    }
    throw e;
  }

  const output = parseModelOutput(raw);
  if (!output) return fail(502, "llm_failed", "Não consegui entender agora. Tente reescrever o comando.");

  const plan = planActions(output, aliases, body.data.text);
  const done = await executeActions(plan.auto, counts);

  const unrecognized = [output.unrecognized, ...plan.unresolved].filter(Boolean).join("; ") || null;
  const res: AssistantResponse = {
    ok: true,
    message: buildMessage({ done, pendingCount: plan.confirm.length, unrecognized }),
    done,
    pending: plan.confirm,
    unrecognized,
  };
  return Response.json(res);
}
