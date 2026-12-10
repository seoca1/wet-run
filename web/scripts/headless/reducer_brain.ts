/** Headless reducer layer — P0 spike (2026-12-10, ADR-0371 §2단계).
 *
 * The browser gamer (ADR-0371) drives the real app with keys (~0.8 s/step). This
 * layer drives the reducer **directly**, with no browser: a `ReducerBrain` reads
 * a `GameState` and returns the `GameAction`s for one step, and `runReducer`
 * applies them. The point of P0 is to check that a `ReducerBrain` adapter over
 * the existing policy reproduces `play_policy.playRun` exactly and that the
 * whole suite still passes. It is NOT a gate (ADR-0371 §5).
 *
 * This module has no dependency on `play_policy` (that would be a cycle); the
 * policy adapter lives in `play_policy.ts`.
 */
import { applyAction } from "../../src/core/state/state";
import type { GameAction, GameState } from "../../src/core/types";

export type { GameAction };

/** One step's reducer actions. `skipFrozenCheck` reproduces `play_policy`'s
 *  matrix "not BREACH" branch, which re-routes with a `continue` that skips the
 *  no-op detection for that step. */
export interface ReducerStep {
  readonly actions: readonly GameAction[];
  readonly skipFrozenCheck?: boolean;
}

/** A brain the headless runner drives at the reducer level. `decide` is pure
 *  over the `GameState` and returns the actions for one step; empty means the
 *  runner should stop (an unknown phase). */
export interface ReducerBrain {
  decide(state: GameState): ReducerStep;
}

/** Per-step observation for the evaluator (P1). Called after the step's actions
 *  are applied. `frozen` is the runner's no-op detection for that step. */
export interface ReducerStepInfo {
  readonly index: number;
  readonly before: GameState;
  readonly after: GameState;
  readonly actions: readonly GameAction[];
  readonly frozen: boolean;
}

export interface ReducerStepHook {
  onStep?(info: ReducerStepInfo): void;
}

/** Drive `applyAction` with a brain until the run ends or the step budget is
 *  spent. The loop is `play_policy.playRun`'s, factored out so both can share
 *  it (byte-identical: `npm run balance:check` + the run-level golden). The
 *  optional `hook` observes each step without changing the loop. */
export function runReducer(
  initial: GameState,
  brain: ReducerBrain,
  clockRef: { now: number },
  maxSteps: number,
  hook?: ReducerStepHook,
): GameState {
  let state = initial;
  for (let step = 0; step < maxSteps; step += 1) {
    if (state.runPhase === "ending" || state.runPhase === "dead") return state;
    const before = state;
    clockRef.now += 50;
    const stepPlan = brain.decide(state);
    if (stepPlan.actions.length === 0) break;
    for (const action of stepPlan.actions) state = applyAction(state, action);
    const frozen = stepPlan.skipFrozenCheck !== true && state === before;
    hook?.onStep?.({
      index: step,
      before,
      after: state,
      actions: stepPlan.actions,
      frozen,
    });
    if (frozen) return state;
  }
  return state;
}
