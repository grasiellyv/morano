import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { MAINTENANCE_EVENT_LABEL } from "@/features/manutencao/labels";
import type { MaintenanceEventRow } from "@/features/manutencao/queries";

type Props = {
  events: MaintenanceEventRow[];
};

/**
 * Lista numerada da trilha de eventos de uma ocorrência de manutenção, mais
 * antigo primeiro (ordem já vem de `getMaintenanceEvents`).
 */
export function MaintenanceTimeline({ events }: Props) {
  if (events.length === 0) {
    return <p className="text-sm text-muted-foreground">Nenhum evento registrado ainda.</p>;
  }

  return (
    <ol className="space-y-3">
      {events.map((event, index) => {
        const { title, meta } = MAINTENANCE_EVENT_LABEL(event.type, event.detail);
        const when = format(parseISO(event.created_at), "d 'de' MMM 'às' HH:mm", { locale: ptBR });
        return (
          <li key={event.id} className="flex gap-2.5">
            <span aria-hidden className="shrink-0 text-sm font-medium text-muted-foreground" style={{ width: 20 }}>
              {index + 1}.
            </span>
            <div className="min-w-0 flex-1">
              <p style={{ fontSize: 14, fontWeight: 600 }}>{title}</p>
              {meta ? <p className="text-sm text-muted-foreground">{meta}</p> : null}
              <p className="mt-0.5 text-xs text-muted-foreground">
                {when}
                {event.actor_name ? ` · ${event.actor_name}` : ""}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
