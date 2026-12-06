/** ADR-0373 — keyboard/touch input equivalence over two sessions. */
import { describe, it, expect } from "vitest";
import { analyzeRecords, compareSessions, renderEquivalence } from "../scripts/gamer/analyze";
import type { LogRecord } from "../scripts/gamer/log";
import { VIEWPORT, preRun, stepRecord } from "./gamer_fixtures";

function session(runId: string, rows: Array<{ key: string; change: boolean }>): LogRecord[] {
  const out: LogRecord[] = [
    { kind: "start", run_id: runId, seed: 1, viewport: VIEWPORT, scenario: "s", started_at: "t" },
  ];
  rows.forEach((r, i) =>
    out.push(
      stepRecord({
        run_id: runId,
        seed: 1,
        step: i,
        before: preRun("menu"),
        after: r.change ? preRun("jockey_select") : preRun("menu"),
        keys: [r.key],
        change: r.change,
      }),
    ),
  );
  out.push({
    kind: "summary",
    run_id: runId,
    seed: 1,
    viewport: VIEWPORT,
    result: "timeout",
    steps: rows.length,
    duration_ms: 1,
    final_screen: "menu",
    final_context: "menu",
    milestones: {},
  });
  return out;
}

const keyboard = analyzeRecords(
  session("k", [
    { key: "Enter", change: true },
    { key: "Enter", change: true },
    { key: "Enter", change: true },
    { key: "ArrowUp", change: false },
    { key: "ArrowUp", change: false },
    { key: "ArrowUp", change: false },
  ]),
);
const touch = analyzeRecords(
  session("t", [
    { key: "Enter", change: false }, // touch A never moved -> disagreement
    { key: "Enter", change: false },
    { key: "Enter", change: false },
    { key: "ArrowUp", change: false },
    { key: "ArrowUp", change: false },
    { key: "ArrowUp", change: false },
    { key: "1", change: false }, // touched only here -> not compared
    { key: "1", change: false },
    { key: "1", change: false },
  ]),
);

describe("input equivalence", () => {
  const rows = compareSessions(keyboard, touch);

  it("flags a key both paths tried that only one moved", () => {
    const enter = rows.find((r) => r.context === "menu" && r.key === "Enter")!;
    expect(enter.agree).toBe(false);
    expect(enter.keyChanged).toBe(3);
    expect(enter.touchChanged).toBe(0);
  });

  it("does not flag a key only one path tried", () => {
    const one = rows.find((r) => r.key === "1")!;
    expect(one.agree).toBe(true);
    expect(one.keyTried).toBe(0);
    expect(one.touchTried).toBe(3);
  });

  it("agrees when both tried and both did nothing", () => {
    const up = rows.find((r) => r.context === "menu" && r.key === "ArrowUp")!;
    expect(up.agree).toBe(true);
  });

  it("renders the section with the disagreement count", () => {
    const md = renderEquivalence(rows);
    expect(md).toContain("Input equivalence");
    expect(md).toContain("disagreements: **1**");
  });
});
