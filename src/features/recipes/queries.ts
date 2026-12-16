import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { Unit } from "./schemas";

export type RecipeSummary = { id: string; title: string; favorite: boolean; personal: boolean };

export type RecipeIngredient = { id: string; name: string; quantity: number | null; unit: Unit | null };

export type RecipeDetail = RecipeSummary & { steps: string[]; ingredients: RecipeIngredient[] };

/** Receitas da casa atual + as "só minhas", favoritas primeiro. */
export async function getRecipes(
  supabase: SupabaseClient<Database>,
  { homeId, userId }: { homeId: string; userId: string },
): Promise<RecipeSummary[]> {
  const { data, error } = await supabase
    .from("recipes")
    .select("id, title, favorite, home_id")
    .or(`home_id.eq.${homeId},and(home_id.is.null,author_id.eq.${userId})`)
    .order("favorite", { ascending: false })
    .order("title", { ascending: true })
    .limit(500);
  if (error) throw error;
  return (data ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    favorite: r.favorite,
    personal: r.home_id === null,
  }));
}

export async function getRecipeDetail(
  supabase: SupabaseClient<Database>,
  recipeId: string,
): Promise<RecipeDetail | null> {
  const { data, error } = await supabase
    .from("recipes")
    .select(
      "id, title, favorite, home_id, recipe_steps(position, text), recipe_ingredients(id, position, name, quantity, unit)",
    )
    .eq("id", recipeId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    title: data.title,
    favorite: data.favorite,
    personal: data.home_id === null,
    steps: [...data.recipe_steps].sort((a, b) => a.position - b.position).map((s) => s.text),
    ingredients: [...data.recipe_ingredients]
      .sort((a, b) => a.position - b.position)
      .map((i) => ({ id: i.id, name: i.name, quantity: i.quantity, unit: i.unit })),
  };
}
