#!/usr/bin/env tsx
/** Headless reducer CLI (P1, 2026-12-10).
 *
 * Sweeps seeds x grades through the reducer runner and writes the **gamer's**
 * grade matrix (md + csv + JSONL in the gamer's schema). Not a gate.
 *
 *   npm run headless -- --runs 20 --out test-results/headless \
 *     --compare docs/design/gamer-baseline-2026-12-10.json
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  compareBaseline,
  gradeMatrixCsv,
  renderComparison,
  renderGradeMatrix,
  type BaselineDoc,
} from "../gamer/analyze";
import { sweep, type Policies } from "./evaluate";

interface Args {
  runs: number;
  seedBase: number;
  grades: number[];
  out: string;
  compare?: string;
  policies: Policies;
}

function parseArgs(argv: readonly string[]): Args {
  const args: Args = {
    runs: 20,
    seedBase: 20_261_206,
    grades: [1, 2, 3, 4, 5, 6],
    out: "test-results/headless",
    compare: undefined,
    policies: { card: "first", route: "long", loot: "card" },
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = (): string => argv[++i] ?? "";
    if (a === "--runs") args.runs = Number(next()) || args.runs;
    else if (a === "--seed") args.seedBase = Number(next()) || args.seedBase;
    else if (a === "--grades")
      args.grades = next()
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n >= 1);
    else if (a === "--out") args.out = next();
    else if (a === "--compare") args.compare = next();
    else if (a === "--card")
      args.policies = { ...args.policies, card: next() === "best" ? "best" : "first" };
    else if (a === "--route") args.policies = { ...args.policies, route: next() as Policies["route"] };
    else if (a === "--loot") args.policies = { ...args.policies, loot: next() as Policies["loot"] };
  }
  return args;
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const outDir = resolve(process.cwd(), args.out);
  mkdirSync(outDir, { recursive: true });
  const jsonlPath = resolve(outDir, "grade_matrix.jsonl");
  const { rows, runs, elapsedMs } = sweep(
    {
      runsPerGrade: args.runs,
      seedBase: args.seedBase,
      grades: args.grades,
      policies: args.policies,
    },
    jsonlPath,
  );
  const seeds = Array.from({ length: args.runs }, (_, i) => args.seedBase + i);
  const meta =
    `headless reducer · brain=policy(${args.policies.card}/${args.policies.route}/${args.policies.loot}) · ` +
    `runs/grade=${args.runs} · seeds=${seeds[0]}..${seeds[seeds.length - 1]} · ` +
    `grades=[${args.grades.join(",")}] · NOT the browser gamer`;
  let md = renderGradeMatrix(rows, meta);
  if (args.compare !== undefined) {
    const repoRoot = resolve(process.cwd(), "..");
    const base = JSON.parse(readFileSync(resolve(repoRoot, args.compare), "utf8")) as BaselineDoc;
    md += renderComparison(compareBaseline(rows, base));
  }
  writeFileSync(resolve(outDir, "grade_matrix.md"), md, "utf8");
  writeFileSync(resolve(outDir, "grade_matrix.csv"), gradeMatrixCsv(rows), "utf8");
  process.stdout.write(
    `headless: ${runs} runs in ${elapsedMs.toFixed(0)} ms (${(elapsedMs / runs).toFixed(2)} ms/run) → ${resolve(outDir, "grade_matrix.md")}\n`,
  );
}

main();
