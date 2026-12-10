#!/usr/bin/env tsx
/** P3.2 disagreement probe CLI (2026-12-10).
 *
 *   npx tsx scripts/headless/disagreement_probe_cli.ts [seeds]
 */
import { measureDisagreement } from "./disagreement_probe";

const seeds = Number(process.argv[2] ?? 100) || 100;
const r = measureDisagreement({ seeds, seedBase: 20_261_206, grades: [1, 2, 3, 4, 5, 6] });
const pct = (n: number, d: number): string => `${((d === 0 ? 0 : n / d) * 100).toFixed(1)}%`;

process.stdout.write(
  `disagreement probe: ${seeds} seeds x 6 grades (loot=value)\n\n` +
    `BOARD: ${r.boardSteps} steps · agree ${r.boardAgree} · disagree ${r.boardDisagree}\n` +
    `  same target (movement differs): ${r.boardSameTarget} (${pct(r.boardSameTarget, r.boardDisagree)})\n` +
    `  different target:               ${r.boardDiffTarget} (${pct(r.boardDiffTarget, r.boardDisagree)})\n` +
    `  pairs (headless vs gamer target kind):\n`,
);
for (const p of r.boardPairs) process.stdout.write(`    ${p.pair.padEnd(46)} ${p.count}\n`);

process.stdout.write(
  `\nLOOT (gamer slot presses): ${r.lootGamerSlots}\n` +
    `  non-terminal: ${r.lootNonTerminal.total} presses · changed ${r.lootNonTerminal.changed} (${pct(
      r.lootNonTerminal.changed,
      r.lootNonTerminal.total,
    )})\n` +
    `  terminal:     ${r.lootTerminal.total} presses · changed ${r.lootTerminal.changed} (${pct(
      r.lootTerminal.changed,
      r.lootTerminal.total,
    )})\n` +
    `  (disagreement headless=confirm vs gamer=slot: ${r.lootDisagree}, of which terminal ${r.lootDisagreeTerminal})\n`,
);
