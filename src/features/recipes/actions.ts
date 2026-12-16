"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/require-user";
import { addShoppingItem } from "@/features/shopping/add-item";
import { recipeSchema, type RecipeInput } from "./schemas";

export type ActionResult = { ok: true; message?: string } | { ok: false; message: string };
export type SaveResult = { ok: true; id: string } | { ok: false; message: string };

const uuid = z.uuid();

async function save(id: string | null, input: RecipeInput): Promise<SaveResult> {
  await requireUser();
  const parsed = recipeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "Confira os dados da receita." };
  }
  if (id !== null && !uuid.safeParse(id).success) return { ok: false, message: "Receita inválida." };

  const supabase = await createClient();
  // p_id é null na criação; os tipos gerados não modelam null em argumentos.
  const { data, error } = await supabase.rpc("save_recipe", {
    p_id: id as string,
    p_personal: parsed.data.personal,
    p_title: parsed.data.title,
    p_ingredients: parsed.data.ingredients,
    p_steps: parsed.data.steps,
  });
  if (error || !data) return { ok: false, message: "Não foi possível salvar a receita. Tente novamente." };

  revalidatePath("/receitas");
  revalidatePath(`/receitas/${data}`);
  return { ok: true, id: data };
}

export async function createRecipe(input: RecipeInput): Promise<SaveResult> {
  return save(null, input);
}

export async function updateRecipe(id: string, input: RecipeInput): Promise<SaveResult> {
  return save(id, input);
}

export async function deleteRecipe(id: string): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, message: "Receita inválida." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("recipes").delete().eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, message: "Não foi possível excluir a receita." };
  revalidatePath("/receitas");
  return { ok: true };
}

export async function toggleFavoriteRecipe(id: string, favorite: boolean): Promise<ActionResult> {
  await requireUser();
  if (!uuid.safeParse(id).success) return { ok: false, message: "Receita inválida." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recipes")
    .update({ favorite: favorite === true })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) return { ok: false, message: "Não foi possível atualizar o favorito." };
  revalidatePath("/receitas");
  revalidatePath(`/receitas/${id}`);
  return { ok: true };
}

/** Cada ingrediente escolhido entra por add_shopping_item (soma se já estiver na lista). Sem vínculo. */
export async function addRecipeIngredientsToShoppingList(
  recipeId: string,
  selectedIngredientIds: string[],
): Promise<ActionResult> {
  const { id: userId } = await requireUser();
  const ids = z.array(uuid).min(1).max(100).safeParse(selectedIngredientIds);
  if (!ids.success || !uuid.safeParse(recipeId).success) {
    return { ok: false, message: "Escolha pelo menos um ingrediente." };
  }

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();
  const homeId = profile?.current_home_id;
  if (!homeId) return { ok: false, message: "Casa não encontrada. Tente novamente." };

  const { data: rows, error } = await supabase
    .from("recipe_ingredients")
    .select("id, name, quantity, unit")
    .eq("recipe_id", recipeId)
    .in("id", ids.data);
  if (error || !rows?.length) return { ok: false, message: "Ingredientes não encontrados." };

  let added = 0;
  const conflicts: string[] = [];
  for (const row of rows) {
    const res = await addShoppingItem(supabase, {
      homeId,
      name: row.name,
      quantity: row.quantity ?? 1,
      unit: row.unit ?? "un",
    });
    if (res.result === "error") {
      return {
        ok: false,
        message: res.forbidden
          ? "Sem permissão para gerenciar compras."
          : "Erro ao adicionar à lista. Tente novamente.",
      };
    }
    if (res.result === "conflict") conflicts.push(row.name);
    else added++;
  }

  revalidatePath("/compras");
  revalidatePath("/inicio");
  if (conflicts.length) {
    const prefix = added ? `${added} na lista. ` : "";
    return { ok: false, message: `${prefix}Já estão na lista com outra unidade: ${conflicts.join(", ")}.` };
  }
  return { ok: true, message: `${added} ${added === 1 ? "ingrediente" : "ingredientes"} na lista de compras.` };
}
