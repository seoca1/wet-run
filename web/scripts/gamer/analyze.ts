/** Post-hoc analysis of a gamer session (ADR-0371).
 *
 * Reads the JSONL the run wrote and answers the three questions the tool exists
 * for: which screens/phases were seen (coverage), how far runs got (funnel),
 * which keys did nothing (dead keys), and where runs froze (stall intervals,
 * each with a seed + step so it can be reproduced). Pure over the records — the
 * browser is gone by the time this runs.
 */
import { readFileSync } from "node:fs";
import { contextKey, type Observation } from "./projection";
import { findStallIntervals, type StallInterval } from "./stall";
import type { LogRecord, StepRecord, SummaryRecord } from "./log";

/** The screens/phases the scenario cares about ("new run → first dungeon"). */
export const MILESTONES = [
  "menu",
  "jockey_select",
  "graphic_novel",
  "mission_select",
  "briefing",
  "prep",
  "matrix",
  "combat",
  "loot",
  "dungeon",
  "between_contract",
  "mission_intermission",
  "ending",
  "dead",
] as const;
export type Milestone = (typeof MILESTONES)[number];

export interface RunAnalysis {
  readonly run_id: string;
  readonly seed: number;
  readonly result: SummaryRecord["result"] | "unknown";
  readonly steps: number;
  readonly duration_ms: number;
  readonly final_screen: string;
  readonly final_context: string;
  /** The mission grade the brain was pinned to (ADR-0374), or null. */
  readonly grade: number | null;
  /** First step index at which each milestone was seen. */
  readonly milestones: Readonly<Record<string, number>>;
}

export interface CoverageRow {
  readonly context: string;
  readonly runs: number;
  readonly steps: number;
}

export interface FunnelRow {
  readonly milestone: string;
  readonly runs: number;
  readonly pct: number;
  readonly firstStepMin: number | null;
}

export interface DeadKeyRow {
  readonly context: string;
  readonly key: string;
  readonly tried: number;
  readonly changed: number;
  readonly changeRate: number;
}

export interface StallRow {
  readonly run_id: string;
  readonly seed: number;
  readonly start: number;
  readonly end: number;
  readonly length: number;
}

export interface Analysis {
  readonly runs: readonly RunAnalysis[];
  readonly coverage: readonly CoverageRow[];
  readonly funnel: readonly FunnelRow[];
  readonly deadKeys: readonly DeadKeyRow[];
  readonly stalls: readonly StallRow[];
}

/** The milestones a single observation satisfies. */
function milestonesOf(obs: Observation): string[] {
  const out = [obs.screen];
  if (obs.state !== null) {
    out.push(obs.state.runPhase, obs.state.phase);
  }
  return out;
}

