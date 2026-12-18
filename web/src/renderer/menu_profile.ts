/** What the title menu knows about the player (ADR-0315, extended 2026-11-28).
 *
 * The old reveal was four booleans. That was enough to hide a row, but not to
 * answer "does this destination have anything to offer right now?" — the
 * question conditional exposure asks. This module reads one profile snapshot
 * from storage and the save caches, and keeps the *decisions* pure so the
 * renderer and the controller can share them without a DOM.
 *
 * The profile is presentation state. Nothing here writes a save, and a
 * corrupt/missing value degrades to a fresh profile rather than throwing.
 */
import type { MenuOption } from "./menu_registry";
import { readLastRun, type LastRunOutcome } from "../core/state/last_run";
import { isTutorialCompleted, runsFinished } from "../core/state/onboarding";
import { readWalletMaterials } from "../core/state/wallet";
import { ownedIds, readOwnedIds } from "../core/state/owned_equipment";
import { readEquippedIds } from "../core/state/equipment_store";
import type { CoreStorage } from "../core/contract/storage";

/** The storage surface the profile needs. `localStorage` satisfies it. */
export type MenuProfileStorage = CoreStorage;

export interface MenuProfileSaveMeta {
  readonly missionId: string;
  readonly turnCount: number;
  readonly savedAt: string;
}

export interface MenuProfile {
  /** A save exists, so CONTINUE has somewhere to go. */
  readonly hasSave: boolean;
  readonly saveMeta: MenuProfileSaveMeta | null;
  /** Far Grid is unlocked (Arc 1 cleared). */
  readonly farGridUnlocked: boolean;
  /** Runs finished at least once (deaths and endings both count). */
  readonly runsFinished: number;
  readonly tutorialCompleted: boolean;
  /** Total materials in the hoard. */
  readonly materials: number;
  /** Owned gear that is not currently equipped. */
  readonly unequippedGear: number;
  /** Deceased jockeys on record. 0 until the HALL is implemented. */
  readonly deadJockeys: number;
  /** Distinct endings reached. 0 until the archive is implemented. */
  readonly endingsSeen: number;
  /** How the last finished run ended. */
  readonly lastOutcome: LastRunOutcome;
}

function totalMaterials(storage: CoreStorage | null | undefined): number {
  const materials = readWalletMaterials(storage);
  let total = 0;
  for (const count of Object.values(materials)) {
    if (Number.isFinite(count) && count > 0) total += count;
  }
  return total;
}

function unequippedGear(storage: CoreStorage | null | undefined): number {
  const owned = ownedIds(readOwnedIds(storage));
  if (owned.length === 0) return 0;
  const equipped = new Set(Object.values(readEquippedIds(storage)));
  let count = 0;
  for (const id of owned) {
    if (!equipped.has(id)) count += 1;
  }
  return count;
}

/** Read the menu profile. Missing storage returns a fresh, safe profile. */
export function readMenuProfile(
  storage: MenuProfileStorage | null | undefined,
  hasSave: boolean,
  saveMeta: MenuProfileSaveMeta | null,
  farGridUnlocked: boolean,
): MenuProfile {
  const last = readLastRun(storage);
  return {
    hasSave,
    saveMeta,
    farGridUnlocked,
    runsFinished: runsFinished(storage),
    tutorialCompleted: isTutorialCompleted(storage),
    materials: totalMaterials(storage),
    unequippedGear: unequippedGear(storage),
    deadJockeys: 0,
    endingsSeen: last.outcome === "ending" ? 1 : 0,
    lastOutcome: last.outcome,
  };
}

/** The destination the menu should put the cursor on. */
export function recommendedDestination(profile: MenuProfile): MenuOption {
  if (profile.hasSave) return "continue";
  return "new_run";
}
