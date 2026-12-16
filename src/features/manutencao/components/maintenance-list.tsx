"use client";

import { useState } from "react";
import Link from "next/link";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { MaintenanceItem } from "@/features/manutencao/queries";
import { filterNeedsAttention } from "@/features/manutencao/attention";
import { MAINTENANCE_PRIORITY_LABEL, MAINTENANCE_TYPE_LABEL } from "@/features/manutencao/labels";
import { AddMaintenanceForm } from "@/features/manutencao/components/add-maintenance-form";
import { MaintenanceItemCard } from "@/features/manutencao/components/maintenance-item-card";
import { EmptyState } from "@/components/feedback/empty-state";
import { CelebrationOverlay } from "@/features/tasks/components/celebration-overlay";

const PRIORITY_TAG_STYLE: Record<MaintenanceItem["priority"], React.CSSProperties> = {
  alta:  { borderRadius: 20, background: "var(--destructive)", color: "var(--primary-foreground)", padding: "2px 10px", fontSize: 12, fontWeight: 500 },
  media: { borderRadius: 20, background: "var(--secondary)",   color: "var(--muted-foreground)",   padding: "2px 10px", fontSize: 12, fontWeight: 500 },
  baixa: { borderRadius: 20, background: "var(--secondary)",   color: "var(--muted-foreground)",   padding: "2px 10px", fontSize: 12, fontWeight: 500 },
};

type Props = {
  items: MaintenanceItem[];
  rooms: Array<{ id: string; name: string }>;
  members: Array<{ user_id: string; full_name: string | null }>;
  appliances?: Array<{ id: string; name: string }>;
  initialApplianceId?: string | null;
};

export function MaintenanceList({ items, rooms, members, appliances, initialApplianceId }: Props) {
  const [celebrationItemId, setCelebrationItemId] = useState<string | null>(null);
  const [filterRoomId, setFilterRoomId] = useState<string | null>(null);

  const allOpen = items.filter(
    (i) => i.status === "pendente" || i.status === "em_andamento",
  );
  const allHistory = items.filter(
    (i) => i.status === "concluido" || i.status === "cancelado",
  );

  const open = filterRoomId ? allOpen.filter((i) => i.room_id === filterRoomId) : allOpen;
  const history = filterRoomId ? allHistory.filter((i) => i.room_id === filterRoomId) : allHistory;

  const roomsWithItems = rooms.filter((r) => items.some((i) => i.room_id === r.id));

  // "Precisa de atenção": pendente (nunca em_andamento), prioridade alta primeiro.
  const roomFiltered = filterRoomId ? items.filter((i) => i.room_id === filterRoomId) : items;
  const attentionItems = filterNeedsAttention(roomFiltered);

  // "Áreas da casa": contagem por tipo, qualquer status, respeitando o filtro de cômodo
  // (mesmo comportamento de "Precisa de atenção" e das seções "Em aberto"/"Histórico").
  const typeCounts = Object.keys(MAINTENANCE_TYPE_LABEL).map((type) => ({
    type: type as MaintenanceItem["type"],
    label: MAINTENANCE_TYPE_LABEL[type as MaintenanceItem["type"]],
    count: roomFiltered.filter((i) => i.type === type).length,
  }));

  function chipStyle(active: boolean): React.CSSProperties {
    return active
      ? { height: 32, borderRadius: 10, background: "var(--nav-active)", color: "var(--nav-active-ink)", border: "none", padding: "0 14px", fontSize: 13, fontWeight: 500 }
      : { height: 32, borderRadius: 10, background: "var(--secondary)", color: "var(--muted-foreground)", border: "none", padding: "0 14px", fontSize: 13, fontWeight: 500 };
  }

  return (
    <div className="space-y-8">
      <CelebrationOverlay
        show={celebrationItemId !== null}
        onDismiss={() => setCelebrationItemId(null)}
        title="Item concluído!"
        message="Registrado no histórico."
      />

      {/* Add form */}
      <section>
        <div className="rounded-xl border border-border bg-card p-4">
          <AddMaintenanceForm rooms={rooms} members={members} appliances={appliances} initialApplianceId={initialApplianceId} />
        </div>
      </section>

      {/* Room filter chips */}
      {roomsWithItems.length > 1 ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setFilterRoomId(null)} style={chipStyle(filterRoomId === null)}>Todos</button>
          {roomsWithItems.map((room) => (
            <button key={room.id} type="button" onClick={() => setFilterRoomId(filterRoomId === room.id ? null : room.id)} style={chipStyle(filterRoomId === room.id)}>
              {room.name}
            </button>
          ))}
        </div>
      ) : null}

      {/* Precisa de atenção — pendentes, prioridade alta primeiro */}
      {attentionItems.length > 0 ? (
        <section aria-labelledby="atencao-title">
          <h2 id="atencao-title" className="mb-3 text-base font-semibold">
            Precisa de atenção
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              ({attentionItems.length})
            </span>
          </h2>
          <div className="space-y-2">
            {attentionItems.map((item) => (
              <Link
                key={item.id}
                href={`/manutencao/${item.id}`}
                className="block rounded-xl border border-border bg-card p-4 transition-colors hover:border-foreground/20"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-medium leading-snug text-foreground">{item.title}</p>
                  <span style={PRIORITY_TAG_STYLE[item.priority]}>
                    {MAINTENANCE_PRIORITY_LABEL[item.priority]}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {[item.room?.name, format(parseISO(item.created_at), "d 'de' MMM", { locale: ptBR })]
                    .filter(Boolean)
                    .join(" · ")}
                  {item.assigned_name ? ` · ${item.assigned_name}` : ""}
                </p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Áreas da casa — contagem por tipo de manutenção */}
      <section aria-labelledby="areas-title">
        <h2 id="areas-title" className="mb-3 text-base font-semibold">
          Áreas da casa
        </h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {typeCounts.map(({ type, label, count }) => (
            <div
              key={type}
              className="rounded-xl border border-border bg-card p-3 text-center"
            >
              <p className="text-sm font-medium text-foreground">{label}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {count === 1 ? "1 item" : `${count} itens`}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Open items */}
      <section>
        <h2 className="mb-3 text-base font-semibold">
          Em aberto
          {open.length > 0 ? (
            <span className="ml-2 text-sm font-normal text-muted-foreground">
              ({open.length})
            </span>
          ) : null}
        </h2>

        {open.length === 0 ? (
          <EmptyState
            art="manutencao"
            title="Nenhum item em aberto"
            description="Adicione um problema ou serviço acima."
          />
        ) : (
          <div className="space-y-2">
            {open.map((item) => (
              <MaintenanceItemCard key={item.id} item={item} onCompleted={(id) => setCelebrationItemId(id)} />
            ))}
          </div>
        )}
      </section>

      {/* History — closed by default */}
      <section>
        <details>
          <summary className="mb-3 cursor-pointer select-none text-base font-semibold">
            Histórico
            {history.length > 0 ? (
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                ({history.length})
              </span>
            ) : null}
          </summary>

          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum item no histórico ainda.</p>
          ) : (
            <div className="space-y-2">
              {history.map((item) => (
                <MaintenanceItemCard key={item.id} item={item} onCompleted={(id) => setCelebrationItemId(id)} />
              ))}
            </div>
          )}
        </details>
      </section>
    </div>
  );
}
