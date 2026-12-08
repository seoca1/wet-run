/** ADR-0371 — the gamer viewer: option parsing and overlay text. */
import { describe, it, expect } from "vitest";
import { parseArgs, parseGradeSpec, DEFAULT_HEADED_DELAY_MS, DESKTOP, PORTRAIT } from "../scripts/gamer/args";
import { viewerText } from "../scripts/gamer/viewer";

describe("parseArgs", () => {
  it("defaults to a 5-run headless session with no delay", () => {
    const a = parseArgs([]);
    expect(a.runs).toBe(5);
    expect(a.headless).toBe(true);
    expect(a.delayMs).toBe(0);
    expect(a.viewport).toEqual(DESKTOP);
    expect(a.build).toBe(true);
  });

  it("a headed run defaults to a watchable pace", () => {
    const a = parseArgs(["--headed"]);
    expect(a.headless).toBe(false);
    expect(a.delayMs).toBe(DEFAULT_HEADED_DELAY_MS);
  });

  it("--delay wins, headed or not", () => {
    expect(parseArgs(["--headed", "--delay", "0"]).delayMs).toBe(0);
    expect(parseArgs(["--headed", "--delay", "10"]).delayMs).toBe(10);
    expect(parseArgs(["--delay", "50"]).delayMs).toBe(50); // headless but explicit
  });

  it("parses the rest of the flags", () => {
    const a = parseArgs([
      "--runs",
      "2",
      "--seed",
      "42",
      "--max-steps",
      "9",
      "--viewport",
      "portrait-touch",
      "--no-build",
      "--out",
      "somewhere",
    ]);
    expect(a.runs).toBe(2);
    expect(a.seedBase).toBe(42);
    expect(a.maxSteps).toBe(9);
    expect(a.viewport).toEqual(PORTRAIT);
    expect(a.build).toBe(false);
    expect(a.outDir).toBe("somewhere");
  });

  it("never runs fewer than one seed", () => {
    expect(parseArgs(["--runs", "0"]).runs).toBe(1);
  });
});

describe("viewerText", () => {
  it("shows seed, step, key, screen/phase and stall", () => {
    const text = viewerText({
      seed: 7,
      step: 12,
      keys: ["ArrowDown"],
      screen: "prep",
      phase: "matrix/approach",
      stall: 3,
      reason: "policy prep|matrix/approach → ArrowDown",
    });
    expect(text).toContain("seed 7  step 12");
    expect(text).toContain("key  ArrowDown");
    expect(text).toContain("scr  prep matrix/approach");
    expect(text).toContain("stall 3");
    expect(text).toContain("policy prep|matrix/approach → ArrowDown");
  });

  it("shows a dash for a boot frame and the bare screen when the phase is null", () => {
    const text = viewerText({
      seed: 1,
      step: 0,
      keys: [],
      screen: "dungeon",
      phase: null,
      stall: 0,
      reason: "boot",
    });
    expect(text).toContain("key  —");
    expect(text).toContain("scr  dungeon\n");
  });
});

describe("parseArgs — input path (ADR-0373)", () => {
  it("a touch viewport drives touch controls, a desktop one drives keys", () => {
    expect(parseArgs(["--viewport", "portrait-touch"]).inputKind).toBe("touch");
    expect(parseArgs([]).inputKind).toBe("key");
  });

  it("--input overrides the viewport default", () => {
    expect(parseArgs(["--viewport", "portrait-touch", "--input", "key"]).inputKind).toBe("key");
    expect(parseArgs(["--input", "touch"]).inputKind).toBe("touch");
  });

  it("--equivalence is off by default and on when asked", () => {
    expect(parseArgs([]).equivalence).toBe(false);
    expect(parseArgs(["--equivalence"]).equivalence).toBe(true);
  });
});

describe("parseArgs — grade (ADR-0374)", () => {
  it("parses a grade spec", () => {
    expect(parseGradeSpec("low")).toBe("low");
    expect(parseGradeSpec("mid")).toBe("mid");
    expect(parseGradeSpec("high")).toBe("high");
    expect(parseGradeSpec("3")).toBe(3);
    expect(parseGradeSpec("nope")).toBeNull();
  });

  it("carries the grade flags", () => {
    const a = parseArgs([
      "--grade",
      "mid",
      "--grade-matrix",
      "--write-baseline",
      "b.json",
      "--compare",
      "c.json",
    ]);
    expect(a.gradeSpec).toBe("mid");
    expect(a.gradeMatrix).toBe(true);
    expect(a.writeBaseline).toBe("b.json");
    expect(a.compare).toBe("c.json");
  });

  it("defaults to no grade lock and no matrix", () => {
    const a = parseArgs([]);
    expect(a.gradeSpec).toBeUndefined();
    expect(a.gradeMatrix).toBe(false);
  });
});

describe("parseArgs — --grades filter (grade-death analysis)", () => {
  it("parses a comma list of absolute grades", () => {
    expect(parseArgs(["--grade-matrix", "--grades", "3,4"]).grades).toEqual([3, 4]);
    expect(parseArgs(["--grades", "1, 5"]).grades).toEqual([1, 5]);
  });

  it("drops non-numeric entries and leaves it undefined when absent", () => {
    expect(parseArgs(["--grades", "3,x,0"]).grades).toEqual([3]);
    expect(parseArgs([]).grades).toBeUndefined();
  });
});

describe("parseArgs — loot policy (ADR-0377)", () => {
  it("defaults to value and accepts card", () => {
    expect(parseArgs([]).lootPolicy).toBe("value");
    expect(parseArgs(["--loot-policy", "card"]).lootPolicy).toBe("card");
    expect(parseArgs(["--loot-policy", "value"]).lootPolicy).toBe("value");
  });
});