export function analyzeRecords(records: readonly LogRecord[]): Analysis {
  const stepsByRun = new Map<string, StepRecord[]>();
  const summaries = new Map<string, SummaryRecord>();
  const starts = new Map<string, { seed: number; grade: number | null }>();
  for (const r of records) {
    if (r.kind === "step") {
      const list = stepsByRun.get(r.run_id) ?? [];
      list.push(r);
      stepsByRun.set(r.run_id, list);
    } else if (r.kind === "summary") {
      summaries.set(r.run_id, r);
    } else {
      starts.set(r.run_id, { seed: r.seed, grade: r.grade ?? null });
    }
  }

  const runs: RunAnalysis[] = [];
  const coverage = new Map<string, { runs: Set<string>; steps: number }>();
  const funnel = new Map<string, { runs: Set<string>; firstStep: number }>();
  const effects = new Map<string, Map<string, { tried: number; changed: number }>>();
  const stalls: StallRow[] = [];

  for (const [runId, steps] of stepsByRun) {
    const start = starts.get(runId);
    const seed = start?.seed ?? -1;
    const milestoneFirst: Record<string, number> = {};
    const reached = new Set<string>();
    const changes: boolean[] = [];
    // The boot frame (step 0's "before") is a milestone too — the runner counts
    // it, so the analyzer must, or the very first screen would vanish from the
    // funnel for runs that leave it immediately.
    if (steps.length > 0) {
      for (const m of milestonesOf(steps[0]!.before)) {
        if (!(m in milestoneFirst)) milestoneFirst[m] = 0;
        reached.add(m);
      }
    }
    for (const step of steps) {
      changes.push(step.semantic_change);
      const beforeCtx = contextKey(step.before);
      const afterCtx = contextKey(step.after);
      for (const ctx of new Set([beforeCtx, afterCtx])) {
        const row = coverage.get(ctx) ?? { runs: new Set<string>(), steps: 0 };
        row.runs.add(runId);
        row.steps += 1;
        coverage.set(ctx, row);
      }
      // Dead-key tally: charged to the context the key was pressed in.
      const row = effects.get(beforeCtx) ?? new Map();
      for (const key of step.input.keys) {
        const e = row.get(key) ?? { tried: 0, changed: 0 };
        e.tried += 1;
        if (step.semantic_change) e.changed += 1;
        row.set(key, e);
      }
      effects.set(beforeCtx, row);
      for (const m of milestonesOf(step.after)) {
        if (!(m in milestoneFirst)) milestoneFirst[m] = step.step;
        reached.add(m);
      }
    }
    for (const m of reached) {
      const f = funnel.get(m) ?? { runs: new Set<string>(), firstStep: milestoneFirst[m] ?? 0 };
      f.runs.add(runId);
      f.firstStep = Math.min(f.firstStep, milestoneFirst[m] ?? 0);
      funnel.set(m, f);
    }
    for (const interval of findStallIntervals(changes)) {
      stalls.push({ run_id: runId, seed, ...interval });
    }
    const summary = summaries.get(runId);
    const last = steps[steps.length - 1];
    runs.push({
      run_id: runId,
      seed,
      result: summary?.result ?? "unknown",
      steps: steps.length,
      duration_ms: summary?.duration_ms ?? 0,
      final_screen: summary?.final_screen ?? last?.after.screen ?? "?",
      final_context: last ? contextKey(last.after) : "?",
      grade: start?.grade ?? null,
      milestones: milestoneFirst,
    });
  }

  runs.sort((a, b) => a.seed - b.seed);

  const coverageRows: CoverageRow[] = [...coverage.entries()]
    .map(([context, v]) => ({ context, runs: v.runs.size, steps: v.steps }))
    .sort((a, b) => b.runs - a.runs || a.context.localeCompare(b.context));

  const totalRuns = runs.length;
  const funnelRows: FunnelRow[] = MILESTONES.map((m) => {
    const f = funnel.get(m);
    const n = f?.runs.size ?? 0;
    return {
      milestone: m,
      runs: n,
      pct: totalRuns === 0 ? 0 : Math.round((n / totalRuns) * 100),
      firstStepMin: f ? f.firstStep : null,
    };
  });

  const deadKeys: DeadKeyRow[] = [];
  for (const [context, keys] of effects) {
    for (const [key, e] of keys) {
      deadKeys.push({
        context,
        key,
        tried: e.tried,
        changed: e.changed,
        changeRate: e.tried === 0 ? 0 : e.changed / e.tried,
      });
    }
  }
  deadKeys.sort((a, b) => a.changeRate - b.changeRate || b.tried - a.tried);

  stalls.sort((a, b) => b.length - a.length);

  return { runs, coverage: coverageRows, funnel: funnelRows, deadKeys, stalls };
}

export function analyzeFile(filePath: string): Analysis {
  const lines = readFileSync(filePath, "utf8");
  const records: LogRecord[] = [];
  for (const line of lines.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === "") continue;
    records.push(JSON.parse(trimmed) as LogRecord);
  }
  return analyzeRecords(records);
}

function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

