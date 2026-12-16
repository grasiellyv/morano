import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ApplianceForm } from "@/features/appliances/components/appliance-form";
import { getHomeWithRooms } from "@/features/homes/queries";
import { requireUser } from "@/lib/auth/require-user";

export const metadata: Metadata = { title: "Novo equipamento" };

export default async function Page() {
  const { id: userId } = await requireUser();
  const home = await getHomeWithRooms(userId);
  if (!home) redirect("/onboarding");

  return (
    <div className="mx-auto max-w-xl pb-10">
      <Link href="/casa/equipamentos" className="text-muted-foreground -ml-1 inline-flex min-h-11 items-center gap-1 px-1 text-sm">
        <ArrowLeft size={16} strokeWidth={1.75} aria-hidden />
        Equipamentos
      </Link>
      <h1 className="h1 mb-6 mt-2">Novo equipamento</h1>
      <ApplianceForm rooms={home.rooms} />
    </div>
  );
}
