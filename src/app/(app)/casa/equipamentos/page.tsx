import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ChevronRight, Plus, Refrigerator } from "lucide-react";
import { ApplianceIcon } from "@/features/appliances/components/category-icon";
import { WarrantyBadge } from "@/features/appliances/components/warranty-badge";
import { getAppliances } from "@/features/appliances/queries";
import { CATEGORY_LABELS } from "@/features/appliances/schemas";
import { warrantyStatus } from "@/features/appliances/warranty";
import { getHomeWithRooms } from "@/features/homes/queries";
import { requireUser } from "@/lib/auth/require-user";
import { getLocalDateString } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Equipamentos" };

export default async function Page() {
  const { id: userId } = await requireUser();
  const home = await getHomeWithRooms(userId);
  if (!home) redirect("/onboarding");

  const appliances = await getAppliances(await createClient(), home.id);
  const today = getLocalDateString(home.timezone);

  return (
    <div className="mx-auto max-w-xl pb-10">
      <Link href="/casa" className="text-muted-foreground -ml-1 inline-flex min-h-11 items-center gap-1 px-1 text-sm">
        <ArrowLeft size={16} strokeWidth={1.75} aria-hidden />
        Casa
      </Link>
      <header className="mt-2">
        <h1 className="h1">Equipamentos</h1>
        <p className="text-muted-foreground mt-1.5 text-[14px]">Garantias, notas fiscais e consertos, num lugar só.</p>
      </header>

      {appliances.length === 0 ? (
        <div className="border-border bg-card mt-6 flex flex-col items-center rounded-[16px] border px-6 py-10 text-center">
          <span aria-hidden className="bg-secondary flex size-12 items-center justify-center rounded-[12px]">
            <Refrigerator size={24} strokeWidth={1.75} />
          </span>
          <p className="mt-4 text-[16px] font-semibold">Nenhum equipamento ainda</p>
          <p className="text-muted-foreground mt-1 max-w-[28ch] text-[13.5px] leading-snug">
            Comece pelo que mais dá dor de cabeça quando quebra: geladeira, máquina de lavar, ar-condicionado.
          </p>
        </div>
      ) : (
        <ul className="border-border bg-card divide-border mt-6 divide-y overflow-hidden rounded-[16px] border">
          {appliances.map((a) => (
            <li key={a.id}>
              <Link href={`/casa/equipamentos/${a.id}`} className="focus-visible:ring-ring flex min-h-16 items-center gap-3 px-3.5 py-3 outline-none focus-visible:ring-2 focus-visible:ring-inset">
                <span aria-hidden className="bg-secondary flex size-10 shrink-0 items-center justify-center rounded-[12px]">
                  <ApplianceIcon category={a.category} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold">{a.name}</span>
                  <span className="text-muted-foreground block truncate text-[12.5px]">
                    {[a.room?.name, a.brand || CATEGORY_LABELS[a.category]].filter(Boolean).join(" · ")}
                  </span>
                  {a.warranty_until ? (
                    <span className="mt-1.5 flex">
                      <WarrantyBadge status={warrantyStatus(a.warranty_until, today)} />
                    </span>
                  ) : null}
                </span>
                <ChevronRight size={17} strokeWidth={1.75} aria-hidden className="text-muted-foreground shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Link href="/casa/equipamentos/novo" className="bg-add text-add-foreground hover:bg-add-hover focus-visible:ring-ring mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-[12px] text-[15px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-offset-2">
        <Plus size={18} strokeWidth={1.75} aria-hidden />
        Cadastrar equipamento
      </Link>
    </div>
  );
}
