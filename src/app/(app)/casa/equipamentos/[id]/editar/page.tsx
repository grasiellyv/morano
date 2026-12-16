import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ApplianceForm } from "@/features/appliances/components/appliance-form";
import { getAppliance } from "@/features/appliances/queries";
import { getHomeWithRooms } from "@/features/homes/queries";
import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Editar equipamento" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const { id: userId } = await requireUser();
  const home = await getHomeWithRooms(userId);
  if (!home) redirect("/onboarding");

  const appliance = await getAppliance(await createClient(), home.id, id);
  if (!appliance) notFound();

  return (
    <div className="mx-auto max-w-xl pb-10">
      <Link href={`/casa/equipamentos/${id}`} className="text-muted-foreground -ml-1 inline-flex min-h-11 items-center gap-1 px-1 text-sm">
        <ArrowLeft size={16} strokeWidth={1.75} aria-hidden />
        {appliance.name}
      </Link>
      <h1 className="h1 mb-6 mt-2">Editar equipamento</h1>
      <ApplianceForm appliance={appliance} rooms={home.rooms} />
    </div>
  );
}
