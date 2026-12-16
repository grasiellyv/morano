import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import { canCreateHome } from "@/features/homes/queries";
import { NewHomeForm } from "@/features/homes/components/new-home-form";

export const metadata: Metadata = { title: "Nova casa" };

/** Criar outra casa. Também é para onde vai quem ficou sem nenhuma (saiu ou foi removido). */
export default async function Page() {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const [{ data: profile }, allowed] = await Promise.all([
    supabase.from("profiles").select("current_home_id").eq("id", userId).maybeSingle(),
    canCreateHome(userId),
  ]);
  const hasHome = !!profile?.current_home_id;

  return (
    <div className="mx-auto max-w-md space-y-6 pt-4">
      {hasHome ? (
        <Link href="/inicio" className="text-muted-foreground inline-flex min-h-11 items-center gap-1 text-sm">
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden />
          Início
        </Link>
      ) : null}
      <header className="space-y-2">
        <h1 className="h1">{hasHome ? "Criar outra casa" : "Você está sem casa"}</h1>
        <p className="text-muted-foreground text-sm">
          {hasHome
            ? "Cada casa tem a própria rotina, compras e moradores. Você troca entre elas pelo Início."
            : "Você não faz parte de nenhuma casa no momento. Crie uma, ou peça um convite para quem administra."}
        </p>
      </header>
      {allowed ? (
        <NewHomeForm />
      ) : (
        <div role="status" className="border-border bg-card space-y-1 rounded-3xl border p-5">
          <p className="text-[15px] font-semibold">No plano grátis você pode criar uma casa.</p>
          <p className="text-muted-foreground text-sm">
            Você já criou a sua. Ainda dá para participar de outras casas por convite.
          </p>
        </div>
      )}
    </div>
  );
}
