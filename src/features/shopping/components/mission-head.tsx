import type { CSSProperties } from "react";
import type { Mission } from "@/features/shopping/schemas";
import { MISSION_LABELS } from "@/features/shopping/schemas";
import { MISSION_DOT } from "@/features/shopping/mission-ui";

export type MissionHeadProps = { mission: Mission; count: number };

export function MissionHead({ mission, count }: MissionHeadProps) {
  return (
    <div className="mhead">
      <i className="mhead-dot" style={{ "--dot": MISSION_DOT[mission] } as CSSProperties} />
      <span className="mhead-label">{MISSION_LABELS[mission]}</span>
      <i className="mhead-line" />
      <span className="mhead-count">{count}</span>
    </div>
  );
}
