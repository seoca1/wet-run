/** Policy-expression agreement (P3 spike, 2026-12-10).
 *
 * The headless reducer drives `play_policy.policyBrain` (action-level, on a
 * `GameState`); the browser gamer drives `gamer/brain.ts policyKey` (key-level,
 * on an `Observation`). This measures how often, **at the same state**, the two
 * expressions choose the same action — the number P3 needs before deciding
 * whether unifying them is worth it.
 *
 * Method: drive one headless run with `policyBrain`; at each step, observe the
 * state the way the gamer would (`observeHeadless`) and ask `policyKey` what it
 * would press, then map that key through the game's OWN `KEYBOARD_MAPPING` to a
 * `GameAction`. Compare the headless step's first action to the gamer's action.
 * Read-only: nothing here changes any policy.
 */
import { policyKey } from "../gamer/brain";
import { actionContext } from "../policy_context";
import { observeHeadless } from "./observe";
import { KEYBOARD_MAPPING } from "../../src/core/types";
import type { GameAction, GameState } from "../../src/core/types";
import { BASE_CLOCK, ICE, PROGRAMS } from "./cases";
import {
  DEFAULT_ICE_LIMIT,
  MAX_STEPS,
  initialRunState,
  mulberry32,
  policyBrain,
} from "../play_policy";
import { runReducer } from "./reducer_brain";
import { closestMission, sprawlMissions, type Policies } from "./evaluate";
import { missionGradeOf } from "../../src/core/combat/ice_scaling";

/** A canonical token for a `GameAction` so the key-level and action-level
 *  expressions are comparable. `use_program{id}` and `select_program{slot}` both
 *  become `program:<slot>` — the same choice in two spellings (combat). */
export function normalizeAction(state: GameState, action: GameAction): string {
  switch (action.type) {
    case "use_program": {
      const deck = (state as unknown as { deck?: { id: string }[] }).deck ?? [];
      const idx = deck.findIndex((p) => p.id === action.programId);
      return idx >= 0 ? `program:${idx + 1}` : `program:${action.programId}`;
    }
    case "select_program":
      return `program:${action.handIndex}`;
    default:
      return action.type;
  }
}

/** The action the gamer's heuristic would produce at `obs`, via the game's own
 *  key map, or null when the policy has no opinion. */
export function gamerActionFor(
  obs: ReturnType<typeof observeHeadless>,
): GameAction | null {
  const key = policyKey(obs, undefined, "value", false);
  if (key === null) return null;
  return KEYBOARD_MAPPING[key] ?? null;
}

export interface Disagreement {
  readonly context: string;
  readonly headless: string;
  readonly gamer: string;
  count: number;
}

export interface AgreementReport {
  readonly steps: number;
  readonly agree: number;
  readonly rate: number;
  /** Steps where the gamer policy had no opinion (null key). */
  readonly gamerSilent: number;
  readonly byContext: Readonly<Record<string, { agree: number; total: number }>>;
  readonly topDisagreements: readonly Disagreement[];
}

export interface AgreementConfig {
  readonly seeds: number;
  readonly seedBase: number;
  readonly grades: readonly number[];
  readonly policies: Policies;
}

/** Walk one headless run and tally first-action agreement with the gamer policy. */
export function measureAgreement(cfg: AgreementConfig): AgreementReport {
  const missions = sprawlMissions();
  const byContext: Record<string, { agree: number; total: number }> = {};
  const dis = new Map<string, Disagreement>();
  let steps = 0;
  let agree = 0;
  let gamerSilent = 0;

  for (const g of cfg.grades) {
    const mission = closestMission(missions, g);
    const brain = policyBrain({
      catalog: ICE,
      cardPolicy: cfg.policies.card,
      routePolicy: cfg.policies.route,
      lootPolicy: cfg.policies.loot,
      iceLimit: DEFAULT_ICE_LIMIT,
      grade: missionGradeOf(mission),
    });
    for (let i = 0; i < cfg.seeds; i += 1) {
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
            const row = (byContext[ctx] ??= { agree: 0, total: 0 });
            row.total += 1;
            steps += 1;
            const gamer = gamerActionFor(obs);
            if (gamer === null) {
              gamerSilent += 1;
              return;
            }
            const h = normalizeAction(before, headlessFirst);
            const gm = normalizeAction(before, gamer);
            if (h === gm) {
              agree += 1;
              row.agree += 1;
            } else {
              const key = `${ctx}\u0000${h}\u0000${gm}`;
              const d = dis.get(key) ?? { context: ctx, headless: h, gamer: gm, count: 0 };
              d.count += 1;
              dis.set(key, d);
            }
          },
        });
      } finally {
        Math.random = originalRandom;
        Date.now = originalNow;
      }
    }
  }
  const topDisagreements = [...dis.values()].sort((a, b) => b.count - a.count).slice(0, 12);
  return {
    steps,
    agree,
    rate: steps === 0 ? 0 : agree / steps,
    gamerSilent,
    byContext,
    topDisagreements,
  };
}
