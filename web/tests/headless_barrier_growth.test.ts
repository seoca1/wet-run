/** Task B — barrier → growth → re-challenge (2026-12-11). */
import { describe, it, expect } from "vitest";
import { craftBestAffordable, loadoutFrom, measureBarrier } from "../scripts/headless/barrier_growth";

describe("barrier growth (Task B)", () => {
  it("crafts the highest-tier affordable recipe, and nothing when broke", () => {
    expect(craftBestAffordable({})).toEqual([]);
    const gear = craftBestAffordable({ data_fragment: 100, ice_shard: 100, construct_shard: 100 });
    expect(gear.length).toBeGreaterThan(0);
    expect(gear.every((e) => typeof e.id === "string" && typeof e.slot === "string")).toBe(true);
    expect(Object.keys(loadoutFrom(gear).equipment).length).toBeGreaterThan(0);
  });

  it("is deterministic and the control equals the no-growth run", () => {
    const a = measureBarrier({ grade: 4, seeds: 5, seedBase: 20_261_206 });
    const b = measureBarrier({ grade: 4, seeds: 5, seedBase: 20_261_206 });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    // The control re-runs with an empty loadout → it clears exactly when run 1 did.
    expect(a.controlPass).toBeCloseTo(1 - a.blockRate, 10);
    expect(a.seeds).toBe(5);
  });
});