/** The human report. */
export function renderMarkdown(a: Analysis): string {
  const out: string[] = [];
  out.push("# External gamer — session report (ADR-0371)", "");
  out.push(`Runs: **${a.runs.length}**`, "");

  out.push("## Runs", "", "| seed | result | steps | ms | final |", "|---|---|---|---|---|");
  for (const r of a.runs) {
    out.push(`| ${r.seed} | ${r.result} | ${r.steps} | ${r.duration_ms} | ${r.final_context} |`);
  }
  out.push("");

  out.push("## Progress funnel", "", "| milestone | runs | % | first step |", "|---|---|---|---|");
  for (const f of a.funnel) {
    out.push(`| ${f.milestone} | ${f.runs}/${a.runs.length} | ${f.pct}% | ${f.firstStepMin ?? "—"} |`);
  }
  out.push("");

  out.push("## Screen × phase coverage", "", "| context | runs | steps |", "|---|---|---|");
  for (const c of a.coverage) {
    out.push(`| ${c.context} | ${c.runs} | ${c.steps} |`);
  }
  out.push("");

  out.push("## Stall intervals (frozen ≥ 3 steps)", "", "| seed | steps | length |", "|---|---|---|");
  if (a.stalls.length === 0) out.push("| — | — | — |");
  for (const s of a.stalls) {
    out.push(`| ${s.seed} | ${s.start}–${s.end} | ${s.length} |`);
  }
  out.push("");

  const dead = a.deadKeys.filter((d) => d.tried >= 3 && d.changed === 0).slice(0, 20);
  out.push("## Dead keys (≥3 tries, never moved state)", "", "| context | key | tried | changed |", "|---|---|---|---|");
  if (dead.length === 0) out.push("| — | — | — | — |");
  for (const d of dead) {
    out.push(`| ${d.context} | ${d.key} | ${d.tried} | ${pct(d.changeRate)} |`);
  }
  out.push("");
  return out.join("\n");
}

function csv(header: readonly string[], rows: ReadonlyArray<readonly (string | number)[]>): string {
  const esc = (v: string | number): string => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [header.join(","), ...rows.map((r) => r.map(esc).join(","))].join("\n") + "\n";
}

/** The machine-readable companions. Returns filename → csv text. */
export function renderCsvs(a: Analysis): Record<string, string> {
  return {
    "runs.csv": csv(
      ["seed", "result", "steps", "duration_ms", "final_context"],
      a.runs.map((r) => [r.seed, r.result, r.steps, r.duration_ms, r.final_context]),
    ),
    "coverage.csv": csv(
      ["context", "runs", "steps"],
      a.coverage.map((c) => [c.context, c.runs, c.steps]),
    ),
    "funnel.csv": csv(
      ["milestone", "runs", "pct", "first_step"],
      a.funnel.map((f) => [f.milestone, f.runs, f.pct, f.firstStepMin ?? ""]),
    ),
    "deadkeys.csv": csv(
      ["context", "key", "tried", "changed", "change_rate"],
      a.deadKeys.map((d) => [d.context, d.key, d.tried, d.changed, d.changeRate.toFixed(3)]),
    ),
    "stalls.csv": csv(
      ["seed", "start", "end", "length"],
      a.stalls.map((s) => [s.seed, s.start, s.end, s.length]),
    ),
  };
}

export type { StallInterval };

export interface EquivalenceRow {
  readonly context: string;
  readonly key: string;
  readonly keyTried: number;
  readonly keyChanged: number;
  readonly touchTried: number;
  readonly touchChanged: number;
  /** Both paths move state in this context, or neither ever does (ADR-0373). */
  readonly agree: boolean;
}

/** Compare two sessions' input→effect tables, per (screen|phase, key). The two
 *  sessions must be the same scenario the same way; only the input path differs. */
/** How different the two change rates may be before a row is flagged. */
export const EQUIVALENCE_MIN_TRIES = 3;
export const EQUIVALENCE_MAX_RATE_GAP = 0.3;

