/** Headless observation (P1, 2026-12-10).
 *
 * Maps a reducer `GameState` to the gamer's `Observation` so the evaluator can
 * reuse the gamer's log/stall/analyze metrics **unchanged** (same schema, same
 * `contextKey`, same `changed`). This mirrors `gamer/projection.ts`'s field
 * mapping, but reads the reducer state directly instead of the DOM — the one
 * difference the two surfaces have (there is no screen while headless).
 */
import type { Observation, StateProjection, ViewportSpec } from "../gamer/projection";
import type { GameAction } from "./reducer_brain";
import type { GameState } from "../../src/core/types";

/** The gamer's desktop viewport (the schema needs one; headless has no screen). */
export const HEADLESS_VIEWPORT: ViewportSpec = { name: "desktop", width: 1280, height: 720 };
/** Headless has one surface: a run. The gamer keeps its launch screen here. */
export const HEADLESS_SCREEN = "run";

export function observeHeadless(state: GameState): Observation {
  const st = state as unknown as {
    runPhase: string;
    phase: string;
    currentNodeIndex: number;
    selectedMatrixNodeIndex?: number | null;
    player: { hp: number; maxHp?: number; alarm: number; credits?: number };
    turnCount: number;
    deck: { id: string; cost?: number; tier?: number }[];
    iceRoster: { hp: number }[];
    matrix?: {
      nodes: { adjacent: number[]; iceIds?: string[]; isBoss?: boolean; isCrawlVault?: boolean }[];
    };
    message: string;
    cardRewardTaken?: string | null;
    encounterDecision?: { selectedVerb: string | null } | null;
    visitedNodes?: number[];
    clearedEncounterNodes?: number[];
    bypassedEncounterNodes?: number[];
    divedVaults?: number[];
    uniquePickDone?: boolean;
    mission?: { id?: string; grade_max?: number; grade?: number };
    endingChoice?: string | null;
  };
  const projection: StateProjection = {
    runPhase: st.runPhase,
    phase: st.phase,
    cur: st.currentNodeIndex,
    sel: st.selectedMatrixNodeIndex ?? null,
    hp: st.player.hp,
    maxHp: st.player.maxHp ?? st.player.hp,
    alarm: st.player.alarm,
    credits: st.player.credits ?? 0,
    turn: st.turnCount,
    deck: st.deck.map((p) => ({ id: p.id, cost: p.cost ?? 0, tier: p.tier ?? 1 })),
    ice: st.iceRoster.map((i) => i.hp),
    nodes: (st.matrix?.nodes ?? []).map((n) => ({
      adj: n.adjacent,
      ice: n.iceIds?.length ?? 0,
      boss: n.isBoss === true,
      vault: n.isCrawlVault === true,
    })),
    visited: st.visitedNodes ?? [],
    cleared: st.clearedEncounterNodes ?? [],
    bypassed: st.bypassedEncounterNodes ?? [],
    divedVaults: st.divedVaults ?? [],
    uniqueDone: st.uniquePickDone === true,
    msg: /^TRACE \d+\/\d+$/.test(st.message) ? "(trace)" : st.message,
    taken: st.cardRewardTaken ?? null,
    verb: st.encounterDecision?.selectedVerb ?? null,
    decision: st.encounterDecision != null,
    grade: st.mission?.grade_max ?? st.mission?.grade ?? 0,
    missionId: st.mission?.id ?? "?",
    ending: st.endingChoice ?? null,
  };
  return {
    screen: HEADLESS_SCREEN,
    state: projection,
    ui: { beat: false, runIntro: false, coldOpen: null, lootRowButtons: 0 },
    dungeon: null,
    missionSelect: null,
  };
}

/** A reducer action as the schema's `input.keys` label (the headless "key"). */
export function actionLabel(action: GameAction): string {
  switch (action.type) {
    case "use_program":
      return `use_program:${action.programId}`;
    case "select_program":
      return `select_program:${action.handIndex}`;
    default:
      return action.type;
  }
}
