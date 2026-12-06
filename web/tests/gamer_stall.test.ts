/** ADR-0371 — semantic change and stall detection. */
import { describe, it, expect } from "vitest";
import { changed, findStallIntervals } from "../scripts/gamer/stall";
import { obsWith } from "./gamer_fixtures";

describe("semantic change", () => {
  it("ignores a message-only change (the idle TRACE rewrite)", () => {
    expect(changed(obsWith({ msg: "ok" }), obsWith({ msg: "Cost too high" }))).toBe(false);
  });

  it("sees an HP move", () => {
    expect(changed(obsWith({ hp: 40 }), obsWith({ hp: 31 }))).toBe(true);
  });

  it("sees entering a decision", () => {
    expect(changed(obsWith({ decision: false }), obsWith({ decision: true, verb: null }))).toBe(
      true,
    );
  });
});

describe("findStallIntervals", () => {
  it("finds an interior run of no-ops at or above the minimum", () => {
    const changes = [true, false, false, false, true, false, true];
    expect(findStallIntervals(changes, 3)).toEqual([{ start: 1, end: 3, length: 3 }]);
  });

  it("ignores a run shorter than the minimum", () => {
    expect(findStallIntervals([true, false, true], 3)).toEqual([]);
  });

  it("includes a trailing run", () => {
    expect(findStallIntervals([true, false, false, false], 3)).toEqual([
      { start: 1, end: 3, length: 3 },
    ]);
  });
});
