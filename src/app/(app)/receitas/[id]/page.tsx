import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import { getRecipeDetail } from "@/features/recipes/queries";
import { RecipeView } from "@/features/recipes/components/recipe-view";
import { PageHeader } from "@/components/feedback/page-header";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Receita" };

type Props = { params: Promise<{ id: string }> };

export default async function Page({ params }: Props) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  await requireUser();
  const recipe = await getRecipeDetail(await createClient(), id);
  if (!recipe) notFound();

  return (
    <>
      <PageHeader
        title={recipe.title}
        description={recipe.personal ? "Só você vê esta receita" : "Receita da casa"}
        actions={
          <Button asChild variant="ghost" size="sm">
            <Link href="/receitas" className="inline-flex items-center gap-1">
              <ArrowLeft size={16} aria-hidden />
              Voltar
            </Link>
          </Button>
        }
      />
      <RecipeView recipe={recipe} />
    </>
  );
}
