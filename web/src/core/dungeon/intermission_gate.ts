/** The intermission's dungeon door (ADR-0366 batch B part 1; retuned ADR-0369).
 *
 * A finished mission is a choice point: go straight to the next leg, or dive the
 * old server. The dive is not a free menu row — it is earned, so the rule lives
 * here as a pure function and the screen, the controller and the tests all read
 * one answer.
 *
 * **The gate (ADR-0369).** A profile still early in its life — fewer than
 * `DUNGEON_FREE_CONTRACTS` contracts finished — always offers the dive: the
 * first intermissions are where the crawl is learned. Once past that, a faction
 * at `DUNGEON_FACTION_SCORE` or better opens it. `contractsCompleted` is the
 * profile's persistent count (ADR-0364, `wetrun_progress`), not a per-run value.
 *
 * **No screen when the door is shut.** An intermission holding a single option
 * is a keypress with no choice in it, so the controller skips the screen
 * entirely when the gate is not met — the same "destinations appear when
 * needed" rule the menu follows (ADR-0354).
 */
import type { FactionScores } from "../state/faction_reputation";

/** Contracts a profile may finish before the dungeon stops being free. Under
 *  this, the intermission always offers the dive (ADR-0369). */
export const DUNGEON_FREE_CONTRACTS = 2;

/** Standing that opens the dungeon once the free early contracts are spent.
 *  A raw score, not a tier boundary (TRUSTED is 20, NEUTRAL is -19). */
export const DUNGEON_FACTION_SCORE = 10;

/** Does this profile's standing open the dungeon? Pure — no storage, no clock.
 *  `contractsCompleted` is the profile's finished-contract count (ADR-0364). */
export function dungeonGateMet(scores: FactionScores, contractsCompleted: number): boolean {
  const done = Math.max(0, Math.floor(Number(contractsCompleted) || 0));
  if (done < DUNGEON_FREE_CONTRACTS) return true;
  return Object.values(scores).some(
    (score) => Number.isFinite(score) && score >= DUNGEON_FACTION_SCORE,
  );
}

/** What the intermission offers, in the order the rows are drawn. */
export const INTERMISSION_CHOICES = ["next_mission", "dungeon"] as const;

export type IntermissionChoice = (typeof INTERMISSION_CHOICES)[number];

/** The rows the screen shows. The dungeon row exists only behind the gate. */
export function intermissionChoices(dungeonAvailable: boolean): ReadonlyArray<IntermissionChoice> {
  return dungeonAvailable ? INTERMISSION_CHOICES : ["next_mission"];
}
