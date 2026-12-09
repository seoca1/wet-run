/** Semantic change and stall detection (ADR-0371).
 *
 * A key "did something" when the *structural* projection moves. The status
 * message is left out on purpose: the idle alarm rewrites its own TRACE line on
 * a wall clock, and two refusals can alternate ("Cost too high" / "Hand slot 6
 * is empty"), which made a frozen fight look alive in the soak. A redraw, a VFX
 * tick or a reworded refusal is not progress.
 *
 * Kept separate from `log.ts` so the brain (live counter) and the analyzer
 * (post-hoc intervals) share exactly one definition.
 */
import type { Observation } from "./projection";

/** The fields that mean "the run moved". Volatile message text and UI-only
 * overlays are excluded. JSON.stringify of a fixed-order array is the
 * comparison key, so two projections with the same meaning always agree. */
export function semanticSignature(obs: Observation): string {
  // The crawl moves the signature through its own position/depth/HP — without
  // this, every dungeon key looked dead (ADR-0371 stage 2a).
  const d = obs.dungeon;
  const dungeon =
    d === null
      ? null
      : [obs.screen, d.pos.x, d.pos.y, d.level, d.hp, d.maxHp, d.alarm, d.turn, d.over];
  // The mission list's cursor is a real move on the mission-select screen.
  const ms = obs.missionSelect ? [obs.missionSelect.selected] : null;
  if (obs.state === null) return JSON.stringify([obs.screen, null, dungeon, ms]);
  const st = obs.state;
  return JSON.stringify([
    obs.screen,
    st.runPhase,
    st.phase,
    st.cur,
    st.sel,
    st.hp,
    st.maxHp,
    st.alarm,
    st.credits,
    st.turn,
    st.deck.map((p) => [p.id, p.cost, p.tier]),
    st.ice,
    st.nodes.map((n) => [n.adj, n.ice, n.boss, n.vault]),
    st.visited,
    st.cleared,
    st.bypassed,
    st.taken,
    st.verb,
    st.decision,
    st.grade,
    st.missionId,
    st.ending,
    st.uniqueDone,
    dungeon,
    ms,
  ]);
}

/** Did the structural state move? Message-only changes are not progress. */
export function changed(before: Observation, after: Observation): boolean {
  return semanticSignature(before) !== semanticSignature(after);
}

export interface StallInterval {
  /** 0-based index of the first stalled step. */
  readonly start: number;
  /** 0-based index of the last stalled step (inclusive). */
  readonly end: number;
  readonly length: number;
}

/** Consecutive runs of `false` in a per-step change vector.
 *
 * The analyzer feeds this the `semantic_change` column; the brain uses its own
 * live counter because it cannot look ahead. `minLength` filters one-off
 * no-ops, which are normal (a rejected card, a refused move).
 */
export function findStallIntervals(
  changes: readonly boolean[],
  minLength = 3,
): StallInterval[] {
  const out: StallInterval[] = [];
  let start = -1;
  for (let i = 0; i < changes.length; i += 1) {
    if (!changes[i]) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      const length = i - start;
      if (length >= minLength) out.push({ start, end: i - 1, length });
      start = -1;
    }
  }
  if (start >= 0) {
    const length = changes.length - start;
    if (length >= minLength) {
      out.push({ start, end: changes.length - 1, length });
    }
  }
  return out;
}
