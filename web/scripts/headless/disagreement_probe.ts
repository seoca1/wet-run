/** P3.2 pre-investigation (2026-12-10): decompose the 2.9% disagreement.
 *
 * Board: at each board step where the two policy expressions disagree, compare
 * the TARGET node each aims at — the gamer's `nearestVault`/`nearestEncounter`
 * vs the headless's `objective`/`routePolicy` — and classify same vs different.
 *
 * Loot: at each loot step where the gamer presses a slot, apply that press and
 * check whether it changed the state, split by terminal node (the dispatch's
 * "is the gamer's 1/4 a no-op at terminal nodes?").
 *
 * Read-only: `applyAction` runs on the current state and the result is only
 * compared (never used); nothing here changes a policy.
 */
import {
  actionContext,
  nearestEncounter,
  nearestVault,
  policyKey,
} from "../gamer/brain";
import { observeHeadless } from "./observe";
import { KEYBOARD_MAPPING } from "../../src/core/types";
import { applyAction } from "../../src/core/state/state";
import { isTerminalNode } from "../../src/core/state/run_end";
import type { GameAction, GameState } from "../../src/core/types";
import { BASE_CLOCK, ICE, PROGRAMS } from "./cases";
import {
  DEFAULT_ICE_LIMIT,
  MAX_STEPS,
  initialRunState,
  mulberry32,
  objective,
  policyBrain,
} from "../play_policy";
import { runReducer } from "./reducer_brain";
import { closestMission, sprawlMissions } from "./evaluate";
import { missionGradeOf } from "../../src/core/combat/ice_scaling";

const ROUTE = "long" as const;

function gamerActionFor(obs: ReturnType<typeof observeHeadless>): GameAction | null {
  const key = policyKey(obs, undefined, "value", false);
  return key === null ? null : (KEYBOARD_MAPPING[key] ?? null);
}

/** A canonical token so the key-level and action-level choices compare. */
function norm(action: GameAction, state: GameState): string {
  if (action.type === "use_program") {
    const deck = (state as unknown as { deck?: { id: string }[] }).deck ?? [];
    const idx = deck.findIndex((p) => p.id === action.programId);
    return idx >= 0 ? `program:${idx + 1}` : `program:${action.programId}`;
  }
  if (action.type === "select_program") return `program:${action.handIndex}`;
  return action.type;
}

type Proj = NonNullable<ReturnType<typeof observeHeadless>["state"]>;

/** The kind of node a target index names, for the same/different breakdown. */
function targetKind(st: Proj, node: number | null): string {
  if (node === null) return "none";
  const n = st.nodes[node];
  if (n === undefined) return "invalid";
  if (n.vault && !st.divedVaults.includes(node)) return "vault";
  if (n.boss) return "boss";
  if (n.ice > 0) return "ice";
  return "plain";
}

export interface ProbeReport {
  readonly boardSteps: number;
  readonly boardAgree: number;
  readonly boardDisagree: number;
  readonly boardSameTarget: number;
  readonly boardDiffTarget: number;
  readonly boardPairs: ReadonlyArray<{ pair: string; count: number }>;
  /** Loot steps where the gamer presses a slot (select_program). */
  readonly lootGamerSlots: number;
  readonly lootNonTerminal: { total: number; changed: number };
  readonly lootTerminal: { total: number; changed: number };
  /** Loot disagreements (headless confirm vs gamer slot). */
  readonly lootDisagree: number;
  readonly lootDisagreeTerminal: number;
}

export function measureDisagreement(cfg: {
  seeds: number;
  seedBase: number;
  grades: readonly number[];
}): ProbeReport {
  const missions = sprawlMissions();
  let boardSteps = 0;
  let boardAgree = 0;
  let boardDisagree = 0;
  let boardSameTarget = 0;
  let boardDiffTarget = 0;
  const pairMap = new Map<string, number>();
  let lootGamerSlots = 0;
  const lootNon = { total: 0, changed: 0 };
  const lootTer = { total: 0, changed: 0 };
  let lootDisagree = 0;
  let lootDisagreeTerminal = 0;

  for (const g of cfg.grades) {
    const mission = closestMission(missions, g);
    for (let i = 0; i < cfg.seeds; i += 1) {
      const brain = policyBrain({
        catalog: ICE,
        cardPolicy: "first",
        routePolicy: ROUTE,
        lootPolicy: "value",
        iceLimit: DEFAULT_ICE_LIMIT,
        grade: missionGradeOf(mission),
      });
      const originalRandom = Math.random;
      const originalNow = Date.now;
      const clockRef = { now: BASE_CLOCK };
      try {
        Date.now = () => clockRef.now;
        Math.random = mulberry32(cfg.seedBase + i);
        const start = initialRunState(mission, ICE, PROGRAMS, "novice", "opening");
        if (start === null) continue;
        runReducer(start, brain, clockRef, MAX_STEPS, {
          onStep: ({ before, actions }) => {
            const headlessFirst = actions[0];
            if (headlessFirst === undefined) return;
            const obs = observeHeadless(before);
            const ctx = actionContext(obs);
            const gamer = gamerActionFor(obs);
            if (gamer === null) return;
            const h = norm(headlessFirst, before);
            const gm = norm(gamer, before);

            if (ctx === "board") {
              boardSteps += 1;
              if (h === gm) {
                boardAgree += 1;
                return;
              }
              boardDisagree += 1;
              const st = obs.state as Proj;
              const headlessTarget = objective(before, ROUTE, ICE, DEFAULT_ICE_LIMIT);
              const gamerTarget = nearestVault(st) ?? nearestEncounter(st);
              if (headlessTarget === gamerTarget) boardSameTarget += 1;
              else boardDiffTarget += 1;
              const pair = `headless=${targetKind(st, headlessTarget)} · gamer=${targetKind(
                st,
                gamerTarget,
              )}${headlessTarget === gamerTarget ? " (same node)" : ""}`;
              pairMap.set(pair, (pairMap.get(pair) ?? 0) + 1);
              return;
            }

            if (ctx === "loot" && gamer.type === "select_program") {
              lootGamerSlots += 1;
              const terminal = isTerminalNode(before);
              const changed = applyAction(before, gamer) !== before;
              const bucket = terminal ? lootTer : lootNon;
              bucket.total += 1;
              if (changed) bucket.changed += 1;
              if (h === "confirm") {
                lootDisagree += 1;
                if (terminal) lootDisagreeTerminal += 1;
              }
            }
          },
        });
      } finally {
        Math.random = originalRandom;
        Date.now = originalNow;
      }
    }
  }

  return {
    boardSteps,
    boardAgree,
    boardDisagree,
    boardSameTarget,
    boardDiffTarget,
    boardPairs: [...pairMap.entries()]
      .map(([pair, count]) => ({ pair, count }))
      .sort((a, b) => b.count - a.count),
    lootGamerSlots,
    lootNonTerminal: lootNon,
    lootTerminal: lootTer,
    lootDisagree,
    lootDisagreeTerminal,
  };
}
