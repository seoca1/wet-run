/** ADR-0370: derive the dungeon HUD's run snapshot from the live run state.
 *
 * The crawler is standalone — it owns a `DungeonState` and nothing else — so
 * the values the portrait HUD shows beside the crawler's own numbers (the
 * equipped gear's defense and the hand size) are read from the run once, when
 * the crawl starts, and injected. Nothing here invents a number: both fields
 * already exist in the run.
 *
 * A title/legacy crawl has no run state, so `dungeonRunStats(null)` returns
 * `null` and the HUD keeps exactly the lines it shipped with before ADR-0370.
 */
import type { GameState } from "../types";
import { playerDefense } from "../combat/player_mitigation";
import type { DungeonRunStats } from "./dungeon_crawler_types";

/** Read the run's current defense + hand size, or `null` when there is no run. */
export function dungeonRunStats(state: GameState | null): DungeonRunStats | null {
  if (state === null) return null;
  return {
    defense: playerDefense(state).defense,
    hand: state.deck.length,
  };
}
