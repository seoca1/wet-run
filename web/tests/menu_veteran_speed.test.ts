/**
 * ADR-0357 slice 5 — the veteran-speed contract.
 *
 * A veteran wants two things fast: resume the run they left, or start the next
 * contract. This pins the menu-side half of that contract — the recommendation
 * always points at a destination that is actually on screen, and when a save is
 * waiting the recommendation is the FIRST visible row (so resuming costs zero
 * navigation keys).
 *
 * The other half — how many keys it actually takes — is measured in
 * `e2e/veteran_speed.spec.ts`, because only a browser knows the real cost.
 */
import { describe, expect, it } from "vitest";
import {
  menuCrawlOffer,
  recommendedDestination,
  type MenuProfile,
} from "../src/renderer/menu_profile";
import { visibleDestinations } from "../src/renderer/menu_registry";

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

const save = { missionId: "aleph_fragment", turnCount: 11, savedAt: "" };

const profiles: Array<[string, MenuProfile]> = [
  ["fresh", profile()],
  ["resume", profile({ hasSave: true, saveMeta: save })],
  ["crawl offer", profile({ runsFinished: 1, materials: 0 })],
  ["returning with parts", profile({ runsFinished: 1, materials: 40 })],
  ["far grid open", profile({ runsFinished: 2, farGridUnlocked: true, materials: 40 })],
  ["after death, broke", profile({ runsFinished: 1, lastOutcome: "death", materials: 0 })],
  ["after ending, funded", profile({ runsFinished: 1, lastOutcome: "ending", materials: 9 })],
];

describe("veteran speed · the recommendation is always takeable", () => {
  it("points at a destination that is on screen, for every profile", () => {
    for (const [name, p] of profiles) {
      const recommended = recommendedDestination(p);
      const visible = visibleDestinations(p).map((d) => d.key);
      expect(visible, `${name}: ${recommended}`).toContain(recommended);
    }
  });

  it("puts CONTINUE first when a save is waiting (zero navigation keys)", () => {
    const p = profile({ hasSave: true, saveMeta: save });
    const visible = visibleDestinations(p);
    expect(recommendedDestination(p)).toBe("continue");
    expect(visible[0]?.key).toBe("continue");
  });

  it("recommends a resume over the crawl even when the hoard is empty", () => {
    const p = profile({ hasSave: true, saveMeta: save, runsFinished: 1, materials: 0 });
    expect(menuCrawlOffer(p)).toBe(false);
    expect(recommendedDestination(p)).toBe("continue");
  });

  it("points at the crawl when a broke veteran has no save", () => {
    const p = profile({ runsFinished: 1, materials: 0 });
    expect(menuCrawlOffer(p)).toBe(true);
    expect(recommendedDestination(p)).toBe("dungeon_crawl");
  });

  it("points at NEW RUN for a funded veteran with no save", () => {
    expect(recommendedDestination(profile({ runsFinished: 1, materials: 40 }))).toBe("new_run");
  });
});
