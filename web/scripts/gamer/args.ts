/** Command-line parsing for `npm run gamer` (ADR-0371).
 *
 * Split out of `gamer.ts` so it is unit-testable: `gamer.ts` self-runs `main()`
 * on import, so importing it in a test would start a real session.
 */
import type { ViewportSpec } from "./projection";
import type { InputKind } from "./log";

export const DESKTOP: ViewportSpec = { name: "desktop", width: 1280, height: 720 };
export const PORTRAIT: ViewportSpec = { name: "portrait-touch", width: 393, height: 851 };

/** Step delay when `--headed` is given without `--delay`: slow enough to watch
 *  a run unfold instead of a 5-second blur. */
export const DEFAULT_HEADED_DELAY_MS = 300;

export interface GamerArgs {
  runs: number;
  seedBase: number;
  maxSteps: number;
  viewport: ViewportSpec;
  headless: boolean;
  build: boolean;
  outDir: string;
  /** Milliseconds to wait between steps; 0 means as fast as possible. */
  delayMs: number;
  /** How input reaches the game (ADR-0373). Defaults by viewport. */
  inputKind: InputKind;
  /** Run the scenario on desktop with keys AND on portrait with touch, then
   *  report input equivalence (ADR-0373). */
  equivalence: boolean;
}

export function parseArgs(argv: readonly string[]): GamerArgs {
  let headless = true;
  let delay: number | null = null;
  let inputKind: InputKind | null = null;
  let equivalence = false;
  const out: GamerArgs = {
    runs: 5,
    seedBase: 20_261_206,
    maxSteps: 400,
    viewport: DESKTOP,
    headless,
    build: true,
    outDir: "test-results/gamer",
    delayMs: 0,
    inputKind: "key",
    equivalence: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = (): string => argv[++i] ?? "";
    if (a === "--runs") out.runs = Number(next());
    else if (a === "--seed") out.seedBase = Number(next());
    else if (a === "--max-steps") out.maxSteps = Number(next());
    else if (a === "--viewport") out.viewport = next() === "portrait-touch" ? PORTRAIT : DESKTOP;
    else if (a === "--headed") headless = false;
    else if (a === "--no-build") out.build = false;
    else if (a === "--out") out.outDir = next();
    else if (a === "--delay") delay = Number(next());
    else if (a === "--input") inputKind = next() === "touch" ? "touch" : "key";
    else if (a === "--equivalence") equivalence = true;
  }
  if (!Number.isFinite(out.runs) || out.runs < 1) out.runs = 1;
  out.headless = headless;
  // `--delay` wins; otherwise a headed run defaults to a watchable pace and a
  // headless run does not wait at all.
  const explicit = delay !== null && Number.isFinite(delay) && delay >= 0 ? delay : null;
  out.delayMs = explicit ?? (headless ? 0 : DEFAULT_HEADED_DELAY_MS);
  // A touch viewport drives the on-screen controls unless told otherwise.
  out.inputKind = inputKind ?? (out.viewport.name === "portrait-touch" ? "touch" : "key");
  out.equivalence = equivalence;
  return out;
}
