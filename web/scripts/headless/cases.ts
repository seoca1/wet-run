/** Run-level parity cases for the reducer P0 spike (2026-12-10).
 *
 * The balance golden is *combat-level* (`simulateCombat`), so it does NOT guard
 * `play_policy.playRun`. These cases are the run-level reference: they record a
 * deterministic signature of `playRun`'s final state, so the refactor that moves
 * the step loop into `headless/reducer_brain.ts` can be proven byte-identical
 * (and the reducer-brain adapter can be proven to reproduce it).
 *
 * Imports only `playRun`/`mulberry32`, so it runs against the original policy
 * too (the golden is generated before the refactor).
 */
import { loadIceCatalog, loadMissionsCatalog, loadProgramsCatalog } from "../../src/core/data_loaders";
import { missionGradeOf } from "../../src/core/combat/ice_scaling";
import type { GameState, Mission } from "../../src/core/types";
import {
  mulberry32,
  playRun,
  type CardPolicy,
  type LootPolicy,
  type RoutePolicy,
} from "../play_policy";
import iceJson from "../../src/data/ice_types.json" with { type: "json" };
import missionsJson from "../../src/data/missions.json" with { type: "json" };
import programsJson from "../../src/data/programs.json" with { type: "json" };

export const ICE = loadIceCatalog(iceJson);
export const PROGRAMS = loadProgramsCatalog(programsJson);
export const MISSIONS = loadMissionsCatalog(missionsJson) as unknown as Record<string, Mission>;

/** The clock `playRun` assumes (mission_survival's base). */
export const BASE_CLOCK = 1_700_000_000_000;

export interface Case {
  readonly id: string;
  readonly missionId: string;
  readonly seed: number;
  readonly card: CardPolicy;
  readonly route: RoutePolicy;
  readonly loot: LootPolicy;
}

const MISSION_IDS = Object.keys(MISSIONS);
// Spread across the catalog (its order is grade-ordered, so this covers g1..g6).
const PICK = [0, 9, 18, 27, 36, 45].map((i) => MISSION_IDS[i]).filter((id): id is string => id !== undefined);
const SEEDS = [20261206, 20261207, 20261208];
const POLICIES: ReadonlyArray<Pick<Case, "card" | "route" | "loot">> = [
  { card: "first", route: "long", loot: "card" },
  { card: "best", route: "long", loot: "value" },
  { card: "first", route: "short", loot: "smart" },
  { card: "first", route: "picky", loot: "repair" },
  { card: "first", route: "blind", loot: "valuecard" },
  { card: "best", route: "intel", loot: "valueunique" },
];

export const CASES: readonly Case[] = PICK.flatMap((missionId, mi) =>
  SEEDS.map((seed, si) => ({
    id: `${missionId}#s${seed}`,
    missionId,
    seed,
    ...POLICIES[(mi * SEEDS.length + si) % POLICIES.length]!,
  })),
);

/** `playRun` with the same seeded `Math.random`/clock the sweeps use. */
export function runCase(c: Case): GameState | null {
  const mission = MISSIONS[c.missionId]!;
  const originalRandom = Math.random;
  const originalNow = Date.now;
  const clockRef = { now: BASE_CLOCK };
  try {
    Date.now = () => clockRef.now;
    Math.random = mulberry32(c.seed);
    return playRun(mission, ICE, PROGRAMS, clockRef, "novice", c.card, "opening", c.route, c.loot);
  } finally {
    Math.random = originalRandom;
    Date.now = originalNow;
  }
}

/** FNV-1a hash of the final state, hex — a stable signature for the golden. */
export function signatureOf(state: GameState | null): string {
  if (state === null) return "null";
  const text = JSON.stringify(state);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** Grade of a case's mission (for the brain adapter's `worthRepairing`). */
export function caseGrade(c: Case): number {
  return missionGradeOf(MISSIONS[c.missionId]!);
}
