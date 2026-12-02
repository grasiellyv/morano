import type { CSSProperties } from "react";
import type { Mission } from "@/features/shopping/schemas";
import { MISSION_DOT, MISSION_HINT } from "@/features/shopping/mission-ui";

export type MissionSummaryProps = {
  value: Mission | null;
  allLabel: string;       // texto do estado "Tudo", composto pelo chamador
  countForValue: number;  // "N pend." à direita quando filtrado
};

export function MissionSummary({ value, allLabel, countForValue }: MissionSummaryProps) {
  if (value === null) {
    return <p className="msum-all">{allLabel}</p>;
  }
  return (
    <div className="msum">
      <i className="msum-dot" style={{ "--dot": MISSION_DOT[value] } as CSSProperties} />
      <b className="msum-hint">{MISSION_HINT[value]}</b>
      <span className="msum-count">{countForValue} pend.</span>
    </div>
  );
}
