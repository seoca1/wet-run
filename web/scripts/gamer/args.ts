/** Command-line parsing for `npm run gamer` (ADR-0371).
 *
 * Split out of `gamer.ts` so it is unit-testable: `gamer.ts` self-runs `main()`
 * on import, so importing it in a test would start a real session.
 */
import type { ViewportSpec } from "./projection";
import type { InputKind } from "./log";
import { DEFAULT_LLM_MAX_CALLS, DEFAULT_LLM_MODEL, type LlmPromptVariant } from "./llm_brain";
import type { GamerLootPolicy } from "./brain";

/** Which brain plays (ADR-0376). Default `heuristic`. */
export type BrainKind = "heuristic" | "llm";

export const DESKTOP: ViewportSpec = { name: "desktop", width: 1280, height: 720 };
export const PORTRAIT: ViewportSpec = { name: "portrait-touch", width: 393, height: 851 };

/** Step delay when `--headed` is given without `--delay`: slow enough to watch
 *  a run unfold instead of a 5-second blur. */
export const DEFAULT_HEADED_DELAY_MS = 300;

/** A requested mission grade: a named band or an absolute number (ADR-0374). */
export type GradeSpec = number | "low" | "mid" | "high";

export function parseGradeSpec(s: string): GradeSpec | null {
  if (s === "low" || s === "mid" || s === "high") return s;
  const n = Number(s);
  return Number.isFinite(n) && n >= 1 ? n : null;
}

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
  /** Fix the mission grade the brain launches (ADR-0374). Absent = lowest grade
   *  (the 2a/2b behaviour). */
  gradeSpec?: GradeSpec;
  /** Run the grade x seed matrix and write `grade_matrix.md/csv` (ADR-0374). */
  gradeMatrix: boolean;
  /** Limit the matrix to these absolute grades. Absent = all catalog grades. */
  grades?: readonly number[];
  /** Also write the measured baseline JSON here (matrix mode). */
  writeBaseline?: string;
  /** Compare the current matrix run against this baseline JSON. */
  compare?: string;
  /** Which brain drives (ADR-0376). Default `heuristic`. */
  brain: BrainKind;
  /** The model the LLM brain calls (ADR-0376). */
  llmModel: string;
  /** Per-run call cap for the LLM brain (ADR-0376). */
  llmMaxCalls: number;
  /** Replay a recorded call log instead of calling the network (ADR-0376). */
  llmReplay?: string;
  /** Which prompt the LLM brain gets (ADR-0376 `plain`, or the `board` hints). */
  llmPrompt: LlmPromptVariant;
  /** Test-only fake LLM client (no network; 2026-12-11 free verification). */
  llmFake: boolean;
  /** How the loot stop is spent (ADR-0377). Default `value` (repair when low). */
  lootPolicy: GamerLootPolicy;
  /** Disable the Data Vault dive (P1 transfer check, 2026-12-10). Default false. */
  noDive: boolean;
  /** Dive vaults but leave the crawl at once (P1 transfer check). Default false. */
  noCrawl: boolean;
}

export function parseArgs(argv: readonly string[]): GamerArgs {
  let headless = true;
  let delay: number | null = null;
  let inputKind: InputKind | null = null;
  let equivalence = false;
  let gradeSpec: GradeSpec | undefined;
  let gradeMatrix = false;
  let grades: number[] | undefined;
  let writeBaseline: string | undefined;
  let compare: string | undefined;
  let brain: BrainKind = "heuristic";
  let llmModel = DEFAULT_LLM_MODEL;
  let llmMaxCalls = DEFAULT_LLM_MAX_CALLS;
  let llmReplay: string | undefined;
  let llmPrompt: LlmPromptVariant = "plain";
  let llmFake = false;
  let lootPolicy: GamerLootPolicy = "value";
  let noDive = false;
  let noCrawl = false;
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
    gradeMatrix: false,
    brain: "heuristic",
    llmModel: DEFAULT_LLM_MODEL,
    llmMaxCalls: DEFAULT_LLM_MAX_CALLS,
    llmPrompt: "plain",
    llmFake: false,
    lootPolicy: "value",
    noDive: false,
    noCrawl: false,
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
    else if (a === "--grade") gradeSpec = parseGradeSpec(next()) ?? undefined;
    else if (a === "--grade-matrix") gradeMatrix = true;
    else if (a === "--grades")
      grades = next()
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n >= 1);
    else if (a === "--write-baseline") writeBaseline = next();
    else if (a === "--compare") compare = next();
    else if (a === "--brain") brain = next() === "llm" ? "llm" : "heuristic";
    else if (a === "--llm-model") llmModel = next();
    else if (a === "--llm-max-calls") llmMaxCalls = Number(next());
    else if (a === "--llm-replay") llmReplay = next();
    else if (a === "--llm-prompt") llmPrompt = next() === "board" ? "board" : "plain";
    else if (a === "--llm-fake") llmFake = true;
    else if (a === "--loot-policy") lootPolicy = next() === "card" ? "card" : "value";
    else if (a === "--no-dive") noDive = true;
    else if (a === "--no-crawl") noCrawl = true;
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
  out.gradeSpec = gradeSpec;
  out.gradeMatrix = gradeMatrix;
  out.grades = grades;
  out.writeBaseline = writeBaseline;
  out.compare = compare;
  out.brain = brain;
  out.llmModel = llmModel;
  out.llmMaxCalls = Number.isFinite(llmMaxCalls) && llmMaxCalls >= 0 ? llmMaxCalls : DEFAULT_LLM_MAX_CALLS;
  out.llmReplay = llmReplay;
  out.llmPrompt = llmPrompt;
  out.llmFake = llmFake;
  out.lootPolicy = lootPolicy;
  out.noDive = noDive;
  out.noCrawl = noCrawl;
  return out;
}
