import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import { getUserHomes } from "@/features/homes/queries";
import { DeleteAccountForm } from "@/features/auth/components/delete-account-form";
import { ExportDataButton } from "@/features/auth/components/export-data-button";

export const metadata: Metadata = { title: "Excluir conta" };

/** Antes de apagar, mostra o que acontece com cada casa da pessoa. */
export default async function Page() {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const homes = await getUserHomes(userId);

  const { data: members, error } = homes.length
    ? await supabase.from("home_members").select("home_id, user_id, role").in("home_id", homes.map((h) => h.id))
    : { data: [], error: null };
  if (error) throw error;

  const outcomes = homes.map((home) => {
    const others = (members ?? []).filter((m) => m.home_id === home.id && m.user_id !== userId);
    if (others.length === 0) return { id: home.id, name: home.name, text: "Só você mora aqui. A casa é apagada, com tarefas, compras e tudo que está nela." };
    if (home.role === "owner" && !others.some((m) => m.role === "owner")) return { id: home.id, name: home.name, text: "A casa continua para quem mora nela. Quem está há mais tempo passa a ser o dono." };
    return { id: home.id, name: home.name, text: "A casa continua para quem mora nela. Você só deixa de fazer parte." };
  });

  return (
    <div className="mx-auto max-w-md space-y-6 pb-10">
      <Link href="/perfil" className="text-muted-foreground inline-flex min-h-11 items-center gap-1 text-sm">
        <ArrowLeft size={16} strokeWidth={1.75} aria-hidden />
        Minha conta
      </Link>
      <header className="space-y-2">
        <h1 className="h1">Excluir conta</h1>
        <p className="text-muted-foreground text-sm">
          Seu login, seu perfil e seus dados pessoais são apagados na hora. Não dá para desfazer.
        </p>
      </header>

      {outcomes.length > 0 ? (
        <section aria-labelledby="casas" className="space-y-2">
          <h2 id="casas" className="text-[15px] font-semibold">O que acontece com suas casas</h2>
          <ul className="space-y-2">
            {outcomes.map((o) => (
              <li key={o.id} className="border-border bg-card rounded-3xl border p-4">
                <p className="text-[14px] font-semibold">{o.name}</p>
                <p className="text-muted-foreground mt-1 text-[13px]">{o.text}</p>
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground px-1 text-[12.5px]">
            O que você criou em casas que continuam (tarefas, eventos, compras) fica lá, sem o seu nome.
          </p>
        </section>
      ) : null}

      <section aria-labelledby="copia" className="border-border bg-card space-y-3 rounded-3xl border p-4">
        <div>
          <h2 id="copia" className="text-[15px] font-semibold">Quer guardar uma cópia antes?</h2>
          <p className="text-muted-foreground mt-1 text-[13px]">Depois de excluir, não há como recuperar.</p>
        </div>
        <ExportDataButton />
      </section>

      <DeleteAccountForm />
    </div>
  );
}
