/** The intermission's dungeon door (ADR-0366, batch B part 1).
 *
 * A finished mission is a choice point: go straight to the next leg, or dive the
 * old server. The dive is not a free menu row — it is a faction's door, so the
 * rule lives here as a pure function and the screen, the controller and the
 * tests all read one answer.
 *
 * **The gate.** Any faction at TRUSTED or better opens it. Measured, one
 * contract can push a single faction to 20 at best (`scripts/faction_reach_probe.ts`:
 * +10 per completed mission of that faction, -5 per ICE of that faction killed,
 * three legs), so TRUSTED is reachable inside one run while FRIENDLY (50) would
 * need the cross-run accumulation ADR-0364 added. The number itself is read from
 * `TIER_THRESHOLDS`, so the tier table stays the one source of it.
 *
 * **No screen when the door is shut.** An intermission holding a single option
 * is a keypress with no choice in it, so the controller skips the screen
 * entirely when the gate is not met — the same "destinations appear when
 * needed" rule the menu follows (ADR-0354).
 */
import type { FactionScores, ReputationTier } from "../state/faction_reputation";
import { TIER_THRESHOLDS } from "../state/faction_reputation";

/** The tier a faction must reach before the old server opens. */
export const DUNGEON_GATE_TIER: ReputationTier = "TRUSTED";

/** The score `DUNGEON_GATE_TIER` starts at, read from the tier table. */
export function dungeonGateScore(tier: ReputationTier = DUNGEON_GATE_TIER): number {
  return TIER_THRESHOLDS.find((entry) => entry.tier === tier)?.min ?? 0;
}

/** Does any faction's standing open the dungeon? Pure — no storage, no clock. */
export function dungeonGateMet(scores: FactionScores): boolean {
  const need = dungeonGateScore();
  return Object.values(scores).some((score) => Number.isFinite(score) && score >= need);
}

/** What the intermission offers, in the order the rows are drawn. */
export const INTERMISSION_CHOICES = ["next_mission", "dungeon"] as const;

export type IntermissionChoice = (typeof INTERMISSION_CHOICES)[number];

/** The rows the screen shows. The dungeon row exists only behind the gate. */
export function intermissionChoices(dungeonAvailable: boolean): ReadonlyArray<IntermissionChoice> {
  return dungeonAvailable ? INTERMISSION_CHOICES : ["next_mission"];
}
