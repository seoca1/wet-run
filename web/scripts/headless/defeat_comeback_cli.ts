#!/usr/bin/env tsx
/** Defeat → comeback CLI (2026-12-11). Model estimates; as-is is real. */
import { OPTIONS, simulateOption } from "./defeat_comeback";
import { closestMission, sprawlMissions } from "./evaluate";

const seeds = Number(process.argv[2] ?? 20) || 20;
const pct = (x: number): string => `${(x * 100).toFixed(0)}%`;
process.stdout.write(`defeat-comeback model (${seeds} seeds, kmax 15)\n`);
process.stdout.write(
  "grade opt    runsMean runsMed runsP90  clear<=1 clear<=3 clear<=5 growthSteps grindRuns deathW\n",
);
for (const g of [4, 5, 6]) {
  const mission = closestMission(sprawlMissions(), g);
  for (const opt of OPTIONS) {
    const r = simulateOption(mission, 20_261_206, seeds, opt);
    process.stdout.write(
      `g${g}   ${r.id.padEnd(6)} ${r.runsToClearMean.toFixed(2).padEnd(8)} ${String(r.runsToClearMedian).padEnd(7)} ${String(r.runsToClearP90).padEnd(8)} ${pct(r.clearWithin1).padEnd(8)} ${pct(r.clearWithin3).padEnd(8)} ${pct(r.clearWithin5).padEnd(8)} ${r.growthStepsMean.toFixed(0).padEnd(11)} ${r.grindRunsMean.toFixed(1).padEnd(9)} ${r.deathWeight.toFixed(2)}\n`,
    );
  }
}
