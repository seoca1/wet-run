/** Run-to-run meta progression (owner-confirmed 2026-12-06).
 *
 * What a profile keeps BETWEEN runs, as opposed to inside one: the accumulated
 * faction standing and how many contracts it has finished. The ICE curve reads
 * the latter so the grid gets harder as the player completes contracts.
 *
 * **Why its own store and not the run save slot.** A run's slot is retired when
 * the run ends (ADR-0252), so anything kept there dies with the run. Meta
 * progression outlives it, so it lives under one key beside the other profile
 * records (`wetrun_last_run`, `wetrun_materials`) — the same shape.
 *
 * **Gear is NOT duplicated here.** Equipped gear already persists across runs
 * via `equipment_store` (`readEquippedIds`/`writeEquippedIds`, ADR-0329/0346)
 * and is applied at run start through the controller's `equipmentLoadout`. A
 * second copy would be a second source of truth. The run's `persistentProgress`
 * slice still carries the *view* (factions + contracts) for the ICE curve and
 * the between-contract screen.
 *
 * Reading is total: a missing or corrupt record degrades to a fresh profile.
 */
import type { FactionId, FactionScores } from "./faction_reputation";
import { DEFAULT_FACTION_SCORES } from "./faction_reputation";
import { safeGetJson, safeSetJson, type CoreStorage } from "../contract/storage";

export interface PersistentProgress {
  /** Accumulated faction standing. Never reset to zero between runs. */
  readonly factionScores: FactionScores;
  /** Contracts finished. Drives the ICE difficulty curve. */
  readonly contractsCompleted: number;
}

export const DEFAULT_PERSISTENT_PROGRESS: PersistentProgress = Object.freeze({
  factionScores: DEFAULT_FACTION_SCORES,
  contractsCompleted: 0,
});

/** Where the profile's meta progression lives between sessions. */
export const PERSISTENT_PROGRESS_KEY = "wetrun_progress";

/** The storage port the meta progression is read through.
 *
 * @deprecated Use `CoreStorage` from `core/contract/storage.ts` — this alias
 *   stays so existing importers keep working.
 */
export type ProgressStorage = CoreStorage;

const FACTION_IDS: ReadonlyArray<FactionId> = ["hosaka", "maas", "sense_net", "ta"];

function clampScore(v: unknown): number {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return 0;
  return Math.max(-100, Math.min(100, n));
}

/** The stored meta progression. Any unreadable value degrades to a fresh one. */
export function readPersistentProgress(
  storage: ProgressStorage | null | undefined,
): PersistentProgress {
  const parsed = safeGetJson(storage, PERSISTENT_PROGRESS_KEY);
  if (parsed === undefined || parsed === null || typeof parsed !== "object") {
    return DEFAULT_PERSISTENT_PROGRESS;
  }
  const obj = parsed as Record<string, unknown>;
  const scoresRaw =
    obj.factionScores !== null && typeof obj.factionScores === "object"
      ? (obj.factionScores as Record<string, unknown>)
      : {};
  const factionScores = {} as Record<FactionId, number>;
  for (const f of FACTION_IDS) factionScores[f] = clampScore(scoresRaw[f]);
  const contracts = Math.max(0, Math.floor(Number(obj.contractsCompleted) || 0));
  return { factionScores: Object.freeze(factionScores), contractsCompleted: contracts };
}

/** Persist the meta progression. Storage failure is silent (a convenience). */
export function writePersistentProgress(
  storage: ProgressStorage | null | undefined,
  progress: PersistentProgress,
): void {
  safeSetJson(storage, PERSISTENT_PROGRESS_KEY, {
    factionScores: progress.factionScores,
    contractsCompleted: Math.max(0, Math.floor(progress.contractsCompleted)),
  });
}

/** One ICE difficulty step per this many completed contracts. */
export const ICE_STEP_CONTRACTS = 3;
/** The curve's ceiling: +3 steps, so the grid never ramps without bound. */
export const ICE_STEP_CAP = 3;

/** The ICE difficulty step this profile has earned: +1 per `ICE_STEP_CONTRACTS`
 *  completed contracts, capped at `ICE_STEP_CAP`. 0 for a fresh profile. */
export function iceScalingBonus(progress: PersistentProgress): number {
  const contracts = Math.max(0, Math.floor(progress.contractsCompleted));
  return Math.min(ICE_STEP_CAP, Math.floor(contracts / ICE_STEP_CONTRACTS));
}

/** The progression after finishing one contract: standing is kept (already in
 *  the run's scores), and the completion count advances. */
export function noteContractCompleted(
  progress: PersistentProgress,
  runFactionScores: FactionScores,
): PersistentProgress {
  return {
    factionScores: runFactionScores,
    contractsCompleted: Math.max(0, Math.floor(progress.contractsCompleted)) + 1,
  };
}
