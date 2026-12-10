#!/usr/bin/env tsx
/** Policy-expression agreement CLI (P3 spike, 2026-12-10).
 *
 *   npx tsx scripts/headless/agreement_cli.ts [seeds]
 *
 * Prints the first-action agreement rate between the headless `policyBrain` and
 * the gamer's `policyKey`, at the same states, plus the top disagreements.
 */
import { measureAgreement } from "./agreement";

const seeds = Number(process.argv[2] ?? 20) || 20;
const report = measureAgreement({
  seeds,
  seedBase: 20_261_206,
  grades: [1, 2, 3, 4, 5, 6],
  policies: { card: "first", route: "long", loot: "value" },
});

const pct = (n: number): string => `${(n * 100).toFixed(1)}%`;
process.stdout.write(
  `agreement: ${seeds} seeds x 6 grades (loot=value)\n` +
    `  steps compared: ${report.steps}\n` +
    `  same first action: ${report.agree} (${pct(report.rate)})\n` +
    `  gamer had no opinion (null): ${report.gamerSilent}\n`,
);
process.stdout.write("\nby context:\n");
for (const [ctx, v] of Object.entries(report.byContext).sort((a, b) => b[1].total - a[1].total)) {
  process.stdout.write(
    `  ${ctx.padEnd(26)} ${v.agree}/${v.total}  (${pct(v.total === 0 ? 0 : v.agree / v.total)})\n`,
  );
}
process.stdout.write("\ntop disagreements (context · headless action · gamer action · count):\n");
for (const d of report.topDisagreements) {
  process.stdout.write(
    `  ${d.context.padEnd(24)} ${d.headless.padEnd(16)} vs ${d.gamer.padEnd(16)} ${d.count}\n`,
  );
}
