import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { RoomType, RoutineLevel } from "@/features/onboarding/catalog";

export type PropertyType = "apartamento" | "casa" | "sobrado" | "studio_kitnet" | "outro";
export type OwnershipType = "proprio" | "alugado" | "outro";
export type HouseholdType = "sozinho" | "casal" | "familia" | "compartilhada" | "outro";

export type HomeWithRooms = {
  id: string;
  name: string;
  property_type: PropertyType;
  ownership_type: OwnershipType;
  household_type: HouseholdType;
  resident_count: number;
  routine_level: RoutineLevel;
  timezone: string;
  rooms: Array<{ id: string; name: string; room_type: RoomType; position: number }>;
};

export async function getHomeWithRooms(userId: string): Promise<HomeWithRooms | null> {
  const supabase = await createClient();

  // Always read home_id server-side from profiles
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();

  // Profile DB error → surface as 500, not onboarding redirect
  if (profileError) throw profileError;
  // No home configured → user needs onboarding
  if (!profile?.current_home_id) return null;

  const homeId = profile.current_home_id;

  const { data: home, error: homeError } = await supabase
    .from("homes")
    .select("id, name, property_type, ownership_type, household_type, resident_count, routine_level, timezone")
    .eq("id", homeId)
    .maybeSingle();

  // DB error → surface as 500
  if (homeError) throw homeError;
  // Home row missing (data integrity) → treat as not configured
  if (!home) return null;

  const { data: rooms, error: roomsError } = await supabase
    .from("rooms")
    .select("id, name, room_type, position")
    .eq("home_id", homeId)
    .order("position");

  if (roomsError) throw roomsError;

  // Guard nullable fields from DB
  const propertyType = (home.property_type ?? "outro") as PropertyType;
  const ownershipType = (home.ownership_type ?? "outro") as OwnershipType;
  const householdType = (home.household_type ?? "sozinho") as HouseholdType;
  const routineLevel = (home.routine_level ?? "equilibrada") as RoutineLevel;

  return {
    id: home.id,
    name: home.name,
    property_type: propertyType,
    ownership_type: ownershipType,
    household_type: householdType,
    resident_count: home.resident_count ?? 1,
    routine_level: routineLevel,
    timezone: home.timezone,
    rooms: (rooms ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      room_type: r.room_type as RoomType,
      position: r.position,
    })),
  };
}

export async function getRoutinesCount(homeId: string): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("routines")
    .select("id", { count: "exact", head: true })
    .eq("home_id", homeId)
    .eq("is_active", true);

  if (error) return 0;
  return count ?? 0;
}

export type UserHome = {
  id: string;
  name: string;
  role: "owner" | "admin" | "member";
  isCurrent: boolean;
};

/** As casas de que o usuário é membro, com o papel em cada uma. A atual vem primeiro. */
export async function getUserHomes(userId: string): Promise<UserHome[]> {
  const supabase = await createClient();
  const [profile, memberships] = await Promise.all([
    supabase.from("profiles").select("current_home_id").eq("id", userId).maybeSingle(),
    supabase.from("home_members").select("role, home:homes(id, name)").eq("user_id", userId),
  ]);
  if (profile.error) throw profile.error;
  if (memberships.error) throw memberships.error;

  const currentId = profile.data?.current_home_id ?? null;
  const rows = (memberships.data ?? []) as unknown as {
    role: UserHome["role"];
    home: { id: string; name: string } | null;
  }[];

  return rows
    .flatMap((r) => (r.home ? [{ id: r.home.id, name: r.home.name, role: r.role, isCurrent: r.home.id === currentId }] : []))
    .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || a.name.localeCompare(b.name, "pt"));
}

/**
 * O usuário ainda pode criar uma casa pelo plano dele? Só decide o que a tela mostra: quem
 * garante o limite é o gatilho `plan_limit` no banco.
 */
export async function canCreateHome(userId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data: plan, error: planError } = await supabase.rpc("current_plan", { p_user_id: userId });
  if (planError || !plan) throw planError ?? new Error("plano indisponível");

  const { data: limits, error: limitsError } = await supabase.rpc("plan_limits", { p_plan: plan });
  if (limitsError) throw limitsError;
  const max = limits?.[0]?.max_homes ?? null;
  if (max === null) return true;

  const { count, error } = await supabase
    .from("homes")
    .select("id", { count: "exact", head: true })
    .eq("created_by", userId);
  if (error) throw error;
  return (count ?? 0) < max;
}
