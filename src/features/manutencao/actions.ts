"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/require-user";
import {
  type FormState,
  fieldErrorsFrom,
  textField,
} from "@/features/auth/form-state";
import {
  createMaintenanceSchema,
  updateMaintenanceSchema,
  updateStatusSchema,
  deleteMaintenanceSchema,
  assignMaintenanceItemSchema,
  addMaintenanceNoteSchema,
} from "@/features/manutencao/schemas";
import { trackEvent } from "@/lib/telemetry";
import { createNotification } from "@/features/notifications/emit";
import { getMemberPermissions } from "@/features/members/permissions";
import { parseMaintenanceItems } from "@/features/manutencao/maintenance-items";
import { addMaintenanceItems, summarizeMaintenanceItemResults } from "@/features/manutencao/save-items";
import { logMaintenanceEvent } from "@/features/manutencao/events";
import { getHomeMembers } from "@/features/members/queries";

async function getHomeId(supabase: Awaited<ReturnType<typeof createClient>>, userId: string): Promise<string | null> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();
  return profile?.current_home_id ?? null;
}

export async function createMaintenanceItem(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const homeId = await getHomeId(supabase, userId);
  if (!homeId) return { status: "error", message: "Casa não encontrada. Tente novamente." };

  const parsed = createMaintenanceSchema.safeParse({
    title: textField(fd, "title"),
    description: textField(fd, "description") || undefined,
    room_id: textField(fd, "room_id") || undefined,
    notes: textField(fd, "notes") || undefined,
    priority: textField(fd, "priority") || undefined,
    type: textField(fd, "type") || undefined,
    assigned_to: textField(fd, "assigned_to") || undefined,
    appliance_id: textField(fd, "appliance_id") || undefined,
  });

  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  if (parsed.data.assigned_to) {
    const members = await getHomeMembers(supabase);
    if (!members.some((m) => m.user_id === parsed.data.assigned_to)) {
      return { status: "error", message: "Morador não encontrado nesta casa." };
    }
  }

  // Itens de compras são validados ANTES de gravar a ocorrência: item inválido
  // não deixa a ocorrência pela metade (mesmo princípio de events/actions.ts).
  const itemsParsed = parseMaintenanceItems(textField(fd, "items"));
  if (!itemsParsed.ok) return { status: "error", fieldErrors: { items: itemsParsed.message } };

  const { data: inserted, error } = await supabase
    .from("maintenance_items")
    .insert({
      home_id: homeId,
      created_by: userId,
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      room_id: parsed.data.room_id ?? null,
      priority: parsed.data.priority,
      type: parsed.data.type,
      assigned_to: parsed.data.assigned_to ?? null,
      // Só vai quando escolhido: o código continua funcionando antes de a migration chegar ao banco.
      ...(parsed.data.appliance_id ? { appliance_id: parsed.data.appliance_id } : {}),
    })
    .select("id")
    .maybeSingle();

  if (error) {
    return { status: "error", message: "Erro ao criar item. Tente novamente." };
  }

  await trackEvent(userId, homeId, "maintenance_created");
  let message = "Item criado.";
  if (inserted) {
    await logMaintenanceEvent(supabase, {
      homeId,
      itemId: inserted.id,
      actorId: userId,
      type: "created",
      detail: null,
    });
    if (itemsParsed.items.length > 0) {
      const perms = await getMemberPermissions(supabase, userId, homeId);
      const itemResults = await addMaintenanceItems(supabase, {
        homeId,
        maintenanceItemId: inserted.id,
        title: parsed.data.title,
        items: itemsParsed.items,
        canManageShopping: perms.bypass || perms.can_manage_shopping,
      });
      message = summarizeMaintenanceItemResults("criado", itemResults);
      revalidatePath("/compras");
    }
    await createNotification({
      supabase,
      homeId,
      actorId: userId,
      type: "maintenance_registered",
      entityId: inserted.id,
      title: "Manutenção registrada",
      meta: parsed.data.title,
    });
  }
  revalidatePath("/manutencao");
  revalidatePath("/inicio");
  return { status: "success", message };
}

export async function updateMaintenanceItem(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const homeId = await getHomeId(supabase, userId);
  if (!homeId) return { status: "error", message: "Casa não encontrada. Tente novamente." };

  const parsed = updateMaintenanceSchema.safeParse({
    id: textField(fd, "id"),
    title: textField(fd, "title"),
    description: textField(fd, "description") || undefined,
    room_id: textField(fd, "room_id") || undefined,
    notes: textField(fd, "notes") || undefined,
  });

  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const { data: updated, error } = await supabase
    .from("maintenance_items")
    .update({
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      room_id: parsed.data.room_id ?? null,
    })
    .eq("id", parsed.data.id)
    .eq("home_id", homeId)
    .in("status", ["pendente", "em_andamento"])
    .select("id");

  if (error) {
    return { status: "error", message: "Item não encontrado." };
  }

  if (!updated?.length) {
    // Distinguish "wrong status" from "not found"
    const { data: exists } = await supabase
      .from("maintenance_items")
      .select("id")
      .eq("id", parsed.data.id)
      .eq("home_id", homeId)
      .maybeSingle();
    if (exists) {
      return { status: "error", message: "Item já foi concluído ou cancelado." };
    }
    return { status: "error", message: "Item não encontrado." };
  }

  revalidatePath("/manutencao");
  return { status: "success", message: "Item atualizado." };
}

