/** Step log (JSONL) for the external gamer (ADR-0371).
 *
 * One JSON object per line. Every step carries the full before/after
 * observation, the key(s) the brain chose and why, whether the structural state
 * moved, how long the round trip took, and any anomaly flags. A run closes with
 * one summary line. `analyze.ts` reads the file back; nothing else does.
 *
 * JSONL (not a JSON array) because a run can be killed at any point and the
 * lines written so far are still valid records — a half-written array is not.
 */
import { appendFileSync, closeSync, mkdirSync, openSync, readFileSync, writeFileSync, writeSync } from "node:fs";
import { dirname } from "node:path";
import type { Observation, ViewportSpec } from "./projection";

export type RunResult = "clear" | "death" | "stall" | "softlock" | "timeout";

/** How an input reached the game (ADR-0373): a real keypress, or a tap on the
 *  on-screen touch control. The two paths are compared for equivalence. */
export type InputKind = "key" | "touch";

/** Where a decision came from. `policy` is the plausible-player base policy;
 * `novelty` is an untried key chosen for an unseen (screen, phase); `explore`
 * is the stall escape; `sweep` is the diagnostic all-keys pass. */
export type DecisionSource = "policy" | "novelty" | "explore" | "sweep" | "llm";

export const ANOMALY = Object.freeze({
  noChange: "no_change",
  repeatedObservation: "repeated_observation",
  beatCard: "beat_card",
  unknownScreen: "unknown_screen",
  slowStep: "slow_step",
});

export interface StartRecord {
  readonly kind: "start";
  readonly run_id: string;
  readonly seed: number;
  readonly viewport: ViewportSpec;
  readonly scenario: string;
  readonly started_at: string;
  /** The mission grade the brain was pinned to (ADR-0374), or absent. */
  readonly grade?: number;
}

export interface StepRecord {
  readonly kind: "step";
  readonly run_id: string;
  readonly seed: number;
  readonly step: number;
  readonly viewport: ViewportSpec;
  readonly input: { readonly keys: readonly string[]; readonly kind: InputKind };
  readonly before: Observation;
  readonly after: Observation;
  readonly choice: { readonly reason: string; readonly source: DecisionSource };
  readonly semantic_change: boolean;
  readonly latency_ms: number;
  readonly anomalies: readonly string[];
}

export interface SummaryRecord {
  readonly kind: "summary";
  readonly run_id: string;
  readonly seed: number;
  readonly viewport: ViewportSpec;
  readonly result: RunResult;
  readonly steps: number;
  readonly duration_ms: number;
  readonly final_screen: string;
  readonly final_context: string;
  /** First step at which each milestone was seen (analyze recomputes this). */
  readonly milestones: Readonly<Record<string, number>>;
}

export type LogRecord = StartRecord | StepRecord | SummaryRecord;

/** Serialize one record as a single JSONL line (trailing newline included). */
export function encodeRecord(record: LogRecord): string {
  return `${JSON.stringify(record)}\n`;
}

/** Parse a whole JSONL file. Blank lines are ignored; a corrupt line names its
 * line number so a truncated run is obvious instead of silently dropped. */
export function decodeJsonl(text: string): LogRecord[] {
  const records: LogRecord[] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!.trim();
    if (line === "") continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch (exc) {
      throw new Error(
        `gamer log: invalid JSON on line ${i + 1}: ${exc instanceof Error ? exc.message : String(exc)}`,
      );
    }
    if (typeof parsed !== "object" || parsed === null) {
      throw new Error(`gamer log: line ${i + 1} is not an object`);
    }
    const kind = (parsed as { kind?: unknown }).kind;
    if (kind !== "start" && kind !== "step" && kind !== "summary") {
      throw new Error(`gamer log: line ${i + 1} has unknown kind ${JSON.stringify(kind)}`);
    }
    records.push(parsed as LogRecord);
  }
  return records;
}

export function readJsonlFile(filePath: string): LogRecord[] {
  return decodeJsonl(readFileSync(filePath, "utf8"));
}

export interface GamerLogger {
  readonly path: string;
  start(record: Omit<StartRecord, "kind">): void;
  step(record: Omit<StepRecord, "kind">): void;
  summary(record: Omit<SummaryRecord, "kind">): void;
  close(): void;
}

/** Build a logger over an arbitrary sink (tests use an array). */
export function createLogger(
  write: (line: string) => void,
  path = "<memory>",
): GamerLogger {
  const emit = (record: LogRecord): void => write(encodeRecord(record));
  return {
    path,
    start: (record) => emit({ kind: "start", ...record }),
    step: (record) => emit({ kind: "step", ...record }),
    summary: (record) => emit({ kind: "summary", ...record }),
    close: () => undefined,
  };
}

/** Append-only file logger. Truncates the file once, at creation, so one
 * `npm run gamer` invocation owns one session file. The parent directory is
 * created first: the output dirs are gitignored, so a CI checkout has none of
 * them and the first write would fail with ENOENT. */
export function createFileLogger(filePath: string): GamerLogger {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, "", "utf8");
  const fd = openSync(filePath, "a");
  let closed = false;
  const write = (line: string): void => {
    if (closed) throw new Error("gamer log: write after close");
    writeSync(fd, line);
  };
  const emit = (record: LogRecord): void => write(encodeRecord(record));
  return {
    path: filePath,
    start: (record) => emit({ kind: "start", ...record }),
    step: (record) => emit({ kind: "step", ...record }),
    summary: (record) => emit({ kind: "summary", ...record }),
    close: () => {
      if (closed) return;
      closed = true;
      closeSync(fd);
    },
  };
}

/** Keep a small helper here so a caller does not have to reach into fs just to
 * append a line to an existing session file (used by resumed runs). */
export function appendRecord(filePath: string, record: LogRecord): void {
  appendFileSync(filePath, encodeRecord(record), "utf8");
}
