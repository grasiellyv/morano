import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { parseISO } from "date-fns";
import { WEEKDAY_SHORT } from "@/features/tasks/rotina-format";

/** Tira da semana em pílulas: toca num dia para abrir; as setas trocam de semana. */
export function DayStrip({
  weekDates,
  selectedDate,
  currentDate,
  hrefForDay,
  prevHref,
  nextHref,
}: {
  weekDates: string[];
  selectedDate: string;
  currentDate: string;
  hrefForDay: (date: string) => string;
  prevHref: string;
  nextHref: string;
}) {
  return (
    <nav aria-label="Dias da semana" className="wk">
      <Link href={prevHref} aria-label="Semana anterior" className="wknav">
        <ChevronLeft size={16} aria-hidden />
      </Link>
      {weekDates.map((date) => {
        const d = parseISO(date);
        const weekday = WEEKDAY_SHORT[d.getDay()];
        const isToday = date === currentDate;
        return (
          <Link
            key={date}
            href={hrefForDay(date)}
            aria-label={`${weekday}, ${d.getDate()}${isToday ? " (hoje)" : ""}`}
            aria-current={date === selectedDate ? "date" : undefined}
            className="wkd"
            data-on={date === selectedDate ? "1" : "0"}
            data-today={isToday ? "1" : "0"}
          >
            <span aria-hidden>{weekday}</span>
            <b aria-hidden>{d.getDate()}</b>
          </Link>
        );
      })}
      <Link href={nextHref} aria-label="Próxima semana" className="wknav">
        <ChevronRight size={16} aria-hidden />
      </Link>
    </nav>
  );
}
