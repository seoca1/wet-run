/**
 * ADR-0315 — the menu grows with the player.
 *
 * Extended 2026-11-28: a destination appears when it has something to offer,
 * not merely when a run has finished. The registry owns the predicates, so the
 * tests read the same table the renderer does.
 */
import { describe, expect, it } from "vitest";
import {
  MENU_OPTIONS,
  visibleDestinations,
  type MenuOption,
} from "../src/renderer/menu_main";
import {
  menuCrawlOffer,
  readMenuProfile,
  recommendedDestination,
  type MenuProfile,
  type MenuProfileStorage,
} from "../src/renderer/menu_profile";

const BASE: MenuProfile = {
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
};

const fixtures = {
  "fresh-menu": BASE,
  save: {
    ...BASE,
    hasSave: true,
    saveMeta: { missionId: "aleph", turnCount: 3, savedAt: "2026-11-28" },
    runsFinished: 1,
    tutorialCompleted: true,
  },
  "save-materials": {
    ...BASE,
    hasSave: true,
    saveMeta: { missionId: "aleph", turnCount: 3, savedAt: "2026-11-28" },
    runsFinished: 1,
    tutorialCompleted: true,
    materials: 4,
  },
  "save-gear": {
    ...BASE,
    hasSave: true,
    saveMeta: { missionId: "aleph", turnCount: 3, savedAt: "2026-11-28" },
    runsFinished: 1,
    tutorialCompleted: true,
    unequippedGear: 1,
  },
  completed: {
    ...BASE,
    runsFinished: 1,
    tutorialCompleted: true,
    lastOutcome: "ending",
    endingsSeen: 1,
    materials: 5,
  },
  "crawl-offer": {
    ...BASE,
    runsFinished: 1,
    tutorialCompleted: true,
    lastOutcome: "death",
    materials: 0,
  },
  "far-grid": {
    ...BASE,
    hasSave: true,
    saveMeta: { missionId: "aleph", turnCount: 3, savedAt: "2026-11-28" },
    runsFinished: 1,
    tutorialCompleted: true,
    farGridUnlocked: true,
  },
} satisfies Record<string, MenuProfile>;

const keys = (profile: MenuProfile): MenuOption[] =>
  visibleDestinations(profile).map((d) => d.key);

describe("ADR-0315 · the menu reveal", () => {
  it("shows only the always-available entries on a fresh menu", () => {
    expect(keys(fixtures["fresh-menu"])).toEqual(["new_run", "tutorial", "settings"]);
  });

  it("hides stubs: HELP and CREDITS are not in the registry's visible set", () => {
    const visible = keys(fixtures["fresh-menu"]);
    expect(visible).not.toContain("help");
    expect(visible).not.toContain("credits");
    expect(visible).not.toContain("hall_of_dead");
    expect(visible).not.toContain("endings");
    expect(visible).not.toContain("stats");
  });

  it("offers CONTINUE only when a save exists", () => {
    expect(keys(fixtures["fresh-menu"])).not.toContain("continue");
    expect(keys(fixtures.save)).toContain("continue");
  });

  it("offers CRAFT only when materials are available", () => {
    expect(keys(fixtures.save)).not.toContain("craft");
    expect(keys(fixtures["save-materials"])).toContain("craft");
  });

  it("offers EQUIPMENT only when something is waiting to be equipped", () => {
    expect(keys(fixtures.save)).not.toContain("equipment");
    expect(keys(fixtures["save-gear"])).toContain("equipment");
  });

  it("offers the crawl only when the hoard cannot pay for the next contract", () => {
    expect(menuCrawlOffer(fixtures.save)).toBe(false);
    expect(menuCrawlOffer(fixtures.completed)).toBe(false);
    expect(menuCrawlOffer(fixtures["crawl-offer"])).toBe(true);
    expect(keys(fixtures["crawl-offer"])).toContain("dungeon_crawl");
  });

  it("does not offer the crawl after a death when the hoard is not empty", () => {
    const death: MenuProfile = {
      ...BASE,
      runsFinished: 1,
      lastOutcome: "death",
      materials: 3,
    };
    expect(menuCrawlOffer(death)).toBe(false);
    expect(keys(death)).not.toContain("dungeon_crawl");
  });

  it("offers the crawl after a death when the hoard is empty", () => {
    const broke: MenuProfile = { ...BASE, runsFinished: 1, lastOutcome: "death" };
    expect(menuCrawlOffer(broke)).toBe(true);
    expect(keys(broke)).toContain("dungeon_crawl");
  });

  it("keeps the registry and the visible table in sync", () => {
    expect(MENU_OPTIONS.length).toBe(13);
  });
});

describe("ADR-0315 · the recommended destination", () => {
  it("recommends CONTINUE when a save exists", () => {
    expect(recommendedDestination(fixtures.save)).toBe("continue");
    expect(recommendedDestination(fixtures["save-materials"])).toBe("continue");
    expect(recommendedDestination(fixtures["save-gear"])).toBe("continue");
  });

  it("recommends NEW RUN on a fresh menu", () => {
    expect(recommendedDestination(fixtures["fresh-menu"])).toBe("new_run");
  });

  it("recommends the crawl when the crawl has something to offer", () => {
    expect(recommendedDestination(fixtures["crawl-offer"])).toBe("dungeon_crawl");
  });

  it("recommends NEW RUN after an ending with a stocked hoard", () => {
    expect(recommendedDestination(fixtures.completed)).toBe("new_run");
  });
});

describe("ADR-0315 · readMenuProfile", () => {
  const storage = (entries: Record<string, string>): MenuProfileStorage => ({
    getItem: (key) => entries[key] ?? null,
    setItem: () => undefined,
  });

  it("reads the last-run outcome and the run count", () => {
    const profile = readMenuProfile(
      storage({
        wetrun_runs_finished: "2",
        wetrun_tutorial_completed: "true",
        wetrun_last_run: JSON.stringify({ outcome: "death", jockey: "case" }),
      }),
      false,
      null,
      false,
    );
    expect(profile.runsFinished).toBe(2);
    expect(profile.tutorialCompleted).toBe(true);
    expect(profile.lastOutcome).toBe("death");
  });

  it("degrades to a fresh profile when the last-run record is corrupt", () => {
    const profile = readMenuProfile(
      storage({ wetrun_last_run: "{not json" }),
      false,
      null,
      false,
    );
    expect(profile.lastOutcome).toBe("none");
    expect(profile.runsFinished).toBe(0);
  });
});
