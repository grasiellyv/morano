"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/require-user";
import { type FormState, fieldErrorsFrom, textField } from "@/features/auth/form-state";
import {
  addPetSchema,
  deletePetSchema,
  addCareItemSchema,
  editCareItemSchema,
  removeCareItemSchema,
  restockCareItemSchema,
} from "@/features/pets/schemas";
import { trackEvent } from "@/lib/telemetry";
import { getMemberPermissions } from "@/features/members/permissions";
import { addShoppingItem, conflictMessage, mergedMessage } from "@/features/shopping/add-item";

async function getHomeId(supabase: Awaited<ReturnType<typeof createClient>>, userId: string) {
  const { data: profile } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();
  return profile?.current_home_id ?? null;
}

export async function addPet(_: FormState, fd: FormData): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const homeId = await getHomeId(supabase, userId);
  if (!homeId) return { status: "error", message: "Casa não encontrada. Tente novamente." };

  const parsed = addPetSchema.safeParse({
    name: textField(fd, "name"),
    species: textField(fd, "species"),
    notes: textField(fd, "notes") || undefined,
  });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };

  const { error } = await supabase.from("pets").insert({
    home_id: homeId,
    name: parsed.data.name,
    species: parsed.data.species,
    notes: parsed.data.notes ?? null,
  });
  if (error) return { status: "error", message: "Não foi possível adicionar o animal. Tente novamente." };

  await trackEvent(userId, homeId, "pet_added");
  revalidatePath("/casa/animais");
  revalidatePath("/casa");
  return { status: "success", message: "Animal adicionado." };
}

export async function deletePet(_: FormState, fd: FormData): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const homeId = await getHomeId(supabase, userId);
  if (!homeId) return { status: "error", message: "Casa não encontrada. Tente novamente." };

  const parsed = deletePetSchema.safeParse({ id: textField(fd, "id") });
  if (!parsed.success) return { status: "error", message: "Animal inválido." };

  const { error } = await supabase.from("pets").delete().eq("id", parsed.data.id).eq("home_id", homeId);
  if (error) return { status: "error", message: "Não foi possível remover o animal." };

  revalidatePath("/casa/animais");
  revalidatePath("/casa");
  return { status: "success", message: "Animal removido." };
}

export async function addCareItem(_: FormState, fd: FormData): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const homeId = await getHomeId(supabase, userId);
  if (!homeId) return { status: "error", message: "Casa não encontrada. Tente novamente." };

  const parsed = addCareItemSchema.safeParse({
    pet_id: textField(fd, "pet_id"),
    kind: textField(fd, "kind"),
    name: textField(fd, "name"),
    dose: textField(fd, "dose") || undefined,
    schedule: textField(fd, "schedule") || undefined,
  });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };

  // pet_id nunca é confiado do cliente sem checar que pertence à casa do usuário.
  const { data: pet } = await supabase
    .from("pets")
    .select("id")
    .eq("id", parsed.data.pet_id)
    .eq("home_id", homeId)
    .maybeSingle();
  if (!pet) return { status: "error", message: "Animal não encontrado." };

  const { error } = await supabase.from("pet_care_items").insert({
    home_id: homeId,
    pet_id: parsed.data.pet_id,
    kind: parsed.data.kind,
    name: parsed.data.name,
    dose: parsed.data.dose ?? null,
    schedule: parsed.data.schedule ?? null,
  });
  if (error) return { status: "error", message: "Não foi possível adicionar o cuidado. Tente novamente." };

  await trackEvent(userId, homeId, "pet_care_item_added");
  revalidatePath("/casa/animais");
  return { status: "success", message: "Cuidado adicionado." };
}

export async function editCareItem(_: FormState, fd: FormData): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const homeId = await getHomeId(supabase, userId);
  if (!homeId) return { status: "error", message: "Casa não encontrada. Tente novamente." };

  const parsed = editCareItemSchema.safeParse({
    id: textField(fd, "id"),
    kind: textField(fd, "kind"),
    name: textField(fd, "name"),
    dose: textField(fd, "dose") || undefined,
    schedule: textField(fd, "schedule") || undefined,
  });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };

  const { data: updated, error } = await supabase
    .from("pet_care_items")
    .update({
      kind: parsed.data.kind,
      name: parsed.data.name,
      dose: parsed.data.dose ?? null,
      schedule: parsed.data.schedule ?? null,
    })
    .eq("id", parsed.data.id)
    .eq("home_id", homeId)
    .select("id");
  if (error || !updated?.length) return { status: "error", message: "Cuidado não encontrado." };

  await trackEvent(userId, homeId, "pet_care_item_edited");
  revalidatePath("/casa/animais");
  return { status: "success", message: "Cuidado atualizado." };
}

export async function removeCareItem(_: FormState, fd: FormData): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const homeId = await getHomeId(supabase, userId);
  if (!homeId) return { status: "error", message: "Casa não encontrada. Tente novamente." };

  const parsed = removeCareItemSchema.safeParse({ id: textField(fd, "id") });
  if (!parsed.success) return { status: "error", message: "Cuidado inválido." };

  // Apaga em cascata (trigger da migration) só os itens de compras PENDENTES vinculados;
  // comprados ficam no histórico, sem vínculo.
  const { data: deleted, error } = await supabase
    .from("pet_care_items")
    .delete()
    .eq("id", parsed.data.id)
    .eq("home_id", homeId)
    .select("id");
  if (error || !deleted?.length) return { status: "error", message: "Cuidado não encontrado." };

  await trackEvent(userId, homeId, "pet_care_item_removed");
  revalidatePath("/casa/animais");
  revalidatePath("/compras");
  return { status: "success", message: "Cuidado removido." };
}

/** "Comprar agora": soma 1 unidade do cuidado na lista de compras, vinculada a ele. */
export async function restockCareItem(_: FormState, fd: FormData): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const homeId = await getHomeId(supabase, userId);
  if (!homeId) return { status: "error", message: "Casa não encontrada. Tente novamente." };

  const parsed = restockCareItemSchema.safeParse({ id: textField(fd, "id") });
  if (!parsed.success) return { status: "error", message: "Cuidado inválido." };

  const perms = await getMemberPermissions(supabase, userId, homeId);
  if (!perms.bypass && !perms.can_manage_shopping) {
    return { status: "error", message: "Sem permissão para gerenciar compras." };
  }

  const { data: careItem } = await supabase
    .from("pet_care_items")
    .select("id, name")
    .eq("id", parsed.data.id)
    .eq("home_id", homeId)
    .maybeSingle();
  if (!careItem) return { status: "error", message: "Cuidado não encontrado." };

  const added = await addShoppingItem(supabase, {
    homeId,
    name: careItem.name,
    quantity: 1,
    unit: "un",
    petCareItemId: careItem.id,
  });

  if (added.result === "error") {
    return {
      status: "error",
      message: added.forbidden
        ? "Sem permissão para gerenciar compras."
        : "Erro ao adicionar à lista. Tente novamente.",
    };
  }
  if (added.result === "conflict") return { status: "error", message: conflictMessage(added) };

  revalidatePath("/compras");
  revalidatePath("/inicio");
  if (added.result === "merged") return { status: "success", message: mergedMessage(added) };
  if (added.result === "unchanged") {
    return { status: "success", message: `${careItem.name} já está na lista de compras.` };
  }

  await trackEvent(userId, homeId, "pet_care_restocked");
  return { status: "success", message: `${careItem.name} adicionado à lista de compras.` };
}
