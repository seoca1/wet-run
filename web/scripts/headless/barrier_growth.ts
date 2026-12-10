/** Barrier → growth → re-challenge (2026-12-11, Task B).
 *
 * Models the game's actual between-run growth: a run blocked at a grade earns
 * materials (`state.inventory.materials`), materials craft equipment via the
 * SHIPPED `recipes.json`, and crafted equipment is worn (`loadout`) on the
 * re-challenge. Growth is a heuristic pick (highest-tier affordable), not a
 * hand-picked answer path. The control re-runs with an EMPTY loadout.
 *
 * Read-only measurement: uses `playRun`; changes no game rule.
 */
import { BASE_CLOCK, ICE, PROGRAMS } from "./cases";
import { DEFAULT_ICE_LIMIT, mulberry32, playRun } from "../play_policy";
import { closestMission, sprawlMissions } from "./evaluate";
import { missionGradeOf } from "../../src/core/combat/ice_scaling";
import { earnedMaterials } from "../../src/core/state/wallet";
import { EMPTY_LOADOUT, equipOn, type EquipmentLoadout } from "../../src/core/state/loadout";
import { DEFAULT_EQUIPMENT } from "../../src/core/state/equipment_catalog";
import type { Equipment } from "../../src/core/state/equipment";
import type { Mission } from "../../src/core/types";
import recipesJson from "../../src/data/recipes.json" with { type: "json" };

interface RecipeRow {
  readonly item_id: string;
  readonly name: string;
  readonly tier_level: number;
  readonly materials: Readonly<Record<string, number>>;
}
const RECIPES = (recipesJson as unknown as { recipes: RecipeRow[] }).recipes;
const EQUIP_BY_ID = new Map(DEFAULT_EQUIPMENT.map((e) => [e.id, e]));

function affordable(pool: Record<string, number>, cost: Readonly<Record<string, number>>): boolean {
  return Object.entries(cost).every(([k, v]) => (pool[k] ?? 0) >= v);
}

/** The heuristic "spend materials on gear": greedily craft the highest-tier
 *  affordable recipe, up to `maxPieces`, reusing the SHIPPED recipe table. */
export function craftBestAffordable(
  materials: Readonly<Record<string, number>>,
  maxPieces = 3,
): Equipment[] {
  const pool: Record<string, number> = { ...materials };
  const out: Equipment[] = [];
  const byTier = [...RECIPES].sort((a, b) => b.tier_level - a.tier_level);
  for (let n = 0; n < maxPieces; n += 1) {
    const pick = byTier.find((r) => affordable(pool, r.materials));
    const gear = pick === undefined ? undefined : EQUIP_BY_ID.get(pick.item_id);
    if (pick === undefined || gear === undefined) break;
    for (const [k, v] of Object.entries(pick.materials)) pool[k] = (pool[k] ?? 0) - v;
    out.push(gear);
  }
  return out;
}

export function loadoutFrom(gear: readonly Equipment[]): EquipmentLoadout {
  let loadout = EMPTY_LOADOUT;
  for (const e of gear) loadout = equipOn(loadout, e).loadout;
  return loadout;
}

export interface RunOutcome {
  readonly clear: boolean;
  readonly materials: Readonly<Record<string, number>>;
}

export function runOnce(mission: Mission, seed: number, loadout: EquipmentLoadout): RunOutcome {
  const originalRandom = Math.random;
  const originalNow = Date.now;
  const clockRef = { now: BASE_CLOCK };
  try {
    Date.now = () => clockRef.now;
    Math.random = mulberry32(seed);
    const final = playRun(
      mission,
      ICE,
      PROGRAMS,
      clockRef,
      "novice",
      "first",
      "opening",
      "long",
      "value",
      0,
      0,
      0,
      "stim",
      0,
      DEFAULT_ICE_LIMIT,
      false,
      undefined,
      loadout,
    );
    const inv = (final as unknown as { inventory?: { materials?: Record<string, number> } })
      ?.inventory;
    return { clear: final?.runPhase === "ending", materials: inv?.materials ?? {} };
  } finally {
    Math.random = originalRandom;
    Date.now = originalNow;
  }
}

export interface BarrierReport {
  readonly grade: number;
  readonly seeds: number;
  readonly blockRate: number;
  readonly treatedPass: number;
  readonly controlPass: number;
  readonly finalClear: number;
  readonly grownSeeds: number;
  readonly meanGear: number;
  readonly earnedPerRun: Readonly<Record<string, number>>;
}

export function measureBarrier(cfg: {
  grade: number;
  seeds: number;
  seedBase: number;
  /** How many runs' materials seed the growth (the re-challenge is still one
   *  run at `blockSeed`). Default 1 = the single-run scenario. */
  accumulateRuns?: number;
}): BarrierReport {
  const mission = closestMission(sprawlMissions(), cfg.grade);
  const k = Math.max(1, cfg.accumulateRuns ?? 1);
  const seedMats =
    (mission as unknown as { rewards?: { materials?: Record<string, number> } }).rewards
      ?.materials ?? {};
  let block = 0;
  let treated = 0;
  let control = 0;
  let finalClear = 0;
  let grown = 0;
  let gearTotal = 0;
  const earnedSum: Record<string, number> = {};
  for (let i = 0; i < cfg.seeds; i += 1) {
    const seed = cfg.seedBase + i;
    const r1 = runOnce(mission, seed, EMPTY_LOADOUT);
    // Growth materials: this run, plus (accumulateRuns-1) more runs at spaced
    // seeds — models k runs of accumulation before the re-challenge.
    const earned: Record<string, number> = { ...earnedMaterials(r1.materials, seedMats) };
    for (let j = 1; j < k; j += 1) {
      const extra = earnedMaterials(
        runOnce(mission, seed + j * 100_000, EMPTY_LOADOUT).materials,
        seedMats,
      );
      for (const [m, v] of Object.entries(extra)) earned[m] = (earned[m] ?? 0) + v;
    }
    for (const [m, v] of Object.entries(earned)) earnedSum[m] = (earnedSum[m] ?? 0) + v;
    const gear = craftBestAffordable(earned);
    if (gear.length > 0) grown += 1;
    gearTotal += gear.length;
    const r2 = runOnce(mission, seed, loadoutFrom(gear));
    const r2c = runOnce(mission, seed, EMPTY_LOADOUT);
    if (!r1.clear) block += 1;
    if (r2.clear) treated += 1;
    if (r2c.clear) control += 1;
    if (r2.clear) finalClear += 1;
  }
  const n = cfg.seeds;
  const earnedPerRun: Record<string, number> = {};
  for (const [m, v] of Object.entries(earnedSum)) earnedPerRun[m] = v / n;
  return {
    grade: cfg.grade,
    seeds: n,
    blockRate: block / n,
    treatedPass: treated / n,
    controlPass: control / n,
    finalClear: finalClear / n,
    grownSeeds: grown,
    meanGear: gearTotal / n,
    earnedPerRun,
  };
}

export { missionGradeOf };
