"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/require-user";
import { getMemberPermissions } from "@/features/members/permissions";
import { addShoppingItem } from "@/features/shopping/add-item";
import { getCategories } from "@/features/shopping/queries-categories";
import { trackEvent } from "@/lib/telemetry";
import { MAX_ITEMS, UNITS } from "@/features/shopping/import/parse";

const itemsSchema = z
  .array(
    z.object({
      name: z.string().trim().min(1).max(120),
      quantity: z.number().positive().max(9999).multipleOf(0.01),
      unit: z.enum(UNITS),
      categoryId: z.string().uuid().nullable(),
    }),
  )
  .min(1)
  .max(MAX_ITEMS);

export type ImportItemsResult =
  | { ok: true; added: number; merged: number; conflicts: string[]; failed: string[] }
  | { ok: false; message: string };

/** Grava os itens já conferidos pela pessoa, um a um, pela mesma função atômica do "adicionar". */
export async function importItems(input: unknown): Promise<ImportItemsResult> {
  const { id: userId } = await requireUser();
  const parsed = itemsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Confira nome e quantidade dos itens marcados." };

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();
  const homeId = profile?.current_home_id;
  if (!homeId) return { ok: false, message: "Casa não encontrada. Tente novamente." };

  const perms = await getMemberPermissions(supabase, userId, homeId);
  if (!perms.bypass && !perms.can_manage_shopping) {
    return { ok: false, message: "Sem permissão para gerenciar compras." };
  }

  const own = new Set((await getCategories(supabase, homeId)).map((c) => c.id));
  const result = { ok: true as const, added: 0, merged: 0, conflicts: [] as string[], failed: [] as string[] };
  // Em sequência: nomes repetidos dentro da própria lista precisam se somar.
  for (const item of parsed.data) {
    const res = await addShoppingItem(supabase, {
      homeId,
      name: item.name,
      categoryId: item.categoryId && own.has(item.categoryId) ? item.categoryId : null,
      quantity: item.quantity,
      unit: item.unit,
      mission: "abastecimento",
    });
    if (res.result === "inserted") result.added++;
    else if (res.result === "merged" || res.result === "unchanged") result.merged++;
    else if (res.result === "conflict") result.conflicts.push(item.name);
    else result.failed.push(item.name);
  }

  if (result.added + result.merged > 0) {
    revalidatePath("/compras");
    revalidatePath("/inicio");
  }
  if (result.added > 0) await trackEvent(userId, homeId, "shopping_item_added");
  return result;
}
