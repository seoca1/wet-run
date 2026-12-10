#!/usr/bin/env tsx
/** Record the run-level golden (P0 spike, 2026-12-10): a signature of
 *  `playRun`'s final state per case. Generated against the ORIGINAL policy,
 *  then asserted unchanged after the loop moved to `headless/reducer_brain.ts`.
 *
 *  npx tsx scripts/headless/gen_golden.ts
 */
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { CASES, runCase, signatureOf } from "./cases";

const out: Record<string, string> = {};
for (const c of CASES) out[c.id] = signatureOf(runCase(c));
const path = resolve(process.cwd(), "scripts", "headless", "playrun.golden.json");
writeFileSync(path, `${JSON.stringify(out, null, 2)}\n`, "utf8");
process.stdout.write(`wrote ${Object.keys(out).length} signatures → ${path}\n`);