export function compareSessions(keyboard: Analysis, touch: Analysis): EquivalenceRow[] {
  const index = (a: Analysis): Map<string, { tried: number; changed: number }> => {
    const m = new Map<string, { tried: number; changed: number }>();
    for (const d of a.deadKeys) m.set(`${d.context}\u0000${d.key}`, { tried: d.tried, changed: d.changed });
    return m;
  };
  const ka = index(keyboard);
  const kb = index(touch);
  const rows: EquivalenceRow[] = [];
  for (const k of new Set([...ka.keys(), ...kb.keys()])) {
    const [context, key] = k.split("\u0000") as [string, string];
    const x = ka.get(k) ?? { tried: 0, changed: 0 };
    const y = kb.get(k) ?? { tried: 0, changed: 0 };
    // Only a key BOTH paths tried enough can disagree; a one-sided row has no
    // comparison. "Ever moved" is too coarse — a key that works 5% of the time
    // via touch and 60% via keyboard is the signal this report exists to find.
    const enough = x.tried >= EQUIVALENCE_MIN_TRIES && y.tried >= EQUIVALENCE_MIN_TRIES;
    const rateK = x.tried === 0 ? 0 : x.changed / x.tried;
    const rateT = y.tried === 0 ? 0 : y.changed / y.tried;
    rows.push({
      context,
      key,
      keyTried: x.tried,
      keyChanged: x.changed,
      touchTried: y.tried,
      touchChanged: y.changed,
      agree: !enough || Math.abs(rateK - rateT) < EQUIVALENCE_MAX_RATE_GAP,
    });
  }
  rows.sort((p, q) => Number(p.agree) - Number(q.agree) || p.context.localeCompare(q.context));
  return rows;
}

/** The equivalence section, appended to the session report. Disagreements first. */
export function renderEquivalence(rows: readonly EquivalenceRow[]): string {
  const bad = rows.filter((r) => !r.agree);
  const out: string[] = ["", "## Input equivalence (keyboard vs touch)", ""];
  out.push(`Inputs compared: **${rows.length}** · disagreements: **${bad.length}**`, "");
  out.push("| context | key | key changed/tried | touch changed/tried | agree |", "|---|---|---|---|---|");
  const show = bad.length > 0 ? bad : rows.slice(0, 20);
  if (show.length === 0) out.push("| — | — | — | — | — |");
  for (const r of show) {
    out.push(
      `| ${r.context} | ${r.key} | ${r.keyChanged}/${r.keyTried} | ${r.touchChanged}/${r.touchTried} | ${r.agree ? "yes" : "NO"} |`,
    );
  }
  out.push("");
  return out.join("\n");
}

// ---- Grade matrix (ADR-0374) ----

export interface GradeRow {
  readonly grade: number | null;
  readonly total: number;
  readonly clear: number;
  readonly death: number;
  readonly timeout: number;
  readonly softlock: number;
  readonly stall: number;
  readonly meanSteps: number;
  /** Where each run ended (final context → count). */
  readonly endContexts: Readonly<Record<string, number>>;
  /** Stall intervals (>= 3 steps) summed over the grade's runs. */
  readonly stalls: number;
}

/** Aggregate a session (run with `--grade-matrix`) by the pinned grade. */
export function gradeMatrix(a: Analysis): GradeRow[] {
  const byGrade = new Map<number | null, RunAnalysis[]>();
  for (const r of a.runs) {
    const list = byGrade.get(r.grade) ?? [];
    list.push(r);
    byGrade.set(r.grade, list);
  }
  const stallsPerRun = new Map<string, number>();
  for (const s of a.stalls) stallsPerRun.set(s.run_id, (stallsPerRun.get(s.run_id) ?? 0) + 1);
  const rows: GradeRow[] = [];
  for (const [grade, list] of [...byGrade.entries()].sort((x, y) => (x[0] ?? -1) - (y[0] ?? -1))) {
    const total = list.length;
    const count = (result: string): number => list.filter((r) => r.result === result).length;
    const ends: Record<string, number> = {};
    for (const r of list) ends[r.final_context] = (ends[r.final_context] ?? 0) + 1;
    rows.push({
      grade,
      total,
      clear: count("clear"),
      death: count("death"),
      timeout: count("timeout"),
      softlock: count("softlock"),
      stall: count("stall"),
      meanSteps: total === 0 ? 0 : Math.round(list.reduce((s, r) => s + r.steps, 0) / total),
      endContexts: ends,
      stalls: list.reduce((s, r) => s + (stallsPerRun.get(r.run_id) ?? 0), 0),
    });
  }
  return rows;
}

