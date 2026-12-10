import type { Event } from "@/features/events/queries";
import { formatTime } from "@/features/tasks/rotina-format";

const TYPE_LABELS: Record<Event["event_type"], string> = {
  aniversario: "Aniversário",
  viagem: "Viagem",
  jantar: "Jantar",
  consulta_medica: "Consulta",
  visita: "Visita",
  manutencao: "Manutenção",
  feriado: "Feriado",
  outros: "Outros",
};

type Tone = "rose" | "butter" | "sky" | "peach" | "wash";

const TYPE_TONES: Record<Event["event_type"], Tone> = {
  aniversario: "rose",
  jantar: "butter",
  visita: "butter",
  viagem: "sky",
  consulta_medica: "sky",
  manutencao: "peach",
  feriado: "wash",
  outros: "wash",
};

type Props = {
  event: Event;
  compact?: boolean;
  /** Mostra o selo "Evento" (para não confundir com tarefas na visão da semana). */
  showKindTag?: boolean;
};

export function EventChip({ event, compact = false, showKindTag = false }: Props) {
  const tone = TYPE_TONES[event.event_type];
  const label = TYPE_LABELS[event.event_type];
  const time = formatTime(event.start_time);

  if (compact) {
    return (
      <div className={`ev-chip-compact ev-chip ev-tone-${tone}`} title={`${label}: ${event.title}`}>
        {event.title}
      </div>
    );
  }

  return (
    <div className={`ev-chip ev-tone-${tone}`}>
      {showKindTag ? <span className="ev-chip-tag">Evento</span> : null}
      <span className="ev-chip-kind">{label}</span>
      <span className="ev-chip-title">{event.title}</span>
      {time ? <span className="ev-chip-time">{time}</span> : null}
    </div>
  );
}
