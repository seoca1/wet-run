#!/usr/bin/env tsx
/** Barrier → growth → re-challenge CLI (2026-12-11, Task B).
 *
 *   npx tsx scripts/headless/barrier_growth_cli.ts [seeds]
 */
import { measureBarrier } from "./barrier_growth";

const seeds = Number(process.argv[2] ?? 20) || 20;
const pct = (x: number): string => `${(x * 100).toFixed(1)}%`;
process.stdout.write(`barrier -> growth -> retry (${seeds} seeds/grade, seedBase 20261206)\n`);
process.stdout.write(
  "grade  k  block  treated  control  delta    grown  meanGear  earned/run\n",
);
for (const k of [1, 5]) {
  for (const g of [3, 4, 5, 6]) {
    const r = measureBarrier({ grade: g, seeds, seedBase: 20_261_206, accumulateRuns: k });
    const delta = `${((r.treatedPass - r.controlPass) * 100).toFixed(1)}pp`;
    const earned = Object.entries(r.earnedPerRun)
      .map(([m, v]) => `${m}:${v.toFixed(1)}`)
      .join(",");
    process.stdout.write(
      `g${r.grade}    ${k}  ${pct(r.blockRate).padEnd(6)} ${pct(r.treatedPass).padEnd(8)} ${pct(r.controlPass).padEnd(8)} ${delta.padEnd(8)} ${String(r.grownSeeds).padEnd(6)} ${r.meanGear.toFixed(2).padEnd(9)} ${earned}\n`,
    );
  }
}
