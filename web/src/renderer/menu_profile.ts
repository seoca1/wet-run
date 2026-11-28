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

/** The storage surface the profile needs. `localStorage` satisfies it. */
export interface MenuProfileStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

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

function totalMaterials(): number {
  const materials = readWalletMaterials();
  let total = 0;
  for (const count of Object.values(materials)) {
    if (Number.isFinite(count) && count > 0) total += count;
  }
  return total;
}

function unequippedGear(): number {
  const owned = ownedIds(readOwnedIds());
  if (owned.length === 0) return 0;
  const equipped = new Set(Object.values(readEquippedIds()));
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
    materials: totalMaterials(),
    unequippedGear: unequippedGear(),
    deadJockeys: 0,
    endingsSeen: last.outcome === "ending" ? 1 : 0,
    lastOutcome: last.outcome,
  };
}

/** True when the old server crawl is worth offering as a side job.
 *
 * The owner's direction: the crawl is a game option, not a title-menu row.
 * It is offered when there is no save to resume and the last run did not end
 * in a flatline — or when the hoard is empty and a crawl could restock it.
 */
export function menuCrawlOffer(profile: MenuProfile): boolean {
  if (profile.hasSave) return false;
  if (profile.runsFinished < 1) return false;
  // A finished run is a reason to offer the crawl only when the hoard cannot
  // pay for the next contract. A jack-out (no recorded outcome) is the other
  // case: the player left mid-run and the crawl is a cheap way back in.
  if (profile.lastOutcome === "none") return true;
  return profile.materials === 0;
}

/** The destination the menu should put the cursor on. */
export function recommendedDestination(profile: MenuProfile): MenuOption {
  if (profile.hasSave) return "continue";
  if (menuCrawlOffer(profile)) return "dungeon_crawl";
  return "new_run";
}
