import type { CSSProperties } from "react";
import { MISSIONS, MISSION_LABELS, type Mission } from "@/features/shopping/schemas";
import { MISSION_DOT } from "@/features/shopping/mission-ui";

export type MissionFilterProps = {
  counts: Record<Mission, number>; // contagem por missão, para o badge do chip
  totalCount: number;              // contagem do chip "Tudo"
  value: Mission | null;           // null = "Tudo"
  onChange: (value: Mission | null) => void;
};

// Cor da missão vai por custom property: o CSS (.mchip .dt) lê --dot e o estado ativo sobrescreve.
const dotVar = (m: Mission) => ({ "--dot": MISSION_DOT[m] }) as CSSProperties;

export function MissionFilter({ counts, totalCount, value, onChange }: MissionFilterProps) {
  return (
    <div role="group" aria-label="Filtrar por missão" className="mfilter">
      <button
        type="button"
        className="mchip"
        data-on={value === null ? "1" : "0"}
        aria-pressed={value === null}
        onClick={() => onChange(null)}
      >
        Tudo <b className="mcnt">{totalCount}</b>
      </button>
      {MISSIONS.map(m => {
        const on = value === m;
        return (
          <button
            key={m}
            type="button"
            className="mchip"
            data-on={on ? "1" : "0"}
            aria-pressed={on}
            style={dotVar(m)}
            onClick={() => onChange(on ? null : m)}
          >
            <i className="dt" />
            {MISSION_LABELS[m]} <b className="mcnt">{counts[m]}</b>
          </button>
        );
      })}
    </div>
  );
}
