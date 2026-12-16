import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { getHomeWithRooms } from "@/features/homes/queries";
import { createClient } from "@/lib/supabase/server";
import { getPantryItems } from "@/features/pantry/queries";
import { PantryList } from "@/features/pantry/components/pantry-list";
import { PageHeader } from "@/components/feedback/page-header";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Estoque" };

export default async function Page() {
  const user = await requireUser();
  const home = await getHomeWithRooms(user.id);
  if (!home) redirect("/onboarding");

  const items = await getPantryItems(await createClient(), home.id);

  return (
    <>
      <PageHeader
        title="Estoque"
        description="O que a casa tem"
        actions={
          <Button asChild variant="ghost" size="sm">
            <Link href="/casa" className="inline-flex items-center gap-1">
              <ArrowLeft size={16} aria-hidden />
              Voltar
            </Link>
          </Button>
        }
      />
      <PantryList items={items} />
    </>
  );
}
