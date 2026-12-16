import { z } from "zod";

export const ACTION_TYPES = [
  "COMPLETE_SHOPPING_ITEM",
  "COMPLETE_OCCURRENCE",
  "COMPLETE_MAINTENANCE",
  "CREATE_SHOPPING_ITEM",
  "CREATE_MAINTENANCE",
  "CREATE_REMINDER",
  /** Pergunta informativa sobre o estado da casa: só leitura, sem efeito colateral. */
  "ASK_ABOUT_HOME",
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
  /** Só em CREATE_REMINDER: data e hora locais da casa, "yyyy-MM-ddTHH:mm". Validado em plan.ts. */
  when: z.string().max(40).nullish(),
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
  when: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/).optional(),
});
export type ResolvedAction = z.infer<typeof resolvedActionSchema>;

export const assistantRequestSchema = z.union([
  z.object({ text: z.string().trim().min(MIN_TEXT).max(MAX_TEXT) }),
  z.object({ confirm: z.array(resolvedActionSchema).min(1).max(MAX_ACTIONS) }),
]);

export type ActionOutcome = {
  action: ResolvedAction;
  ok: boolean;
  error?: string;
  /** Resposta calculada para ASK_ABOUT_HOME (ignorado por qualquer outra ação). */
  answer?: string;
};

/** Contagens de abertos que `loadContext` já carrega; reaproveitadas por ASK_ABOUT_HOME. */
export type HomeCounts = { shopping: number; occurrences: number; maintenance: number };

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
