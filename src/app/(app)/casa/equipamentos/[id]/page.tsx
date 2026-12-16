import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ChevronRight, Pencil, Wrench } from "lucide-react";
import { ApplianceIcon } from "@/features/appliances/components/category-icon";
import { DeleteApplianceButton } from "@/features/appliances/components/delete-appliance-button";
import { FilesSection } from "@/features/appliances/components/files-section";
import { WarrantyBadge } from "@/features/appliances/components/warranty-badge";
import { getAppliance, getApplianceFiles, getApplianceMaintenance, homeAllowsAttachments, isHomeManager } from "@/features/appliances/queries";
import { CATEGORY_LABELS } from "@/features/appliances/schemas";
import { formatDate, warrantyStatus } from "@/features/appliances/warranty";
import { getHomeWithRooms } from "@/features/homes/queries";
import { requireUser } from "@/lib/auth/require-user";
import { getLocalDateString } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Equipamento" };

const STATUS_LABEL: Record<string, string> = {
  pendente: "Pendente",
  em_andamento: "Em andamento",
  concluido: "Concluído",
  cancelado: "Cancelado",
};

const eyebrow = "text-muted-foreground text-[11.5px] font-semibold uppercase tracking-[0.08em]";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const { id: userId } = await requireUser();
  const home = await getHomeWithRooms(userId);
  if (!home) redirect("/onboarding");

  const supabase = await createClient();
  const appliance = await getAppliance(supabase, home.id, id);
  if (!appliance) notFound();

  const [files, maintenance, allowed, manager] = await Promise.all([
    getApplianceFiles(supabase, home.id, id),
    getApplianceMaintenance(supabase, home.id, id),
    homeAllowsAttachments(supabase, home.id),
    isHomeManager(supabase, home.id, userId),
  ]);
  const canDelete = manager || (appliance.created_by === userId && files.every((f) => f.uploadedBy === userId));
  const today = getLocalDateString(home.timezone);
  const status = warrantyStatus(appliance.warranty_until, today);

  const details = [
    ["Comprado em", appliance.purchase_date ? formatDate(appliance.purchase_date) : null],
    ["Garantia até", appliance.warranty_until ? formatDate(appliance.warranty_until) : null],
    ["Marca", appliance.brand],
    ["Modelo", appliance.model],
    ["Número de série", appliance.serial_number],
  ].filter((row): row is [string, string] => !!row[1]);

  return (
    <div className="mx-auto max-w-xl pb-10">
      <div className="flex items-center justify-between">
        <Link href="/casa/equipamentos" className="text-muted-foreground -ml-1 inline-flex min-h-11 items-center gap-1 px-1 text-sm">
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden />
          Equipamentos
        </Link>
        <Link href={`/casa/equipamentos/${id}/editar`} className="border-border bg-card focus-visible:ring-ring inline-flex min-h-11 items-center gap-1.5 rounded-[12px] border px-3 text-[13.5px] font-medium outline-none focus-visible:ring-2">
          <Pencil size={15} strokeWidth={1.75} aria-hidden />
          Editar
        </Link>
      </div>

      <header className="mt-3">
        <span aria-hidden className="bg-secondary flex size-12 items-center justify-center rounded-[12px]">
          <ApplianceIcon category={appliance.category} size={24} />
        </span>
        <h1 className="h1 mt-4 break-words">{appliance.name}</h1>
        <p className="text-muted-foreground mt-1.5 text-[14px]">
          {[CATEGORY_LABELS[appliance.category], appliance.room?.name].filter(Boolean).join(" · ")}
        </p>
        {status.kind !== "none" ? (
          <p className="mt-3">
            <WarrantyBadge status={status} />
          </p>
        ) : null}
      </header>

      {details.length > 0 || appliance.notes ? (
        <section aria-labelledby="dados" className="mt-8">
          <h2 id="dados" className={eyebrow}>Dados</h2>
          <div className="border-border bg-card mt-2 overflow-hidden rounded-[16px] border">
            {details.length > 0 ? (
              <dl className="divide-border divide-y">
                {details.map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between gap-4 px-4 py-3">
                    <dt className="text-muted-foreground text-[13px]">{label}</dt>
                    <dd className="min-w-0 break-words text-right text-[14px] font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {appliance.notes ? (
              <p className={`whitespace-pre-line px-4 py-3 text-[13.5px] leading-relaxed ${details.length > 0 ? "border-border border-t" : ""}`}>{appliance.notes}</p>
            ) : null}
          </div>
        </section>
      ) : null}

      <FilesSection applianceId={id} files={files} allowed={allowed} userId={userId} manager={manager} />

      <section aria-labelledby="consertos" className="mt-8">
        <h2 id="consertos" className={eyebrow}>Consertos e manutenções</h2>
        {maintenance.length > 0 ? (
          <ul className="border-border bg-card divide-border mt-2 divide-y overflow-hidden rounded-[16px] border">
            {maintenance.map((m) => (
              <li key={m.id}>
                <Link href={`/manutencao/${m.id}`} className="focus-visible:ring-ring flex min-h-14 items-center gap-3 px-4 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-inset">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">{m.title}</span>
                    <span className="text-muted-foreground block text-[12.5px]">
                      {[STATUS_LABEL[m.status] ?? m.status, new Intl.DateTimeFormat("pt-BR", { timeZone: home.timezone }).format(new Date(m.created_at))].join(" · ")}
                    </span>
                  </span>
                  <ChevronRight size={17} strokeWidth={1.75} aria-hidden className="text-muted-foreground shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground mt-2 px-1 text-[13px]">Nenhum conserto registrado.</p>
        )}
        <Link href={`/manutencao?equipamento=${id}`} className="border-border bg-card focus-visible:ring-ring mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-[12px] border text-[14px] font-semibold outline-none focus-visible:ring-2">
          <Wrench size={17} strokeWidth={1.75} aria-hidden />
          Registrar um problema
        </Link>
      </section>

      {canDelete ? <DeleteApplianceButton id={id} name={appliance.name} /> : null}
    </div>
  );
}
