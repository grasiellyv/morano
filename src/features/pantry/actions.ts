"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/require-user";
import { addShoppingItem, conflictMessage, mergedMessage } from "@/features/shopping/add-item";
import { pantryItemSchema, quantitySchema, type PantryItemInput } from "./schemas";

export type ActionResult = { ok: true; message?: string } | { ok: false; message: string };

const uuid = z.uuid();
const NO_HOME: ActionResult = { ok: false, message: "Casa não encontrada. Tente novamente." };

async function context() {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();
  return { supabase, homeId: profile?.current_home_id ?? null };
}

export async function addPantryItem(input: PantryItemInput): Promise<ActionResult> {
  const { supabase, homeId } = await context();
  if (!homeId) return NO_HOME;
  const parsed = pantryItemSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Confira os dados." };

  const { error } = await supabase.from("pantry_items").insert({
    home_id: homeId,
    name: parsed.data.name,
    quantity: parsed.data.quantity,
    unit: parsed.data.unit,
    low_threshold: parsed.data.lowThreshold,
  });
  if (error) return { ok: false, message: "Não foi possível adicionar o item. Tente novamente." };
  revalidatePath("/casa/despensa");
  return { ok: true };
}

export async function updatePantryItemQuantity(itemId: string, quantity: number): Promise<ActionResult> {
  const { supabase, homeId } = await context();
  if (!homeId) return NO_HOME;
  const parsed = quantitySchema.safeParse(quantity);
  if (!parsed.success || !uuid.safeParse(itemId).success) return { ok: false, message: "Quantidade inválida." };

  const { data, error } = await supabase
    .from("pantry_items")
    .update({ quantity: parsed.data })
    .eq("id", itemId)
    .eq("home_id", homeId)
    .select("id");
  if (error || !data?.length) return { ok: false, message: "Não foi possível atualizar a quantidade." };
  revalidatePath("/casa/despensa");
  return { ok: true };
}

export async function deletePantryItem(itemId: string): Promise<ActionResult> {
  const { supabase, homeId } = await context();
  if (!homeId) return NO_HOME;
  if (!uuid.safeParse(itemId).success) return { ok: false, message: "Item inválido." };

  const { data, error } = await supabase
    .from("pantry_items")
    .delete()
    .eq("id", itemId)
    .eq("home_id", homeId)
    .select("id");
  if (error || !data?.length) return { ok: false, message: "Não foi possível remover o item." };
  revalidatePath("/casa/despensa");
  return { ok: true };
}

/** "Comprar agora": intenção de compra. Não altera a quantidade em estoque. */
export async function restockPantryItem(itemId: string): Promise<ActionResult> {
  const { supabase, homeId } = await context();
  if (!homeId) return NO_HOME;
  if (!uuid.safeParse(itemId).success) return { ok: false, message: "Item inválido." };

  const { data: item } = await supabase
    .from("pantry_items")
    .select("name, unit")
    .eq("id", itemId)
    .eq("home_id", homeId)
    .maybeSingle();
  if (!item) return { ok: false, message: "Item não encontrado." };

  const added = await addShoppingItem(supabase, { homeId, name: item.name, quantity: 1, unit: item.unit });
  if (added.result === "error") {
    return {
      ok: false,
      message: added.forbidden ? "Sem permissão para gerenciar compras." : "Erro ao adicionar à lista. Tente novamente.",
    };
  }
  if (added.result === "conflict") return { ok: false, message: conflictMessage(added) };

  revalidatePath("/compras");
  revalidatePath("/inicio");
  if (added.result === "merged") return { ok: true, message: mergedMessage(added) };
  return { ok: true, message: `${item.name} adicionado à lista de compras.` };
}
