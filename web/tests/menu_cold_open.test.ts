/**
 * ADR-0356 slice 4 — cold-open scenes.
 *
 * A cold-open plays once per milestone, before the palette, and is skipped with
 * one key. The choice is pure; the "played once" bookkeeping is storage. Prose
 * is not asserted; the scene ID and the consumption rule are.
 */
import { describe, expect, it } from "vitest";
import {
  COLD_OPEN_SEEN_KEY,
  markColdOpenSeen,
  menuColdOpen,
  readColdOpenSeen,
  renderColdOpen,
} from "../src/renderer/menu_cold_open";
import type { MenuProfile } from "../src/renderer/menu_profile";
import { takeClippedText } from "../src/core/grid";
import { gridText } from "./view_fixtures";

function profile(over: Partial<MenuProfile> = {}): MenuProfile {
  return {
    hasSave: false,
    saveMeta: null,
    farGridUnlocked: false,
    runsFinished: 0,
    tutorialCompleted: false,
    materials: 0,
    unequippedGear: 0,
    deadJockeys: 0,
    endingsSeen: 0,
    lastOutcome: "none",
    ...over,
  };
}

const NONE: ReadonlySet<never> = new Set();

describe("menuColdOpen", () => {
  it("says nothing to a brand-new profile", () => {
    expect(menuColdOpen(profile(), NONE)).toBeNull();
  });

  it("never interrupts a resume", () => {
    const due = menuColdOpen(
      profile({
        hasSave: true,
        saveMeta: { missionId: "x", turnCount: 1, savedAt: "" },
        runsFinished: 1,
        lastOutcome: "ending",
      }),
      NONE,
    );
    expect(due).toBeNull();
  });

  it("opens on the flatline after a death", () => {
    expect(menuColdOpen(profile({ runsFinished: 1, lastOutcome: "death" }), NONE)?.id).toBe(
      "after_death",
    );
  });

  it("opens on the ending after a win", () => {
    expect(menuColdOpen(profile({ runsFinished: 1, lastOutcome: "ending" }), NONE)?.id).toBe(
      "after_ending",
    );
  });

  it("prefers the far grid once the ending scene has been seen", () => {
    const p = profile({ runsFinished: 2, lastOutcome: "ending", farGridUnlocked: true });
    expect(menuColdOpen(p, new Set(["after_ending"]))?.id).toBe("orbit");
  });

  it("falls back to the return scene", () => {
    expect(menuColdOpen(profile({ runsFinished: 1, materials: 5 }), NONE)?.id).toBe("first_return");
  });

  it("does not replay a scene that has been seen", () => {
    const p = profile({ runsFinished: 1, lastOutcome: "death" });
    expect(menuColdOpen(p, new Set(["after_death"]))?.id).not.toBe("after_death");
  });

  it("returns null once every due scene has been seen", () => {
    const p = profile({ runsFinished: 1, lastOutcome: "death" });
    const seen = new Set(["after_death", "first_return"] as const);
    expect(menuColdOpen(p, seen)).toBeNull();
  });
});

describe("cold-open seen storage", () => {
  const storage = (entries: Record<string, string> = {}) => {
    const map = { ...entries };
    return {
      getItem: (key: string) => map[key] ?? null,
      setItem: (key: string, value: string) => {
        map[key] = value;
      },
      raw: () => map[COLD_OPEN_SEEN_KEY] ?? null,
    };
  };

  it("degrades to empty on corrupt JSON", () => {
    expect([...readColdOpenSeen(storage({ [COLD_OPEN_SEEN_KEY]: "{oops" }))]).toEqual([]);
  });

  it("round-trips a marked scene", () => {
    const s = storage();
    markColdOpenSeen(s, "after_death");
    expect([...readColdOpenSeen(s)]).toEqual(["after_death"]);
    markColdOpenSeen(s, "orbit");
    expect([...readColdOpenSeen(s)].sort()).toEqual(["after_death", "orbit"]);
  });

  it("ignores unknown ids in stored data", () => {
    const s = storage({ [COLD_OPEN_SEEN_KEY]: JSON.stringify(["after_death", "bogus"]) });
    expect([...readColdOpenSeen(s)]).toEqual(["after_death"]);
  });
});

describe("renderColdOpen never clips text", () => {
  const layouts = [
    [32, 50],
    [40, 60],
    [60, 40],
    [80, 50],
  ] as const;

  for (const [w, h] of layouts) {
    it(`fits the flatline scene at ${w}x${h}`, () => {
      const scene = menuColdOpen(profile({ runsFinished: 1, lastOutcome: "death" }), NONE);
      expect(scene).not.toBeNull();
      takeClippedText();
      renderColdOpen(scene!, w, h, "en");
      expect(takeClippedText()).toEqual([]);
    });
  }

  it("draws the headline and the one-key exit", () => {
    const scene = menuColdOpen(profile({ runsFinished: 1, lastOutcome: "death" }), NONE)!;
    const text = gridText(renderColdOpen(scene, 80, 50, "en"));
    expect(text).toContain("THE LINE IS STILL WARM");
    expect(text).toContain("[ENTER] take the line");
    expect(text).toContain("[ESC]   skip");
  });

  it("resolves the Korean copy when asked", () => {
    const scene = menuColdOpen(profile({ runsFinished: 1, lastOutcome: "death" }), NONE)!;
    const text = gridText(renderColdOpen(scene, 80, 50, "ko"));
    expect(text).toContain("라인은 아직 따뜻하다");
  });
});
