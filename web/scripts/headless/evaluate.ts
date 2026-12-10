#!/usr/bin/env tsx
/** Headless reducer evaluator — pure core (P1, 2026-12-10).
 *
 * Sweeps seeds x grades through the reducer runner and aggregates the **gamer's**
 * metrics, reusing `gamer/log.ts` (schema), `gamer/stall.ts` (change detection)
 * and `gamer/analyze.ts` (grade matrix) unchanged — the headless run emits the
 * same JSONL, only the surface differs (`observeHeadless`). It is NOT a gate.
 * The CLI lives in `evaluate_cli.ts` (`npm run headless`); this module is
 * importable by tests.
 */
import { missionGradeOf } from "../../src/core/combat/ice_scaling";
import type { GameState, Mission } from "../../src/core/types";
import { ICE, MISSIONS, PROGRAMS } from "./cases";
import {
  DEFAULT_ICE_LIMIT,
  MAX_STEPS,
  initialRunState,
  mulberry32,
  policyBrain,
  type CardPolicy,
  type LootPolicy,
  type RoutePolicy,
} from "../play_policy";
import { runReducer } from "./reducer_brain";
import { HEADLESS_VIEWPORT, actionLabel, observeHeadless } from "./observe";
import { ANOMALY, createFileLogger, type GamerLogger, type RunResult } from "../gamer/log";
import { changed } from "../gamer/stall";
import { STALL_THRESHOLD } from "../gamer/brain";
import { contextKey } from "../gamer/projection";
import { analyzeFile, gradeMatrix, type GradeRow } from "../gamer/analyze";

/** The base clock the sweeps use (mission_survival's). */
const BASE_CLOCK = 1_700_000_000_000;

export interface Policies {
  readonly card: CardPolicy;
  readonly route: RoutePolicy;
  readonly loot: LootPolicy;
}

export interface RunOutcome {
  readonly final: GameState;
  readonly result: RunResult;
  readonly steps: number;
}

/** One mission through the reducer, logging the gamer's schema when given a
 *  logger. The brain's `grade` is the mission's; the log's is `logGrade`. */
export function runMission(
  mission: Mission,
  seed: number,
  policies: Policies,
  logger?: GamerLogger,
  runId = "run-0",
  logGrade?: number,
): RunOutcome | null {
  const originalRandom = Math.random;
  const originalNow = Date.now;
  const clockRef = { now: BASE_CLOCK };
  try {
    Date.now = () => clockRef.now;
    Math.random = mulberry32(seed);
    const start = initialRunState(mission, ICE, PROGRAMS, "novice", "opening");
    if (start === null) return null;
    const missionGrade = missionGradeOf(mission);
    logger?.start({
      run_id: runId,
      seed,
      viewport: HEADLESS_VIEWPORT,
      scenario: "headless-reducer",
      started_at: new Date(0).toISOString(),
      grade: logGrade ?? missionGrade,
    });
    let steps = 0;
    let stallStreak = 0;
    const t0 = performance.now();
    const final = runReducer(
      start,
      policyBrain({
        catalog: ICE,
        cardPolicy: policies.card,
        routePolicy: policies.route,
        lootPolicy: policies.loot,
        iceLimit: DEFAULT_ICE_LIMIT,
        grade: missionGrade,
      }),
      clockRef,
      MAX_STEPS,
      {
        onStep: ({ index, before, after, actions, frozen }) => {
          const beforeObs = observeHeadless(before);
          const afterObs = observeHeadless(after);
          const change = changed(beforeObs, afterObs);
          stallStreak = change ? 0 : stallStreak + 1;
          logger?.step({
            run_id: runId,
            seed,
            step: index,
            viewport: HEADLESS_VIEWPORT,
            input: { keys: actions.map(actionLabel), kind: "key" },
            before: beforeObs,
            after: afterObs,
            choice: { reason: "policy", source: "policy" },
            semantic_change: change,
            latency_ms: 0,
            anomalies: frozen ? [ANOMALY.noChange] : [],
          });
          steps += 1;
        },
      },
    );
    const duration_ms = Math.round(performance.now() - t0);
    // runResult equivalent (gamer.ts): dead → death, ending → clear, a stall
    // window at the end → softlock, otherwise the step budget ran out.
    const result: RunResult =
      final.runPhase === "dead"
        ? "death"
        : final.runPhase === "ending"
          ? "clear"
          : stallStreak >= STALL_THRESHOLD
            ? "softlock"
            : "timeout";
    if (logger !== undefined) {
      const finalObs = observeHeadless(final);
      logger.summary({
        run_id: runId,
        seed,
        viewport: HEADLESS_VIEWPORT,
        result,
        steps,
        duration_ms,
        final_screen: finalObs.screen,
        final_context: contextKey(finalObs),
        milestones: {},
      });
    }
    return { final, result, steps };
  } finally {
    Math.random = originalRandom;
    Date.now = originalNow;
  }
}

/** The Sprawl missions the gamer's mission-select list shows (ADR-0213). */
export function sprawlMissions(): Mission[] {
  return Object.values(MISSIONS).filter(
    (m) => ((m as { source_universe?: string }).source_universe ?? "sprawl") === "sprawl",
  );
}

/** The row the gamer's `pickGradeIndex` would launch for `grade` (closest, ties
 *  first) — so the two surfaces fight the same mission. */
export function closestMission(missions: readonly Mission[], grade: number): Mission {
  let best = missions[0]!;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const m of missions) {
    const d = Math.abs(missionGradeOf(m) - grade);
    if (d < bestDist) {
      bestDist = d;
      best = m;
    }
  }
  return best;
}

export interface SweepConfig {
  readonly runsPerGrade: number;
  readonly seedBase: number;
  readonly grades: readonly number[];
  readonly policies: Policies;
}

export interface SweepResult {
  readonly rows: GradeRow[];
  readonly runs: number;
  readonly elapsedMs: number;
}

/** Run `runsPerGrade` seeds at each grade, log to `jsonlPath`, and grade it with
 *  the gamer's analyzer. */
export function sweep(cfg: SweepConfig, jsonlPath: string): SweepResult {
  const logger = createFileLogger(jsonlPath);
  const missions = sprawlMissions();
  const t0 = performance.now();
  let runs = 0;
  try {
    for (const g of cfg.grades) {
      const mission = closestMission(missions, g);
      for (let i = 0; i < cfg.runsPerGrade; i += 1) {
        const seed = cfg.seedBase + i;
        runMission(mission, seed, cfg.policies, logger, `g${g}-s${seed}`, g);
        runs += 1;
      }
    }
  } finally {
    logger.close();
  }
  const elapsedMs = performance.now() - t0;
  const analysis = analyzeFile(jsonlPath);
  return { rows: gradeMatrix(analysis), runs, elapsedMs };
}
