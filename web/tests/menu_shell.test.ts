/**
 * ADR-0354 slice 2 — the cyberdeck shell surface.
 *
 * The shell is the same registry under a different skin: the title reads as a
 * deck, and the fixer's packet replaces the subtitle when the profile has
 * something to say. The list stays as the fallback, so these tests pin only the
 * shell's differences and its no-clip contract at every layout, including the
 * 32x50 compact phone that the older ADR-0300 suite skipped.
 */
import { describe, expect, it } from "vitest";
import { renderMainMenu } from "../src/renderer/menu";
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

const resume = profile({
  hasSave: true,
  saveMeta: { missionId: "aleph_fragment", turnCount: 11, savedAt: "" },
});

describe("menu shell (ADR-0354 slice 2)", () => {
  it("keeps the plain list when shell is off", () => {
    const text = gridText(
      renderMainMenu(0, 80, 50, false, null, "", false, "en", undefined, resume, false),
    );
    expect(text).toContain("WET RUN");
    expect(text).toContain("Gibson's Sprawl, as a roguelike");
    expect(text).not.toContain("FINN");
  });

  it("shows the deck title and the fixer packet in shell mode", () => {
    const text = gridText(
      renderMainMenu(0, 80, 50, true, resume.saveMeta, "", false, "en", undefined, resume, true),
    );
    expect(text).toContain("WET RUN // DECK 7");
    expect(text).toContain("FINN // INCOMING");
    expect(text).toContain("the line's still warm. pick it up.");
  });

  it("falls back to the subtitle when the profile has nothing to say", () => {
    const text = gridText(
      renderMainMenu(0, 80, 50, false, null, "", false, "en", undefined, profile(), true),
    );
    expect(text).toContain("Gibson's Sprawl, as a roguelike");
    expect(text).not.toContain("FINN");
  });

  it("uses the Korean packet when the language is ko", () => {
    const text = gridText(
      renderMainMenu(0, 80, 50, true, resume.saveMeta, "", false, "ko", undefined, resume, true),
    );
    expect(text).toContain("FINN // 수신");
    expect(text).toContain("라인은 아직 따뜻해");
  });

  it("still shows the situation summary under the packet", () => {
    const text = gridText(
      renderMainMenu(0, 80, 50, true, resume.saveMeta, "", false, "en", undefined, resume, true),
    );
    expect(text).toContain("SAVE · turn 12");
  });
});

describe("menu shell never clips text", () => {
  const layouts = [
    [32, 50],
    [40, 60],
    [60, 40],
    [80, 50],
  ] as const;

  for (const [w, h] of layouts) {
    it(`fits the shell at ${w}x${h}`, () => {
      renderMainMenu(0, w, h, true, resume.saveMeta, "", false, "en", undefined, resume, true);
      expect(takeClippedText()).toEqual([]);
    });
  }
});
