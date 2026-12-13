/** Combat "jack out" confirmation (dispatch-26, 2026-12-13).
 *
 * ESC / Q (and the virtual pad's B) map to `jack_out`, which in combat ends the
 * run at once. One miskey should not flatline a run, so the controller asks
 * first: the first jack_out opens the prompt, ENTER confirms (the SAME death →
 * debrief path, unchanged), and jack_out again cancels back to the fight.
 *
 * Host-state only (a controller flag, not a `GameState` field), so the reducer
 * golden and the save format are untouched. Pillar 3 is intact — the prompt
 * gates the existing death path; it adds no revive and softens nothing.
 */
import type { GameAction } from "../types";

/** What the controller should do with a key while combat is live. */
export type QuitDecision =
  /** Open the confirmation prompt. */
  | "open"
  /** Close the prompt (cancel): the fight resumes unchanged. */
  | "cancel"
  /** Confirm: proceed to the existing jack-out death path. */
  | "confirm"
  /** The prompt is open — ignore this key (keep asking). */
  | "keep"
  /** Not the confirmation flow — hand the key to the normal pipeline. */
  | "pass";

export function combatQuitDecision(
  inCombat: boolean,
  confirming: boolean,
  action: GameAction["type"],
): QuitDecision {
  if (!inCombat) return "pass";
  if (action === "jack_out") return confirming ? "cancel" : "open";
  if (confirming) return action === "confirm" ? "confirm" : "keep";
  return "pass";
}
