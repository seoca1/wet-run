/** ADR-0371 — the gamer log schema round-trips and rejects corrupt lines. */
import { describe, it, expect } from "vitest";
import {
  createLogger,
  decodeJsonl,
  encodeRecord,
  type LogRecord,
  type StepRecord,
  type SummaryRecord,
} from "../scripts/gamer/log";
import type { Observation } from "../scripts/gamer/projection";
import { VIEWPORT, makeObservation } from "./gamer_fixtures";

const OBS: Observation = makeObservation({ screen: "menu", state: null });

const step: StepRecord = {
  kind: "step",
  run_id: "run-0",
  seed: 7,
  step: 3,
  viewport: VIEWPORT,
  input: { keys: ["Enter"], kind: "key" },
  before: OBS,
  after: OBS,
  choice: { reason: "policy menu → Enter", source: "policy" },
  semantic_change: true,
  latency_ms: 42,
  anomalies: ["slow_step"],
};

const summary: SummaryRecord = {
  kind: "summary",
  run_id: "run-0",
  seed: 7,
  viewport: VIEWPORT,
  result: "timeout",
  steps: 4,
  duration_ms: 1200,
  final_screen: "menu",
  final_context: "menu",
  milestones: { menu: 0 },
};

describe("gamer log", () => {
  it("encodes one record as exactly one newline-terminated line", () => {
    const line = encodeRecord(step);
    expect(line.endsWith("\n")).toBe(true);
    expect(line.trimEnd().includes("\n")).toBe(false);
  });

  it("decodes what it encoded", () => {
    const records: LogRecord[] = [
      { kind: "start", run_id: "run-0", seed: 7, viewport: VIEWPORT, scenario: "s", started_at: "t" },
      step,
      summary,
    ];
    const text = records.map(encodeRecord).join("");
    expect(decodeJsonl(text)).toEqual(records);
  });

  it("ignores blank lines", () => {
    expect(decodeJsonl(`${encodeRecord(summary)}\n\n`).length).toBe(1);
  });

  it("names the line number when a line is corrupt", () => {
    // record + its newline, a blank line, then the bad line — line 3.
    expect(() => decodeJsonl(`${encodeRecord(summary)}\n{oops`)).toThrow(/line 3/);
  });

  it("rejects an unknown kind", () => {
    expect(() => decodeJsonl('{"kind":"nope"}')).toThrow(/unknown kind/);
  });

  it("the logger writes encoded records through the sink", () => {
    const lines: string[] = [];
    const log = createLogger((l) => lines.push(l));
    log.start({ run_id: "run-0", seed: 7, viewport: VIEWPORT, scenario: "s", started_at: "t" });
    log.step(step);
    log.summary(summary);
    expect(lines.length).toBe(3);
    expect(decodeJsonl(lines.join("")).map((r) => r.kind)).toEqual(["start", "step", "summary"]);
  });
});
