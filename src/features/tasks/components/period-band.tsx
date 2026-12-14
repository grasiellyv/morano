"use client";

import { ChevronDown, ListFilter, Plus } from "lucide-react";
import { Gouache, type GouacheName } from "@/components/illustrations/gouache";
import { PERIOD_LABEL, type DayPeriod } from "@/features/tasks/rotina-format";

const BAND: Record<DayPeriod, { art: GouacheName; tone: string; hint: string }> = {
  manha: { art: "sol", tone: "var(--fog-butter)", hint: "até 12h" },
  tarde: { art: "nuvem", tone: "var(--fog-sky)", hint: "12h – 18h" },
  noite: { art: "lua", tone: "var(--fog-lilac)", hint: "depois das 18h" },
  livre: { art: "planta", tone: "var(--wash)", hint: "sem horário marcado" },
};

/** Bloco de um período do dia: ilustração, título, itens e "nova tarefa". */
export function PeriodBand({
  period,
  pending,
  collapsed,
  onToggle,
  onAdd,
  onFocus,
  children,
}: {
  period: DayPeriod;
  /** Quantos itens pendentes há no período. */
  pending: number;
  collapsed: boolean;
  onToggle: () => void;
  onAdd: () => void;
  /** "Ver só este período". */
  onFocus?: () => void;
  children: React.ReactNode;
}) {
  const band = BAND[period];
  const label = PERIOD_LABEL[period];
  const headingId = `periodo-${period}`;

  return (
    <section aria-labelledby={headingId} className="bandwrap" data-shut={collapsed ? "1" : "0"} style={{ background: band.tone }}>
      <div className="bandhead">
        <Gouache name={band.art} size={collapsed ? 32 : 44} />
        <div className="grow" style={{ minWidth: 0 }}>
          <h3 id={headingId} className="t">
            {label}
          </h3>
          <p className="tiny">{collapsed ? (pending ? "recolhido" : "tudo feito") : band.hint}</p>
        </div>
        {onFocus && !collapsed ? (
          <button type="button" className="bandfocus" onClick={onFocus} aria-label={`Ver só ${label}`} title="Ver só este período">
            <ListFilter size={13} aria-hidden />
          </button>
        ) : null}
        {collapsed && pending > 0 ? <span className="pill bandcount">{pending}</span> : null}
        <button
          type="button"
          className="bandchev"
          data-shut={collapsed ? "1" : "0"}
          onClick={onToggle}
          aria-expanded={!collapsed}
          aria-label={`${collapsed ? "Abrir" : "Recolher"} ${label}`}
        >
          <ChevronDown size={15} aria-hidden />
        </button>
      </div>
      {collapsed ? null : (
        <>
          {pending > 0 ? <ul className="bandlist">{children}</ul> : <p className="tiny bandempty">nada pendente aqui</p>}
          <button type="button" className="band-add" onClick={onAdd}>
            <Plus size={13} aria-hidden /> nova tarefa · {label.toLowerCase()}
          </button>
        </>
      )}
    </section>
  );
}
