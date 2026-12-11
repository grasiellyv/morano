import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { addShoppingItem, type AddItemResult } from "@/features/shopping/add-item";
import type { MaintenanceItemInput } from "@/features/manutencao/maintenance-items";

/**
 * Coloca os itens da ocorrência na lista de compras, vinculados a ela (sem missão —
 * `shopping_items.mission` não tem valor para manutenção, ver nota na migration
 * 20261127000003). Em sequência, pela RPC atômica: um item que falha não impede os
 * outros. Sem permissão de Compras nem tenta (a RPC recusaria) — todos voltam como
 * "proibido".
 */
export async function addMaintenanceItems(
  supabase: SupabaseClient<Database>,
  args: {
    homeId: string;
    maintenanceItemId: string;
    title: string;
    items: MaintenanceItemInput[];
    canManageShopping: boolean;
  },
): Promise<Array<{ name: string; result: AddItemResult }>> {
  const results: Array<{ name: string; result: AddItemResult }> = [];
  const notes = `Para: ${args.title}`.slice(0, 200);
  for (const item of args.items) {
    if (!args.canManageShopping) {
      results.push({ name: item.name, result: { result: "error", forbidden: true } });
      continue;
    }
    const result = await addShoppingItem(supabase, {
      homeId: args.homeId,
      name: item.name,
      categoryId: item.category_id,
      quantity: item.quantity,
      unit: item.unit,
      notes,
      maintenanceItemId: args.maintenanceItemId,
    });
    results.push({ name: item.name, result });
  }
  return results;
}

/** Mensagem final ao salvar a ocorrência: ela sempre foi salva; itens problemáticos são listados. */
export function summarizeMaintenanceItemResults(
  verb: "criado" | "atualizado",
  results: Array<{ name: string; result: AddItemResult }>,
): string {
  const failed: string[] = [];
  const summed: string[] = [];
  const already: string[] = [];
  for (const { name, result } of results) {
    if (result.result === "error") {
      failed.push(`${name} (${result.forbidden ? "sem permissão para Compras" : "erro ao adicionar"})`);
    } else if (result.result === "conflict") {
      failed.push(`${name} (já está na lista em outra unidade: ${result.quantity} ${result.unit})`);
    } else if (result.result === "merged") {
      summed.push(name);
    } else if (result.result === "unchanged") {
      already.push(name);
    }
  }
  const parts = [`Item ${verb}.`];
  if (failed.length > 0) parts.push(`Não entraram na lista de compras: ${failed.join("; ")}.`);
  if (summed.length > 0) parts.push(`${summed.join(", ")} já estava na lista: quantidade somada.`);
  if (already.length > 0) parts.push(`${already.join(", ")} já estava na lista deste item.`);
  return parts.join(" ");
}
