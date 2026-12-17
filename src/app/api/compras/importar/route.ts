import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMemberPermissions } from "@/features/members/permissions";
import { getCategories } from "@/features/shopping/queries-categories";
import { readList, type ImportSource } from "@/features/shopping/import/llm";
import { parseLocal, parseModel, type ImportItem } from "@/features/shopping/import/parse";

export const maxDuration = 60;

/** Teto do app inteiro por mês: R$ 2,00 a um câmbio conservador de R$ 6 por dólar. */
const MONTHLY_BUDGET_MICROS = 333_333;
/** Reservado antes de cada chamada: acima do pior caso (imagem + 4000 tokens de resposta). */
const RESERVE_MICROS = 30_000;
const USER_MONTHLY_LIMIT = 10;

const bodySchema = z.union([
  z.object({ text: z.string().trim().min(1).max(6000) }),
  z.object({
    image: z.object({
      data: z.string().min(1).max(3_000_000).regex(/^[A-Za-z0-9+/]+=*$/),
      mediaType: z.enum(["image/jpeg", "image/png", "image/webp"]),
    }),
  }),
]);

export type ImportReadResponse =
  | { ok: true; source: "ia" | "simples"; items: ImportItem[]; notice?: string }
  | { ok: false; message: string };

function reply(body: ImportReadResponse, status = 200) {
  return Response.json(body, { status });
}

type Unavailable = "user_limit" | "budget" | "offline";

const TEXT_NOTICE: Record<Unavailable, string> = {
  user_limit: "Você já usou as 10 leituras inteligentes deste mês. Organizei do jeito simples, confere antes de adicionar.",
  budget: "A leitura inteligente atingiu o limite deste mês. Organizei do jeito simples, confere antes de adicionar.",
  offline: "A leitura inteligente está indisponível agora. Organizei do jeito simples, confere antes de adicionar.",
};
const PHOTO_MESSAGE: Record<Unavailable, string> = {
  user_limit: "Você já usou as 10 leituras inteligentes deste mês. Dá para colar a lista como texto.",
  budget: "A leitura de fotos atingiu o limite deste mês. Dá para colar a lista como texto.",
  offline: "Não consegui ler a foto agora. Tente de novo ou cole a lista como texto.",
};

/** Só lê e devolve os itens para conferência. Quem grava é a action `importItems`. */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (!userId) return reply({ ok: false, message: "Entre na sua conta para importar." }, 401);

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ ok: false, message: "Não recebi uma lista válida." }, 400);
  const source: ImportSource = parsed.data;

  const { data: profile } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();
  const homeId = profile?.current_home_id;
  if (!homeId) return reply({ ok: false, message: "Casa não encontrada." }, 409);

  const perms = await getMemberPermissions(supabase, userId, homeId);
  if (!perms.bypass && !perms.can_manage_shopping) {
    return reply({ ok: false, message: "Sem permissão para gerenciar compras." }, 403);
  }

  const categories = await getCategories(supabase, homeId);
  const fallback = (why: Unavailable) =>
    "text" in source
      ? reply({ ok: true, source: "simples", items: parseLocal(source.text, categories), notice: TEXT_NOTICE[why] })
      : reply({ ok: false, message: PHOTO_MESSAGE[why] });

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return fallback("offline");

  // Sem reserva confirmada, nenhuma chamada paga.
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("shopping_import_begin", {
    p_user: userId,
    p_reserve: RESERVE_MICROS,
    p_budget: MONTHLY_BUDGET_MICROS,
    p_user_limit: USER_MONTHLY_LIMIT,
  });
  const gate = data as { ok: true; id: number } | { ok: false; reason: "user_limit" | "budget" } | null;
  if (error || !gate) return fallback("offline");
  if (!gate.ok) return fallback(gate.reason);

  const result = await readList(apiKey, source, categories.map((c) => c.name));
  if (result.kind === "unknown") return fallback("offline");
  await admin.rpc("shopping_import_settle", {
    p_id: gate.id,
    p_cost: result.kind === "answered" ? result.costMicros : 0,
  });
  if (result.kind === "rejected") return fallback("offline");

  const items = parseModel(result.text, categories);
  if (!items) return fallback("offline");
  return reply({ ok: true, source: "ia", items });
}
