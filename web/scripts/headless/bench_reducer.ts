#!/usr/bin/env tsx
/** Headless reducer timing (P0 spike, 2026-12-10): run N missions through the
 *  reducer with the enum-policy brain and report throughput, to compare with the
 *  browser gamer (~0.8 s/step, ADR-0371/ADR-0376).
 *
 *   npx tsx scripts/headless/bench_reducer.ts [N]
 */
import { BASE_CLOCK, CASES, ICE, MISSIONS, PROGRAMS, caseGrade } from "./cases";
import { DEFAULT_ICE_LIMIT, MAX_STEPS, initialRunState, mulberry32, policyBrain } from "../play_policy";
import { runReducer } from "./reducer_brain";

const N = Number(process.argv[2] ?? 1000);
let totalSteps = 0;

const start = performance.now();
for (let i = 0; i < N; i += 1) {
  const c = CASES[i % CASES.length]!;
  const mission = MISSIONS[c.missionId]!;
  const originalRandom = Math.random;
  const originalNow = Date.now;
  const clockRef = { now: BASE_CLOCK };
  try {
    Date.now = () => clockRef.now;
    Math.random = mulberry32(c.seed + Math.floor(i / CASES.length));
    const s0 = initialRunState(mission, ICE, PROGRAMS, "novice", "opening");
    if (s0 !== null) {
      const inner = policyBrain({
        catalog: ICE,
        cardPolicy: c.card,
        routePolicy: c.route,
        lootPolicy: c.loot,
        iceLimit: DEFAULT_ICE_LIMIT,
        grade: caseGrade(c),
      });
      const counting = {
        decide: (state: Parameters<typeof inner.decide>[0]) => {
          totalSteps += 1;
          return inner.decide(state);
        },
      };
      runReducer(s0, counting, clockRef, MAX_STEPS);
    }
  } finally {
    Math.random = originalRandom;
    Date.now = originalNow;
  }
}
const elapsed = performance.now() - start;

const msPerRun = elapsed / N;
const stepsPerRun = totalSteps / N;
const msPerStep = elapsed / Math.max(1, totalSteps);
process.stdout.write(
  `headless reducer: ${N} runs in ${elapsed.toFixed(0)} ms\n` +
    `  ${msPerRun.toFixed(2)} ms/run · ${(N / (elapsed / 1000)).toFixed(0)} runs/s\n` +
    `  ${stepsPerRun.toFixed(0)} steps/run · ${msPerStep.toFixed(3)} ms/step\n` +
    `  browser gamer ~800 ms/step → ~${(800 / msPerStep).toFixed(0)}× faster per step\n`,
);
