import { MISSIONS, MISSION_LABELS, type Mission } from "@/features/shopping/schemas";
import { MISSION_DOT } from "@/features/shopping/mission-ui";

export type MissionFilterProps = {
  counts: Record<Mission, number>; // contagem por missão, para o badge do chip
  totalCount: number;              // contagem do chip "Tudo"
  value: Mission | null;           // null = "Tudo"
  onChange: (value: Mission | null) => void;
};

export function MissionFilter({ counts, totalCount, value, onChange }: MissionFilterProps) {
  return (
    <div role="group" aria-label="Filtrar por missão" style={{ display: "flex", gap: 6, overflowX: "auto" }}>
      <button
        type="button"
        className="mchip"
        data-on={value === null ? "1" : "0"}
        aria-pressed={value === null}
        onClick={() => onChange(null)}
      >
        Tudo <span>{totalCount}</span>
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
            onClick={() => onChange(on ? null : m)}
          >
            <i className="dt" style={{ background: MISSION_DOT[m] }} />
            {MISSION_LABELS[m]} <span>{counts[m]}</span>
          </button>
        );
      })}
    </div>
  );
}
