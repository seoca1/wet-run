/** Shared fixtures for the external-gamer unit tests (ADR-0371).
 *
 * The analyzer and brain are pure over an `Observation`, so their arithmetic is
 * pinned here by hand — no browser, no game.
 */
import type { Observation, StateProjection, ViewportSpec } from "../scripts/gamer/projection";
import type { StepRecord } from "../scripts/gamer/log";

export const VIEWPORT: ViewportSpec = { name: "desktop", width: 1280, height: 720 };

export function makeState(overrides: Partial<StateProjection> = {}): StateProjection {
  return {
    runPhase: "matrix",
    phase: "matrix",
    cur: 0,
    sel: null,
    hp: 10,
    maxHp: 10,
    alarm: 0,
    credits: 0,
    turn: 0,
    deck: [{ id: "probe", cost: 1, tier: 1 }],
    ice: [],
    nodes: [
      { adj: [1], ice: 0, boss: false, vault: false },
      { adj: [0], ice: 1, boss: false, vault: false },
    ],
    visited: [0],
    cleared: [],
    bypassed: [],
    divedVaults: [],
    // The common case: no free unique pick is pending (ADR-0311).
    uniqueDone: true,
    msg: "",
    taken: null,
    verb: null,
    decision: false,
    grade: 1,
    missionId: "first_jack",
    ending: null,
    ...overrides,
  };
}

export function makeObservation(overrides: Partial<Observation> = {}): Observation {
  return {
    screen: "prep",
    state: makeState(),
    ui: { beat: false, runIntro: false, coldOpen: null, lootRowButtons: 0 },
    dungeon: null,
    missionSelect: null,
    ...overrides,
  };
}

/** A pre-run frame: no run state (the title, a menu, jockey select, …). */
export function preRun(screen: string): Observation {
  return {
    screen,
    state: null,
    ui: { beat: false, runIntro: false, coldOpen: null, lootRowButtons: 0 },
    dungeon: null,
    missionSelect: null,
  };
}

/** An observation whose state is the default plus overrides, at `screen`. */
export function obsWith(
  overrides: Partial<StateProjection> = {},
  screen = "prep",
): Observation {
  return makeObservation({ screen, state: makeState(overrides) });
}

/** One serialized step, for the analyzer tests. */
export function stepRecord(args: {
  run_id: string;
  seed: number;
  step: number;
  before: Observation;
  after: Observation;
  keys: readonly string[];
  change: boolean;
}): StepRecord {
  return {
    kind: "step",
    run_id: args.run_id,
    seed: args.seed,
    step: args.step,
    viewport: VIEWPORT,
    input: { keys: args.keys, kind: "key" },
    before: args.before,
    after: args.after,
    choice: { reason: "", source: "policy" },
    semantic_change: args.change,
    latency_ms: 10,
    anomalies: [],
  };
}
