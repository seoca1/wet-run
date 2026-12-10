/** ADR-0371 §2단계 — reducer P0 spike (2026-12-10).
 *
 * Proves the headless reducer runner reproduces `play_policy.playRun`:
 *  - `runCase` (playRun) is byte-identical to the run-level golden recorded
 *    before the step loop moved into `headless/reducer_brain.ts`;
 *  - the `policyBrain` adapter, driven by `runReducer`, reproduces the same
 *    golden (so the enum policy and the reducer-level brain agree).
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BASE_CLOCK,
  CASES,
  ICE,
  MISSIONS,
  PROGRAMS,
  caseGrade,
  runCase,
  signatureOf,
} from "../scripts/headless/cases";
import {
  DEFAULT_ICE_LIMIT,
  MAX_STEPS,
  initialRunState,
  mulberry32,
  policyBrain,
} from "../scripts/play_policy";
import { runReducer } from "../scripts/headless/reducer_brain";
import type { GameState } from "../src/core/types";

const WEB_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const GOLDEN = JSON.parse(
  readFileSync(resolve(WEB_ROOT, "scripts/headless/playrun.golden.json"), "utf8"),
) as Record<string, string>;

/** The same run through the reducer-brain adapter (setup + runReducer). */
function runCaseViaBrain(c: (typeof CASES)[number]): GameState | null {
  const mission = MISSIONS[c.missionId]!;
  const originalRandom = Math.random;
  const originalNow = Date.now;
  const clockRef = { now: BASE_CLOCK };
  try {
    Date.now = () => clockRef.now;
    Math.random = mulberry32(c.seed);
    const start = initialRunState(mission, ICE, PROGRAMS, "novice", "opening");
    if (start === null) return null;
    return runReducer(
      start,
      policyBrain({
        catalog: ICE,
        cardPolicy: c.card,
        routePolicy: c.route,
        lootPolicy: c.loot,
        iceLimit: DEFAULT_ICE_LIMIT,
        grade: caseGrade(c),
      }),
      clockRef,
      MAX_STEPS,
    );
  } finally {
    Math.random = originalRandom;
    Date.now = originalNow;
  }
}

describe("reducer P0 spike — parity with playRun", () => {
  it("has the run-level golden (the balance golden is combat-level, not this)", () => {
    expect(Object.keys(GOLDEN).length).toBe(CASES.length);
  });

  it("playRun is byte-identical after the step loop moved to runReducer", () => {
    for (const c of CASES) expect(signatureOf(runCase(c)), c.id).toBe(GOLDEN[c.id]);
  });

  it("the reducer-brain adapter reproduces the playRun harness", () => {
    for (const c of CASES) expect(signatureOf(runCaseViaBrain(c)), c.id).toBe(GOLDEN[c.id]);
  });

  it("the runner stops on an empty decision and returns an ended state", () => {
    const frozen = { runPhase: "matrix", phase: "matrix" } as unknown as GameState;
    expect(runReducer(frozen, { decide: () => ({ actions: [] }) }, { now: 0 }, MAX_STEPS)).toBe(
      frozen,
    );
    const ending = { runPhase: "ending", phase: "matrix" } as unknown as GameState;
    expect(
      runReducer(ending, { decide: () => ({ actions: [] }) }, { now: 0 }, MAX_STEPS),
    ).toBe(ending);
  });
});
