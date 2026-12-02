import type { Mission } from "@/features/shopping/schemas";
import { MISSION_DOT, MISSION_HINT } from "@/features/shopping/mission-ui";

export type MissionSummaryProps = {
  value: Mission | null;
  allLabel: string;       // texto do estado "Tudo", composto pelo chamador
  countForValue: number;  // "N pend." à direita quando filtrado
};

export function MissionSummary({ value, allLabel, countForValue }: MissionSummaryProps) {
  if (value === null) {
    return <p className="mission-summary">{allLabel}</p>;
  }
  return (
    <div className="mission-summary" style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <i className="dt" style={{ width: 6, height: 6, borderRadius: 3, background: MISSION_DOT[value] }} />
      <span style={{ flex: 1, minWidth: 0 }}>{MISSION_HINT[value]}</span>
      <span>{countForValue} pend.</span>
    </div>
  );
}
