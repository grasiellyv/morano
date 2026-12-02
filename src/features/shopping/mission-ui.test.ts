import { describe, it, expect } from "vitest";
import { MISSIONS } from "@/features/shopping/schemas";
import { MISSION_TONE, MISSION_DOT, MISSION_ICON, MISSION_HINT } from "@/features/shopping/mission-ui";

describe("mission-ui", () => {
  it.each(MISSIONS)("%s tem tone, dot, icon e hint", (m) => {
    expect(MISSION_TONE[m]).toBeTruthy();
    expect(MISSION_DOT[m]).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(MISSION_ICON[m]).toBeTruthy();
    expect(MISSION_HINT[m]).toBeTruthy();
  });
});
