import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { MaintenanceType, MaintenanceEventType } from "@/features/manutencao/labels";
import type { LinkedMaintenanceItem } from "@/features/manutencao/maintenance-items";
import type { HomeMember } from "@/features/members/queries";

export type MaintenanceItem = {
  id: string;
  room_id: string | null;
  title: string;
  description: string | null;
  notes: string | null;
  status: "pendente" | "em_andamento" | "concluido" | "cancelado";
  priority: "baixa" | "media" | "alta";
  type: MaintenanceType;
  created_by: string;
  created_at: string;
  resolved_at: string | null;
  assigned_to: string | null;
  /** Nome completo (resolvido via getHomeMembers); aplicar firstName na UI, não aqui. */
  assigned_name: string | null;
  room: { name: string } | null;
};

export type MaintenanceEventRow = {
  id: string;
  type: MaintenanceEventType;
  detail: string | null;
  created_at: string;
  actor_id: string | null;
  /** Nome completo (resolvido via getHomeMembers); aplicar firstName na UI, não aqui. */
  actor_name: string | null;
};

const STATUS_ORDER: Record<MaintenanceItem["status"], number> = {
  pendente: 0,
  em_andamento: 1,
  concluido: 2,
  cancelado: 3,
};

export async function getMaintenanceItems(
  supabase: SupabaseClient<Database>,
  homeId: string,
  members: HomeMember[] = [],
): Promise<MaintenanceItem[]> {
  const { data, error } = await supabase
    .from("maintenance_items")
    .select(
      "id, room_id, title, description, notes, status, priority, type, created_by, created_at, resolved_at, assigned_to, room:rooms(name)",
    )
    .eq("home_id", homeId);

  if (error || !data) return [];

  const rows = data as unknown as {
    id: string;
    room_id: string | null;
    title: string;
    description: string | null;
    notes: string | null;
    status: MaintenanceItem["status"];
    priority: MaintenanceItem["priority"];
    type: MaintenanceType;
    created_by: string;
    created_at: string;
    resolved_at: string | null;
    assigned_to: string | null;
    room: { name: string } | null;
  }[];

  // profiles embeds voltam null para quem não é o próprio dono da linha (RLS
  // profiles_select_own); o nome é resolvido aqui via get_home_members (já fetchado
  // pelo chamador), não por join.
  const nameByUserId = new Map(members.map((m) => [m.user_id, m.full_name]));

  const items: MaintenanceItem[] = rows.map((row) => ({
    id: row.id,
    room_id: row.room_id,
    title: row.title,
    description: row.description,
    notes: row.notes,
    status: row.status,
    priority: row.priority,
    type: row.type,
    created_by: row.created_by,
    created_at: row.created_at,
    resolved_at: row.resolved_at,
    assigned_to: row.assigned_to,
    assigned_name: row.assigned_to ? nameByUserId.get(row.assigned_to) ?? null : null,
    room: row.room,
  }));

  return items.sort((a, b) => {
    const statusDiff = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    if (statusDiff !== 0) return statusDiff;
    return b.created_at.localeCompare(a.created_at);
  });
}

/** Timeline de uma ocorrência, mais antigo primeiro (wireframe lê "1, 2, 3..." de cima para baixo). */
export async function getMaintenanceEvents(
  supabase: SupabaseClient<Database>,
  itemId: string,
  members: HomeMember[] = [],
): Promise<MaintenanceEventRow[]> {
  const { data, error } = await supabase
    .from("maintenance_events")
    .select("id, type, detail, created_at, actor_id")
    .eq("item_id", itemId)
    .order("created_at", { ascending: true });

  if (error || !data) return [];

  const rows = data as unknown as {
    id: string;
    type: MaintenanceEventType;
    detail: string | null;
    created_at: string;
    actor_id: string | null;
  }[];

  // Mesmo motivo do embed removido em getMaintenanceItems: resolve via get_home_members.
  const nameByUserId = new Map(members.map((m) => [m.user_id, m.full_name]));

  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    detail: row.detail,
    created_at: row.created_at,
    actor_id: row.actor_id,
    actor_name: row.actor_id ? nameByUserId.get(row.actor_id) ?? null : null,
  }));
}

/** Itens de compras vinculados a uma ocorrência (mesmo shape de LinkedEventItem). */
export async function getLinkedMaintenanceItems(
  supabase: SupabaseClient<Database>,
  itemId: string,
): Promise<LinkedMaintenanceItem[]> {
  const { data, error } = await supabase
    .from("shopping_items")
    .select("id, name, quantity, unit, is_purchased")
    .eq("maintenance_item_id", itemId);

  if (error || !data) return [];

  return data.map((row) => ({
    id: row.id,
    name: row.name,
    quantity: row.quantity,
    unit: row.unit,
    is_purchased: row.is_purchased,
  }));
}
