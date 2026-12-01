import { z } from "zod";

export const ACTION_TYPES = [
  "COMPLETE_SHOPPING_ITEM",
  "COMPLETE_OCCURRENCE",
  "COMPLETE_MAINTENANCE",
  "CREATE_SHOPPING_ITEM",
  "CREATE_MAINTENANCE",
] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

/** Confiança mínima para executar sem perguntar. */
export const AUTO_CONFIDENCE = 0.8;
export const MAX_ACTIONS = 5;
export const MIN_TEXT = 3;
export const MAX_TEXT = 300;

/** Saída do LLM: `targetId` é um apelido curto do contexto (s1, t2, m3), nunca um UUID. */
export const modelActionSchema = z.object({
  type: z.enum(ACTION_TYPES),
  targetId: z.string().max(12).nullish(),
  label: z.string().trim().min(1).max(120),
  confidence: z.number().min(0).max(1),
});

export const modelOutputSchema = z.object({
  actions: z.array(modelActionSchema).max(20).default([]),
  unrecognized: z.string().max(300).nullish(),
});
export type ModelOutput = z.infer<typeof modelOutputSchema>;

/** Ação já resolvida contra o contexto: `targetId` é UUID real (ou null nas criações). */
export const resolvedActionSchema = z.object({
  type: z.enum(ACTION_TYPES),
  targetId: z.uuid().nullable(),
  label: z.string().trim().min(1).max(120),
});
export type ResolvedAction = z.infer<typeof resolvedActionSchema>;

export const assistantRequestSchema = z.union([
  z.object({ text: z.string().trim().min(MIN_TEXT).max(MAX_TEXT) }),
  z.object({ confirm: z.array(resolvedActionSchema).min(1).max(MAX_ACTIONS) }),
]);

export type ActionOutcome = { action: ResolvedAction; ok: boolean; error?: string };

export type AssistantErrorCode =
  | "unauthenticated"
  | "no_home"
  | "rate_limited"
  | "not_configured"
  | "invalid"
  | "llm_failed";

export type AssistantResponse =
  | {
      ok: true;
      /** Mensagem determinística montada no servidor. */
      message: string;
      done: ActionOutcome[];
      /** Ações com pouca confiança: o cliente pede confirmação, sem novo custo de LLM. */
      pending: ResolvedAction[];
      unrecognized: string | null;
    }
  | { ok: false; error: AssistantErrorCode; message: string };
