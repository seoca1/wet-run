/** ADR-0374 — the grade matrix: aggregation, baseline, comparison, targeting. */
import { describe, it, expect } from "vitest";
import {
  analyzeRecords,
  baselineDoc,
  compareBaseline,
  gradeMatrix,
  gradeMatrixCsv,
  renderComparison,
  renderGradeMatrix,
} from "../scripts/gamer/analyze";
import { pickGradeIndex, missionSelectKey } from "../scripts/gamer/brain";
import type { LogRecord } from "../scripts/gamer/log";
import { VIEWPORT, obsWith, preRun, stepRecord } from "./gamer_fixtures";

function run(
  runId: string,
  seed: number,
  grade: number,
  result: "clear" | "death",
  endContext: string,
): LogRecord[] {
  return [
    { kind: "start", run_id: runId, seed, viewport: VIEWPORT, scenario: "s", started_at: "t", grade },
    stepRecord({
      run_id: runId,
      seed,
      step: 0,
      before: preRun("menu"),
      after:
        result === "clear"
          ? preRun("between_contract")
          : obsWith({ runPhase: "dead", phase: "defeat" }, "menu"),
      keys: ["Enter"],
      change: true,
    }),
    {
      kind: "summary",
      run_id: runId,
      seed,
      viewport: VIEWPORT,
      result,
      steps: 1,
      duration_ms: 1,
      final_screen: "menu",
      final_context: endContext,
      milestones: {},
    },
  ];
}

const analysis = analyzeRecords([
  ...run("g1-a", 1, 1, "clear", "between_contract"),
  ...run("g1-b", 2, 1, "death", "menu|dead/defeat"),
  ...run("g3-a", 1, 3, "death", "menu|dead/defeat"),
]);

describe("grade matrix", () => {
  it("aggregates runs by their pinned grade", () => {
    const rows = gradeMatrix(analysis);
    expect(rows.map((r) => r.grade)).toEqual([1, 3]);
    expect(rows[0]).toMatchObject({ total: 2, clear: 1, death: 1 });
    expect(rows[1]).toMatchObject({ total: 1, clear: 0, death: 1 });
    expect(rows[0]!.endContexts["menu|dead/defeat"]).toBe(1);
  });

  it("renders markdown and csv", () => {
    expect(renderGradeMatrix(gradeMatrix(analysis), "meta")).toContain("Gamer grade matrix");
    expect(gradeMatrixCsv(gradeMatrix(analysis))).toContain("grade,runs,clear");
  });

  it("compares the current run against a baseline", () => {
    const rows = gradeMatrix(analysis);
    const base = baselineDoc(rows, [1, 2]);
    const cmp = compareBaseline(rows, base);
    expect(cmp.every((c) => c.clearDelta === 0 && c.stepsDelta === 0)).toBe(true);
    expect(renderComparison(cmp)).toContain("Comparison vs baseline");
  });
});

describe("grade targeting", () => {
  it("picks the row closest to the target grade", () => {
    expect(pickGradeIndex([5, 4, 2, 3], 3)).toBe(3);
    expect(pickGradeIndex([5, 4, 2, 3], 4)).toBe(1);
    // No target keeps the default: the lowest grade.
    expect(pickGradeIndex([5, 4, 2, 3])).toBe(2);
  });

  it("walks the cursor to the target row, then confirms", () => {
    const ms = { selected: 0, grades: [5, 4, 2, 3] };
    expect(missionSelectKey(ms, 3)).toBe("ArrowDown");
    expect(missionSelectKey({ selected: 3, grades: ms.grades }, 3)).toBe("Enter");
  });
});
