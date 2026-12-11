import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import { getMaintenanceEvents, getLinkedMaintenanceItems } from "@/features/manutencao/queries";
import { getHomeMembers } from "@/features/members/queries";
import { MAINTENANCE_PRIORITY_LABEL, MAINTENANCE_TYPE_LABEL } from "@/features/manutencao/labels";
import { PageHeader } from "@/components/feedback/page-header";
import { Button } from "@/components/ui/button";
import { MaintenanceTimeline } from "@/features/manutencao/components/maintenance-timeline";
import { AssignMaintenanceForm } from "@/features/manutencao/components/assign-maintenance-form";
import { AddNoteForm } from "@/features/manutencao/components/add-note-form";

export const metadata: Metadata = { title: "Manutenção" };

// Mesmos rótulos/cores dos badges de status em maintenance-item-card.tsx.
const STATUS_LABEL: Record<string, string> = {
  pendente: "Pendente",
  em_andamento: "Em andamento",
  concluido: "Concluído",
  cancelado: "Cancelado",
};

const STATUS_BADGE_STYLE: Record<string, React.CSSProperties> = {
  pendente: { borderRadius: 20, background: "var(--warn-bg)", color: "var(--warn-ink)", padding: "2px 10px", fontSize: 12, fontWeight: 500 },
  em_andamento: { borderRadius: 20, background: "#D5DEEA", color: "#2C4A6E", padding: "2px 10px", fontSize: 12, fontWeight: 500 },
  concluido: { borderRadius: 20, background: "#E0EADB", color: "#2C5633", padding: "2px 10px", fontSize: 12, fontWeight: 500 },
  cancelado: { borderRadius: 20, background: "var(--secondary)", color: "var(--muted-foreground)", padding: "2px 10px", fontSize: 12, fontWeight: 500 },
};

const PRIORITY_TAG_STYLE: React.CSSProperties = {
  borderRadius: 20,
  background: "var(--secondary)",
  color: "var(--muted-foreground)",
  padding: "2px 10px",
  fontSize: 12,
  fontWeight: 500,
};

type Props = { params: Promise<{ id: string }> };

export default async function Page({ params }: Props) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const { id: userId } = await requireUser();
  const supabase = await createClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();
  const homeId = profile?.current_home_id ?? null;
  if (!homeId) redirect("/onboarding");

  // getMaintenanceEvents precisa de `members` para resolver actor_name (profiles RLS
  // não deixa ler o nome de outro morador via embed), então members é buscado junto
  // com item/linkedItems e getMaintenanceEvents roda depois.
  const [{ data: item }, linkedItems, members] = await Promise.all([
    supabase
      .from("maintenance_items")
      .select("id, title, description, status, priority, type, assigned_to, room:rooms(name)")
      .eq("id", id)
      .eq("home_id", homeId)
      .maybeSingle(),
    getLinkedMaintenanceItems(supabase, id),
    getHomeMembers(supabase),
  ]);

  if (!item) notFound();

  const events = await getMaintenanceEvents(supabase, id, members);

  const assignedName = members.find((m) => m.user_id === item.assigned_to)?.full_name ?? null;
  const metaParts = [item.room?.name, MAINTENANCE_TYPE_LABEL[item.type]].filter(Boolean) as string[];

  return (
    <>
      <PageHeader
        title={item.title}
        description={metaParts.length > 0 ? metaParts.join(" · ") : undefined}
        actions={
          <Button asChild variant="ghost" size="sm">
            <Link href="/manutencao" className="inline-flex items-center gap-1">
              <ArrowLeft size={16} aria-hidden />
              Voltar
            </Link>
          </Button>
        }
      />

      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <span style={STATUS_BADGE_STYLE[item.status]}>{STATUS_LABEL[item.status]}</span>
          <span style={PRIORITY_TAG_STYLE}>
            Prioridade {MAINTENANCE_PRIORITY_LABEL[item.priority].toLowerCase()}
          </span>
        </div>

        {item.description ? <p className="text-sm text-muted-foreground">{item.description}</p> : null}

        <section aria-labelledby="responsabilidade-title">
          <h2 id="responsabilidade-title" className="mb-2 text-base font-semibold">
            Responsabilidade
          </h2>
          <div className="rounded-2xl border border-border bg-card p-4">
            <p className="mb-3 text-sm">
              {assignedName ? (
                <>
                  Responsável atual: <span className="font-medium text-foreground">{assignedName}</span>
                </>
              ) : (
                "Ninguém definido ainda."
              )}
            </p>
            <AssignMaintenanceForm
              itemId={item.id}
              currentAssignedTo={item.assigned_to}
              members={members.map((m) => ({ user_id: m.user_id, full_name: m.full_name }))}
            />
          </div>
        </section>

        <section aria-labelledby="historico-title">
          <h2 id="historico-title" className="mb-2 text-base font-semibold">
            Histórico
          </h2>
          <MaintenanceTimeline events={events} />
        </section>

        {linkedItems.length > 0 ? (
          <section aria-labelledby="necessidades-title">
            <div className="mb-2 flex items-baseline justify-between">
              <h2 id="necessidades-title" className="text-base font-semibold">
                Necessidades relacionadas
              </h2>
              <Link
                href="/compras"
                className="text-xs text-muted-foreground underline-offset-4 hover:underline"
              >
                Ver lista de compras
              </Link>
            </div>
            <ul className="space-y-2">
              {linkedItems.map((li) => (
                <li
                  key={li.id}
                  className="flex items-center justify-between rounded-xl border border-border bg-card px-3 py-2 text-sm"
                >
                  <span className={li.is_purchased ? "text-muted-foreground line-through" : undefined}>
                    {li.name}
                    {li.quantity ? ` · ${li.quantity}${li.unit ? ` ${li.unit}` : ""}` : ""}
                  </span>
                  {li.is_purchased ? (
                    <span className="text-xs text-muted-foreground">Comprado</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby="nota-title">
          <h2 id="nota-title" className="mb-2 text-base font-semibold">
            Adicionar nota
          </h2>
          <AddNoteForm itemId={item.id} />
        </section>
      </div>
    </>
  );
}