export async function updateMaintenanceStatus(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const homeId = await getHomeId(supabase, userId);
  if (!homeId) return { status: "error", message: "Casa não encontrada. Tente novamente." };

  const parsed = updateStatusSchema.safeParse({
    id: textField(fd, "id"),
    status: textField(fd, "status"),
  });

  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const resolved_at = ["concluido", "cancelado"].includes(parsed.data.status)
    ? new Date().toISOString()
    : null;

  const { data: updated, error } = await supabase
    .from("maintenance_items")
    .update({ status: parsed.data.status, resolved_at })
    .eq("id", parsed.data.id)
    .eq("home_id", homeId)
    .in("status", ["pendente", "em_andamento"])
    .select("id");

  if (error) {
    return { status: "error", message: "Item não encontrado." };
  }

  if (!updated?.length) {
    return { status: "error", message: "Transição de status inválida." };
  }

  if (parsed.data.status === "concluido") {
    await trackEvent(userId, homeId, "maintenance_completed");
  }
  await logMaintenanceEvent(supabase, {
    homeId,
    itemId: parsed.data.id,
    actorId: userId,
    type: "status_changed",
    detail: parsed.data.status,
  });
  revalidatePath("/manutencao");
  revalidatePath("/inicio");
  return { status: "success" };
}

export async function reopenMaintenanceItem(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const homeId = await getHomeId(supabase, userId);
  if (!homeId) return { status: "error", message: "Casa não encontrada. Tente novamente." };

  const id = textField(fd, "id");
  if (!id) return { status: "error", message: "ID inválido." };

  const { data: updated, error } = await supabase
    .from("maintenance_items")
    .update({ status: "pendente", resolved_at: null })
    .eq("id", id)
    .eq("home_id", homeId)
    .in("status", ["concluido", "cancelado"])
    .select("id");

  if (error || !updated?.length) {
    return { status: "error", message: "Não foi possível reabrir o item." };
  }

  await logMaintenanceEvent(supabase, {
    homeId,
    itemId: id,
    actorId: userId,
    type: "status_changed",
    detail: "pendente",
  });

  revalidatePath("/manutencao");
  revalidatePath("/inicio");
  return { status: "success" };
}

export async function deleteMaintenanceItem(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const homeId = await getHomeId(supabase, userId);
  if (!homeId) return { status: "error", message: "Casa não encontrada. Tente novamente." };

  const parsed = deleteMaintenanceSchema.safeParse({
    id: textField(fd, "id"),
  });

  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const { data: deleted, error } = await supabase
    .from("maintenance_items")
    .delete()
    .eq("id", parsed.data.id)
    .eq("home_id", homeId)
    .select("id");

  if (error || !deleted?.length) {
    return { status: "error", message: "Item não encontrado." };
  }

  revalidatePath("/manutencao");
  revalidatePath("/inicio");
  return { status: "success", message: "Item excluído." };
}

export async function assignMaintenanceItem(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const homeId = await getHomeId(supabase, userId);
  if (!homeId) return { status: "error", message: "Casa não encontrada. Tente novamente." };

  const parsed = assignMaintenanceItemSchema.safeParse({
    id: textField(fd, "id"),
    assigned_to: textField(fd, "assigned_to") || null,
  });

  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  // Resolvido uma vez só: checagem de pertencimento à casa (abaixo) e nome congelado
  // no evento (depois do update), já que profiles RLS não deixa ler o nome de outro
  // morador por join direto.
  const members = await getHomeMembers(supabase);
  if (parsed.data.assigned_to && !members.some((m) => m.user_id === parsed.data.assigned_to)) {
    return { status: "error", message: "Morador não encontrado nesta casa." };
  }

  // Lido antes de atualizar para a checagem de existência/pertencimento à casa E para
  // comparar com o valor novo: reenvio do mesmo responsável (duplo clique, formulário
  // pré-preenchido reenviado sem alteração) não deve gravar evento nem revalidar.
  const { data: current } = await supabase
    .from("maintenance_items")
    .select("assigned_to")
    .eq("id", parsed.data.id)
    .eq("home_id", homeId)
    .maybeSingle();

  if (!current) {
    return { status: "error", message: "Item não encontrado." };
  }

  if (current.assigned_to === parsed.data.assigned_to) {
    return { status: "success" };
  }

  const { data: updated, error } = await supabase
    .from("maintenance_items")
    .update({ assigned_to: parsed.data.assigned_to })
    .eq("id", parsed.data.id)
    .eq("home_id", homeId)
    .select("id");

  if (error || !updated?.length) {
    return { status: "error", message: "Não foi possível atribuir o responsável." };
  }

  const detail = parsed.data.assigned_to
    ? members.find((m) => m.user_id === parsed.data.assigned_to)?.full_name ?? null
    : null;

  await logMaintenanceEvent(supabase, {
    homeId,
    itemId: parsed.data.id,
    actorId: userId,
    type: parsed.data.assigned_to ? "assigned" : "unassigned",
    detail,
  });

  revalidatePath("/manutencao");
  revalidatePath(`/manutencao/${parsed.data.id}`);
  return { status: "success" };
}

export async function addMaintenanceNote(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const homeId = await getHomeId(supabase, userId);
  if (!homeId) return { status: "error", message: "Casa não encontrada. Tente novamente." };

  const parsed = addMaintenanceNoteSchema.safeParse({
    id: textField(fd, "id"),
    note: textField(fd, "note"),
  });

  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  const { data: exists } = await supabase
    .from("maintenance_items")
    .select("id")
    .eq("id", parsed.data.id)
    .eq("home_id", homeId)
    .maybeSingle();

  if (!exists) {
    return { status: "error", message: "Item não encontrado." };
  }

  await logMaintenanceEvent(supabase, {
    homeId,
    itemId: parsed.data.id,
    actorId: userId,
    type: "note_added",
    detail: parsed.data.note,
  });

  revalidatePath("/manutencao");
  revalidatePath(`/manutencao/${parsed.data.id}`);
  return { status: "success", message: "Nota adicionada." };
}
