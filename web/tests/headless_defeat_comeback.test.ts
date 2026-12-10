/** Defeat → comeback model (2026-12-11). Determinism + Pillar 3 invariants. */
import { describe, it, expect } from "vitest";
import { OPTIONS, simulateOption, type OptionParams } from "../scripts/headless/defeat_comeback";
import { closestMission, sprawlMissions } from "../scripts/headless/evaluate";

describe("defeat-comeback model (Task: design proposal)", () => {
  const mission = closestMission(sprawlMissions(), 5);

  it("is deterministic for the same seed set", () => {
    const a = simulateOption(mission, 20_261_206, 4, OPTIONS[0]!);
    const b = simulateOption(mission, 20_261_206, 4, OPTIONS[0]!);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("keeps Pillar 3: no arm loses materials on death (deathWeight 0)", () => {
    for (const opt of OPTIONS) {
      const r = simulateOption(mission, 20_261_206, 3, opt);
      expect(r.deathWeight).toBe(0);
    }
  });

  it("the growth-only arms add grind runs and the rematch arm can clear earlier", () => {
    const asis = simulateOption(mission, 20_261_206, 12, OPTIONS[0]!);
    const train = simulateOption(mission, 20_261_206, 12, OPTIONS[1]!); // A: growth-only runs
    expect(train.grindRunsMean).toBeGreaterThan(asis.grindRunsMean);
    // C1 (rematch) never adds grind, and clears at least as fast on average.
    const rematch: OptionParams = {
      id: "C",
      label: "",
      growthMult: 1,
      rematchBonus: 0.1,
      growthOnlyRuns: 0,
    };
    const c = simulateOption(mission, 20_261_206, 12, rematch);
    expect(c.grindRunsMean).toBe(0);
    expect(c.runsToClearMean).toBeLessThanOrEqual(asis.runsToClearMean);
  });
});