export function renderGradeMatrix(rows: readonly GradeRow[], meta: string): string {
  const out: string[] = ["# Gamer grade matrix (ADR-0374)", "", meta, ""];
  out.push(
    "| grade | runs | clear | death | timeout | softlock | stall | mean steps | stall intervals |",
    "|---|---|---|---|---|---|---|---|---|",
  );
  for (const r of rows) {
    out.push(
      `| ${r.grade ?? "—"} | ${r.total} | ${r.clear} | ${r.death} | ${r.timeout} | ${r.softlock} | ${r.stall} | ${r.meanSteps} | ${r.stalls} |`,
    );
  }
  out.push("", "## Where runs ended", "");
  for (const r of rows) {
    const ends = Object.entries(r.endContexts)
      .sort((a, b) => b[1] - a[1])
      .map(([c, n]) => `\`${c}\`×${n}`)
      .join(", ");
    out.push(`- **grade ${r.grade ?? "—"}**: ${ends || "—"}`);
  }
  out.push("");
  return out.join("\n");
}

export function gradeMatrixCsv(rows: readonly GradeRow[]): string {
  return csv(
    ["grade", "runs", "clear", "death", "timeout", "softlock", "stall", "mean_steps", "stall_intervals"],
    rows.map((r) => [r.grade ?? "", r.total, r.clear, r.death, r.timeout, r.softlock, r.stall, r.meanSteps, r.stalls]),
  );
}

/** The committed baseline document (ADR-0374): the measured grade matrix. */
export interface BaselineDoc {
  readonly generated_at: string;
  readonly note: string;
  readonly seeds: readonly number[];
  readonly grades: ReadonlyArray<{
    grade: number | null;
    total: number;
    clear: number;
    death: number;
    timeout: number;
    softlock: number;
    stall: number;
    mean_steps: number;
    stall_intervals: number;
  }>;
}

export function baselineDoc(rows: readonly GradeRow[], seeds: readonly number[]): BaselineDoc {
  return {
    generated_at: new Date().toISOString(),
    note:
      "Plausible-player policy (lowest grade by default) — NOT an optimal-play metric. " +
      "Run with: npm run gamer -- --grade-matrix --runs 5. Not a gate. " +
      "Outcomes (clear/death/…) are seed-deterministic — a repeat run matches; mean_steps " +
      "can drift by ~10 because the run's COST rises on a wall clock (the idle alarm).",
    seeds,
    grades: rows.map((r) => ({
      grade: r.grade,
      total: r.total,
      clear: r.clear,
      death: r.death,
      timeout: r.timeout,
      softlock: r.softlock,
      stall: r.stall,
      mean_steps: r.meanSteps,
      stall_intervals: r.stalls,
    })),
  };
}

export interface ComparisonRow {
  readonly grade: number | null;
  readonly baseClear: number;
  readonly nowClear: number;
  readonly clearDelta: number;
  readonly baseSteps: number;
  readonly nowSteps: number;
  readonly stepsDelta: number;
}

export function compareBaseline(
  current: readonly GradeRow[],
  baseline: BaselineDoc,
): ComparisonRow[] {
  const byGrade = new Map<number | null, GradeRow>();
  for (const r of current) byGrade.set(r.grade, r);
  return baseline.grades.map((b) => {
    const now = byGrade.get(b.grade);
    return {
      grade: b.grade,
      baseClear: b.clear,
      nowClear: now?.clear ?? 0,
      clearDelta: (now?.clear ?? 0) - b.clear,
      baseSteps: b.mean_steps,
      nowSteps: now?.meanSteps ?? 0,
      stepsDelta: (now?.meanSteps ?? 0) - b.mean_steps,
    };
  });
}

export function renderComparison(rows: readonly ComparisonRow[]): string {
  const out: string[] = ["", "## Comparison vs baseline", ""];
  out.push("| grade | clear (base → now) | Δ | mean steps (base → now) | Δ |", "|---|---|---|---|---|");
  for (const r of rows) {
    const cd = r.clearDelta === 0 ? "0" : `${r.clearDelta > 0 ? "+" : ""}${r.clearDelta}`;
    const sd = r.stepsDelta === 0 ? "0" : `${r.stepsDelta > 0 ? "+" : ""}${r.stepsDelta}`;
    out.push(
      `| ${r.grade ?? "—"} | ${r.baseClear} → ${r.nowClear} | ${cd} | ${r.baseSteps} → ${r.nowSteps} | ${sd} |`,
    );
  }
  out.push("");
  return out.join("\n");
}
