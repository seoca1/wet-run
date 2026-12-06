/** ADR-0371 — the analysis: coverage, funnel, dead keys, stalls. */
import { describe, it, expect } from "vitest";
import { analyzeRecords, renderCsvs, renderMarkdown } from "../scripts/gamer/analyze";
import type { LogRecord } from "../scripts/gamer/log";
import { VIEWPORT, obsWith, preRun, stepRecord } from "./gamer_fixtures";

// run-0: advances, then stalls three steps on jockey select, then starts a fight.
const run0: LogRecord[] = [
  { kind: "start", run_id: "run-0", seed: 100, viewport: VIEWPORT, scenario: "s", started_at: "t" },
  stepRecord({ run_id: "run-0", seed: 100, step: 0, before: preRun("menu"), after: preRun("jockey_select"), keys: ["Enter"], change: true }),
  stepRecord({ run_id: "run-0", seed: 100, step: 1, before: preRun("jockey_select"), after: preRun("jockey_select"), keys: ["Enter"], change: false }),
  stepRecord({ run_id: "run-0", seed: 100, step: 2, before: preRun("jockey_select"), after: preRun("jockey_select"), keys: ["Enter"], change: false }),
  stepRecord({ run_id: "run-0", seed: 100, step: 3, before: preRun("jockey_select"), after: preRun("jockey_select"), keys: ["Enter"], change: false }),
  stepRecord({ run_id: "run-0", seed: 100, step: 4, before: preRun("jockey_select"), after: obsWith({ runPhase: "combat", phase: "combat" }, "prep"), keys: ["Enter"], change: true }),
  {
    kind: "summary",
    run_id: "run-0",
    seed: 100,
    viewport: VIEWPORT,
    result: "clear",
    steps: 5,
    duration_ms: 900,
    final_screen: "prep",
    final_context: "prep|combat/combat",
    milestones: {},
  },
];
// run-1: never leaves the menu.
const run1: LogRecord[] = [
  { kind: "start", run_id: "run-1", seed: 101, viewport: VIEWPORT, scenario: "s", started_at: "t" },
  stepRecord({ run_id: "run-1", seed: 101, step: 0, before: preRun("menu"), after: preRun("menu"), keys: ["Escape"], change: false }),
  stepRecord({ run_id: "run-1", seed: 101, step: 1, before: preRun("menu"), after: preRun("menu"), keys: ["Escape"], change: false }),
  stepRecord({ run_id: "run-1", seed: 101, step: 2, before: preRun("menu"), after: preRun("menu"), keys: ["Escape"], change: false }),
  {
    kind: "summary",
    run_id: "run-1",
    seed: 101,
    viewport: VIEWPORT,
    result: "timeout",
    steps: 3,
    duration_ms: 500,
    final_screen: "menu",
    final_context: "menu",
    milestones: {},
  },
];

const analysis = analyzeRecords([...run0, ...run1]);

describe("analyzeRecords", () => {
  it("summarizes each run", () => {
    expect(analysis.runs.map((r) => r.seed)).toEqual([100, 101]);
    expect(analysis.runs[0]!.result).toBe("clear");
    expect(analysis.runs[1]!.result).toBe("timeout");
  });

  it("counts the funnel across runs, including the boot frame", () => {
    const menu = analysis.funnel.find((f) => f.milestone === "menu")!;
    const combat = analysis.funnel.find((f) => f.milestone === "combat")!;
    expect(menu.runs).toBe(2);
    expect(menu.pct).toBe(100);
    expect(combat.runs).toBe(1);
    expect(combat.pct).toBe(50);
  });

  it("reports the screen × phase coverage", () => {
    const ctxs = analysis.coverage.map((c) => c.context);
    expect(ctxs).toContain("menu");
    expect(ctxs).toContain("prep|combat/combat");
  });

  it("flags dead keys (tried, never changed)", () => {
    const escape = analysis.deadKeys.find((d) => d.context === "menu" && d.key === "Escape")!;
    expect(escape.tried).toBe(3);
    expect(escape.changeRate).toBe(0);
  });

  it("finds the stall interval with its seed", () => {
    const stall = analysis.stalls.find((s) => s.run_id === "run-0");
    expect(stall).toMatchObject({ seed: 100, start: 1, end: 3, length: 3 });
  });
});

describe("rendering", () => {
  it("marks the markdown down with the run count", () => {
    expect(renderMarkdown(analysis)).toContain("Runs: **2**");
  });

  it("emits machine-readable CSVs", () => {
    const csvs = renderCsvs(analysis);
    expect(Object.keys(csvs)).toEqual(
      expect.arrayContaining(["runs.csv", "coverage.csv", "funnel.csv", "deadkeys.csv", "stalls.csv"]),
    );
    expect(csvs["runs.csv"]).toContain("100,clear,5");
  });
});
