/** In-run i18n slice 2 (2026-12-11) — run intro card, board legend, encounter
 * reason. The contract is ADD-ONLY: every `en` path resolves to the frozen
 * literals, so English output is byte-identical to before the slice. KO is
 * DRAFT, owner review.
 */
import { describe, expect, it } from "vitest";
import { t } from "../src/core/i18n";
import {
  RUN_INTRO,
  renderRunIntro,
  runIntroLines,
  runIntroWidth,
  wrapIntroLines,
} from "../src/renderer/run_intro";
import { BOARD_LEGEND, boardLegend } from "../src/renderer/matrix_board";
import { bypassBlockReason } from "../src/core/state/encounter_verbs";
import type { GameState } from "../src/core/types";
import type { ArcId } from "../src/core/combat/ending_resolver";

const ARCS: readonly ArcId[] = [1, 2, 3, 4, 5];
const text = (grid: ReturnType<typeof renderRunIntro>): string[] =>
  grid.cells.map((row) => row.map((c) => c.char).join(""));

describe("i18n slice 2 — EN output is byte-identical (add-only)", () => {
  it("run intro: en resolves to the frozen RUN_INTRO literals, per arc", () => {
    for (const arc of ARCS) {
      expect(runIntroLines(arc, "en")).toEqual(RUN_INTRO[arc]);
    }
  });

  it("run intro: the EN card still shows the literal title, exit and jack-in line", () => {
    const joined = text(renderRunIntro(1, 80, 50, "CASE")).join("\n");
    expect(joined).toContain("FIRST JACK");
    expect(joined).toContain("PRESS ANY KEY");
    expect(joined).toContain("CASE JACKS IN");
  });

  it("board legend: en resolves to the frozen BOARD_LEGEND", () => {
    expect(boardLegend("en")).toEqual(BOARD_LEGEND);
  });

  it("encounter reason: en is the literal reason and the null case is unchanged", () => {
    const noNode = { matrix: null, currentNodeIndex: 0 } as unknown as GameState;
    expect(bypassBlockReason(noNode, "en")).toBe("No encounter to bypass.");
    const boss = {
      matrix: { nodes: [{ isBoss: true, adjacent: [1] }] },
      currentNodeIndex: 0,
    } as unknown as GameState;
    expect(bypassBlockReason(boss, "en")).toBe("Must BREACH to complete the run.");
    const dead = {
      matrix: { nodes: [{ isBoss: false, adjacent: [] }] },
      currentNodeIndex: 0,
    } as unknown as GameState;
    expect(bypassBlockReason(dead, "en")).toBe("Must BREACH: no adjacent route.");
    const open = {
      matrix: { nodes: [{ isBoss: false, adjacent: [1] }] },
      currentNodeIndex: 0,
    } as unknown as GameState;
    expect(bypassBlockReason(open, "en")).toBeNull();
  });
});

describe("i18n slice 2 — KO renders (draft)", () => {
  it("run intro: the KO title comes from the dictionary", () => {
    const joined = text(renderRunIntro(1, 80, 50, "CASE", null, "ko")).join("\n");
    expect(joined).toContain(t("run_intro.1.title", "ko"));
    expect(joined).not.toContain("FIRST JACK");
    expect(joined).toContain(t("run_intro.any_key", "ko"));
  });

  it("board legend: en and ko each name the descriptive words", () => {
    expect(boardLegend("ko")).toEqual([t("board.legend1", "ko"), t("board.legend2", "ko")]);
    expect(boardLegend("ko")).not.toEqual(BOARD_LEGEND);
  });

  it("encounter reason: ko differs from en for each block case", () => {
    const boss = {
      matrix: { nodes: [{ isBoss: true, adjacent: [1] }] },
      currentNodeIndex: 0,
    } as unknown as GameState;
    expect(bypassBlockReason(boss, "ko")).toBe(t("encounter.bypass_must_breach", "ko"));
    expect(bypassBlockReason(boss, "ko")).not.toBe(bypassBlockReason(boss, "en"));
  });
});

describe("i18n slice 2 — 80x50 / 40x60 width", () => {
  it("the KO intro never spills a line past the grid at either layout", () => {
    for (const [cols, rows] of [
      [80, 50],
      [40, 60],
    ] as const) {
      for (const arc of ARCS) {
        for (const lang of ["en", "ko"] as const) {
          const grid = renderRunIntro(arc, cols, rows, "CASE", null, lang);
          for (const row of text(grid)) {
            expect([...row].length).toBeLessThanOrEqual(cols);
          }
        }
      }
    }
  });

  it("the KO intro body wraps to the intro width like EN", () => {
    for (const arc of ARCS) {
      const width = runIntroWidth(40);
      const [, ...body] = runIntroLines(arc, "ko");
      for (const line of wrapIntroLines(body, width)) {
        expect([...line].length).toBeLessThanOrEqual(width);
      }
    }
  });

  it("the KO board legend still fits the 40x60 card (<= 33 columns)", () => {
    for (const line of boardLegend("ko")) {
      expect([...line].length).toBeLessThanOrEqual(33);
    }
  });
});
