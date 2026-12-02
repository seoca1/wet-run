/**
 * ADR-0354 slice 2 — the fixer's packet is a pure choice.
 *
 * The packet is the story layer of the title menu: what the contact says depends
 * on where the player left off. Prose is not asserted (the copy lives in i18n);
 * the packet ID and its priority order are.
 */
import { describe, expect, it } from "vitest";
import { fixerPacket } from "../src/renderer/menu_fixer";
import type { MenuProfile } from "../src/renderer/menu_profile";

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

describe("fixerPacket", () => {
  it("says nothing to a brand-new profile", () => {
    expect(fixerPacket(profile())).toBeNull();
  });

  it("resumes when a save is waiting", () => {
    const p = fixerPacket(
      profile({ hasSave: true, saveMeta: { missionId: "x", turnCount: 3, savedAt: "" } }),
    );
    expect(p?.id).toBe("resume");
    expect(p?.line).toBe("menu.fixer.resume");
  });

  it("acknowledges a flatline", () => {
    expect(fixerPacket(profile({ runsFinished: 1, lastOutcome: "death" }))?.id).toBe("after_death");
  });

  it("acknowledges an ending", () => {
    expect(fixerPacket(profile({ runsFinished: 1, lastOutcome: "ending" }))?.id).toBe(
      "after_ending",
    );
  });

  it("no longer offers the crawl — the vault lives in-run now (ADR-0359)", () => {
    const p = fixerPacket(profile({ runsFinished: 1, lastOutcome: "none", materials: 0 }));
    expect(p?.id).toBe("first_return");
  });

  it("points at the far grid once it is unlocked", () => {
    expect(
      fixerPacket(profile({ runsFinished: 2, farGridUnlocked: true, materials: 40 }))?.id,
    ).toBe("orbit");
  });

  it("falls back to a plain welcome after a run", () => {
    expect(fixerPacket(profile({ runsFinished: 1, lastOutcome: "none", materials: 40 }))?.id).toBe(
      "first_return",
    );
  });

  it("prefers a save over a flatline when both are true", () => {
    const p = fixerPacket(
      profile({
        hasSave: true,
        saveMeta: { missionId: "x", turnCount: 1, savedAt: "" },
        runsFinished: 1,
        lastOutcome: "death",
      }),
    );
    expect(p?.id).toBe("resume");
  });

  it("always names the speaker key", () => {
    expect(fixerPacket(profile({ hasSave: true }))?.speaker).toBe("menu.fixer.speaker");
  });
});
