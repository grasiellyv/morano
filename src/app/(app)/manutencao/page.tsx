import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/require-user";
import { getMaintenanceItems } from "@/features/manutencao/queries";
import { getHomeMembers } from "@/features/members/queries";
import { MaintenanceList } from "@/features/manutencao/components/maintenance-list";
import { PageHeader } from "@/components/feedback/page-header";

export const metadata: Metadata = { title: "Manutenção" };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ equipamento?: string | string[] }>;
}) {
  const { equipamento } = await searchParams;
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();
  const homeId = profile?.current_home_id ?? null;
  // getMaintenanceItems precisa de `members` para resolver assigned_name (profiles RLS
  // não deixa ler o nome de outro morador via embed), então members é buscado antes;
  // rooms continua em paralelo com ele.
  const [roomsResult, members] = homeId
    ? await Promise.all([
        supabase.from("rooms").select("id, name").eq("home_id", homeId),
        getHomeMembers(supabase),
      ])
    : [{ data: [] }, []];
  const rooms = (roomsResult as { data: Array<{ id: string; name: string }> | null }).data ?? [];
  const [items, appliances] = homeId
    ? await Promise.all([
        getMaintenanceItems(supabase, homeId, members),
        supabase
          .from("appliances")
          .select("id, name")
          .eq("home_id", homeId)
          .order("name")
          .then((r) => r.data ?? []),
      ])
    : [[], []];
  const initialApplianceId = appliances.find((a) => a.id === equipamento)?.id ?? null;

  return (
    <>
      <PageHeader
        title="Manutenção"
      />
      <MaintenanceList
        key={initialApplianceId ?? "todos"}
        items={items}
        rooms={rooms}
        members={members}
        appliances={appliances}
        initialApplianceId={initialApplianceId}
      />
    </>
  );
}
