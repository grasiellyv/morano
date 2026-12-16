import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { getHomeWithRooms } from "@/features/homes/queries";
import { createClient } from "@/lib/supabase/server";
import { getRecipes } from "@/features/recipes/queries";
import { RecipeBook } from "@/features/recipes/components/recipe-book";
import { PageHeader } from "@/components/feedback/page-header";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Receitas" };

export default async function Page() {
  const user = await requireUser();
  const home = await getHomeWithRooms(user.id);
  if (!home) redirect("/onboarding");

  const recipes = await getRecipes(await createClient(), { homeId: home.id, userId: user.id });

  return (
    <>
      <PageHeader
        title="Receitas"
        description="O caderno da casa"
        actions={
          <Button asChild variant="ghost" size="sm">
            <Link href="/casa" className="inline-flex items-center gap-1">
              <ArrowLeft size={16} aria-hidden />
              Voltar
            </Link>
          </Button>
        }
      />
      <RecipeBook recipes={recipes} />
    </>
  );
}
