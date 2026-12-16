import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import { getUserHomes } from "@/features/homes/queries";
import { DeleteAccountForm } from "@/features/auth/components/delete-account-form";
import { ExportDataButton } from "@/features/auth/components/export-data-button";

export const metadata: Metadata = { title: "Excluir conta" };

type Fate = "apagada" | "muda-de-dono" | "continua";

const FATE: Record<Fate, { badge: string; className: string; text: string }> = {
  apagada: {
    badge: "Será apagada",
    className: "bg-[#FEE4E2] text-[#912018]",
    text: "Só você mora aqui. A casa é apagada, com tarefas, compras e tudo que está nela.",
  },
  "muda-de-dono": {
    badge: "Muda de dono",
    className: "bg-[#FEF0C7] text-[#7A2E0E]",
    text: "Continua para quem mora nela. Quem está há mais tempo passa a ser o dono.",
  },
  continua: {
    badge: "Continua",
    className: "bg-[#EFEDE9] text-[#3F3A47]",
    text: "Continua para quem mora nela. Você só deixa de fazer parte.",
  },
};

/** O que é mais grave vem primeiro. */
const ORDER: Fate[] = ["apagada", "muda-de-dono", "continua"];

/** Antes de apagar, mostra o que acontece com cada casa da pessoa. */
export default async function Page() {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const homes = await getUserHomes(userId);

  const { data: members, error } = homes.length
    ? await supabase.from("home_members").select("home_id, user_id, role").in("home_id", homes.map((h) => h.id))
    : { data: [], error: null };
  if (error) throw error;

  const outcomes = homes
    .map((home) => {
      const others = (members ?? []).filter((m) => m.home_id === home.id && m.user_id !== userId);
      const fate: Fate =
        others.length === 0
          ? "apagada"
          : home.role === "owner" && !others.some((m) => m.role === "owner")
            ? "muda-de-dono"
            : "continua";
      return { id: home.id, name: home.name, fate };
    })
    .sort((a, b) => ORDER.indexOf(a.fate) - ORDER.indexOf(b.fate));

  return (
    <div className="mx-auto max-w-md pb-10">
      <Link href="/perfil" className="text-muted-foreground -ml-1 inline-flex min-h-11 items-center gap-1 px-1 text-sm">
        <ArrowLeft size={16} strokeWidth={1.75} aria-hidden />
        Minha conta
      </Link>

      <header className="mt-3">
        <span aria-hidden className="flex size-11 items-center justify-center rounded-[12px] bg-[#FEE4E2] text-[#B42318]">
          <TriangleAlert size={22} strokeWidth={1.75} />
        </span>
        <h1 className="h1 mt-4">Excluir conta</h1>
        <p className="text-muted-foreground mt-2 text-[15px] leading-relaxed">
          Seu login, seu perfil e seus dados pessoais são apagados na hora.{" "}
          <strong className="font-semibold text-[#B42318]">Não dá para desfazer.</strong>
        </p>
      </header>

      {outcomes.length > 0 ? (
        <section aria-labelledby="casas" className="mt-8">
          <h2 id="casas" className="text-muted-foreground text-[11.5px] font-semibold uppercase tracking-[0.08em]">
            O que acontece com suas casas
          </h2>
          <ul className="border-border bg-card divide-border mt-2 divide-y overflow-hidden rounded-[16px] border">
            {outcomes.map((o) => (
              <li key={o.id} className="px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 break-words text-[15px] font-semibold leading-snug">{o.name}</p>
                  <span className={`shrink-0 rounded-[8px] px-2 py-0.5 text-[11.5px] font-semibold ${FATE[o.fate].className}`}>
                    {FATE[o.fate].badge}
                  </span>
                </div>
                <p className="text-muted-foreground mt-1 text-[13px] leading-snug">{FATE[o.fate].text}</p>
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground mt-2 px-1 text-[12.5px] leading-snug">
            O que você criou em casas que continuam (tarefas, eventos, compras) fica lá, sem o seu nome.
          </p>
        </section>
      ) : null}

      <section aria-labelledby="copia" className="mt-8">
        <h2 id="copia" className="text-muted-foreground text-[11.5px] font-semibold uppercase tracking-[0.08em]">
          Antes de excluir
        </h2>
        <div className="border-border bg-card mt-2 space-y-3 rounded-[16px] border p-4">
          <div>
            <p className="text-[15px] font-semibold">Guarde uma cópia dos seus dados</p>
            <p className="text-muted-foreground mt-1 text-[13px] leading-snug">Depois de excluir, não há como recuperar.</p>
          </div>
          <ExportDataButton />
        </div>
      </section>

      <section aria-label="Confirmar exclusão" className="mt-8 rounded-[16px] border border-[#FDA29B] bg-[#FEF3F2] p-4">
        <DeleteAccountForm />
      </section>
    </div>
  );
}
