/** Defeat → recovery/growth → re-challenge: parameter model (2026-12-11).
 *
 * The as-is arm uses the REAL reducer (playRun); the option variants are the
 * same real runs plus STATED model transforms (a growth multiplier, a rematch
 * pass bonus, extra growth-only runs). These are MODEL ESTIMATES, not
 * measurements — see docs/design/defeat-comeback/README.md for the assumptions
 * and a sensitivity row. Game source is unchanged; everything is a parameter.
 *
 * Pillar 3 (The Flatline): every option keeps materials/gear on death
 * (settleRun KEPT), so the death penalty is NOT lightened — `deathWeight` is 0
 * for all arms and no arm grants a respawn.
 */
import { EMPTY_LOADOUT, type EquipmentLoadout } from "../../src/core/state/loadout";
import { earnedMaterials } from "../../src/core/state/wallet";
import type { Mission } from "../../src/core/types";
import { craftBestAffordable, loadoutFrom, runOnce } from "./barrier_growth";

/** Mean headless run length (steps) — from the P1 500-seed sweep (~43.2). Used
 *  only to approximate "growth play time"; not part of the outcome. */
export const MEAN_STEPS_PER_RUN = 43.2;

export interface OptionParams {
  readonly id: string;
  readonly label: string;
  /** Materials harvested per growth step (1 = as-is). */
  readonly growthMult: number;
  /** Probability the re-challenge clears regardless of the fight (model). */
  readonly rematchBonus: number;
  /** Extra "growth-only" runs per cycle (training / crawl). Grind. */
  readonly growthOnlyRuns: number;
}

export const OPTIONS: readonly OptionParams[] = [
  { id: "as-is", label: "as-is: 재료 누적만", growthMult: 1, rematchBonus: 0, growthOnlyRuns: 0 },
  { id: "A", label: "A: 훈련/연습 계약(성장 반복 미션)", growthMult: 2, rematchBonus: 0, growthOnlyRuns: 1 },
  { id: "B", label: "B: 플랫라인 후 던전 크롤 성장", growthMult: 1.5, rematchBonus: 0, growthOnlyRuns: 1 },
  { id: "C", label: "C: 리매치 — 패배 ICE 기억", growthMult: 1, rematchBonus: 0.1, growthOnlyRuns: 0 },
  { id: "D", label: "D: 하이브리드 (A+C)", growthMult: 1.5, rematchBonus: 0.1, growthOnlyRuns: 1 },
];

export interface OptionReport {
  readonly id: string;
  readonly runsToClearMean: number;
  readonly runsToClearMedian: number;
  readonly runsToClearP90: number;
  readonly clearWithin1: number;
  readonly clearWithin3: number;
  readonly clearWithin5: number;
  readonly growthStepsMean: number;
  readonly grindRunsMean: number;
  /** Fraction of the run's materials lost on death/jack-out (Pillar 3). */
  readonly deathWeight: number;
}

function scale(counts: Readonly<Record<string, number>>, mult: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(counts)) out[k] = v * mult;
  return out;
}

/** Deterministic per-(seed,cycle) roll for the rematch bonus (no wall clock). */
function roll(seed: number, n: number, salt: number): number {
  let h = (seed ^ (n * 2654435761) ^ (salt * 40503)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function simulateOption(
  mission: Mission,
  seedBase: number,
  seeds: number,
  opt: OptionParams,
  kmax = 15,
): OptionReport {
  const seedMats = seedMaterials(mission);
  const runsToClear: number[] = [];
  let c1 = 0;
  let c3 = 0;
  let c5 = 0;
  let growthSteps = 0;
  let grindTotal = 0;
  for (let i = 0; i < seeds; i += 1) {
    const baseSeed = seedBase + i;
    const pool: Record<string, number> = {};
    let loadout: EquipmentLoadout = EMPTY_LOADOUT;
    let cleared = -1;
    let steps = 0;
    let grind = 0;
    for (let n = 1; n <= kmax; n += 1) {
      const bonusClear = n > 1 && roll(baseSeed, n, 7) < opt.rematchBonus;
      // The re-challenge is the SAME barrier: the same seed/fight, stronger gear.
      const r = runOnce(mission, baseSeed, loadout);
      steps += MEAN_STEPS_PER_RUN; // the re-challenge itself
      if (r.clear || bonusClear) {
        cleared = n;
        break;
      }
      // Growth: the run's earned materials, scaled, plus growth-only runs.
      const earned = scale(earnedMaterials(r.materials, seedMats), opt.growthMult);
      for (const [k, v] of Object.entries(earned)) pool[k] = (pool[k] ?? 0) + v;
      grind += opt.growthOnlyRuns;
      steps += opt.growthOnlyRuns * MEAN_STEPS_PER_RUN;
      loadout = loadoutFrom(craftBestAffordable(pool));
    }
    const final = cleared === -1 ? kmax : cleared;
    runsToClear.push(final);
    if (final <= 1) c1 += 1;
    if (final <= 3) c3 += 1;
    if (final <= 5) c5 += 1;
    growthSteps += steps;
    grindTotal += grind;
  }
  const sorted = [...runsToClear].sort((a, b) => a - b);
  const n = seeds;
  return {
    id: opt.id,
    runsToClearMean: runsToClear.reduce((a, b) => a + b, 0) / n,
    runsToClearMedian: sorted[Math.floor(n / 2)] ?? 0,
    runsToClearP90: sorted[Math.min(n - 1, Math.floor(n * 0.9))] ?? 0,
    clearWithin1: c1 / n,
    clearWithin3: c3 / n,
    clearWithin5: c5 / n,
    growthStepsMean: growthSteps / n,
    grindRunsMean: grindTotal / n,
    deathWeight: 0,
  };
}

function seedMaterials(mission: Mission): Readonly<Record<string, number>> {
  return (
    (mission as unknown as { rewards?: { materials?: Record<string, number> } }).rewards
      ?.materials ?? {}
  );
}
