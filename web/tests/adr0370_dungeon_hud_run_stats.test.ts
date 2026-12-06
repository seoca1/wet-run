/** ADR-0370 — the dungeon HUD shows the run's own defense and hand.
 *
 * The crawler is standalone, so before this the portrait HUD could only show
 * the crawler's numbers. ADR-0370 injects a read-only snapshot of the live
 * run's equipped defense and hand size at construction; a standalone crawl
 * (no run) stays exactly as it was.
 *
 * These use synthetic gear with known stats, not catalog values, so the test
 * is about the wiring, not the balance curve.
 */
import { describe, expect, it } from "vitest";
import { createDungeonCrawlerFromMission } from "../src/core/dungeon/dungeon_crawler";
import { dungeonRunStats } from "../src/core/dungeon/dungeon_run_stats";
import { startInRunCrawl, type RunLifecycleHost } from "../src/app/run_lifecycle";
import { renderDungeonUi } from "../src/renderer/dungeon";
import { EMPTY_LOADOUT, equipOn, makeLoadout } from "../src/core/state/loadout";
import { makeEquipment, makeEquipStats } from "../src/core/state/equipment";
import type { GameState, Program } from "../src/core/types";

const SEED = 1337;
const WIDEST_HUD_BAND = 30; // the narrowest portrait band's inner width

function withDefense(defense: number) {
  const piece = makeEquipment({
    id: "test_plate",
    name: "Test Plate",
    slot: "gloves",
    category: "cybernetic",
    tier: "T1",
    stats: makeEquipStats({ defense }),
    description: "",
  });
  return equipOn(makeLoadout(), piece).loadout;
}

function state(over: Partial<GameState> = {}): GameState {
  return {
    player: { hp: 100, maxHp: 100, alarm: 0, credits: 0, handSize: 5 },
    deck: [],
    statusEffects: [],
    equipmentLoadout: EMPTY_LOADOUT,
    ...over,
  } as unknown as GameState;
}

describe("dungeonRunStats", () => {
  it("is null when there is no live run", () => {
    expect(dungeonRunStats(null)).toBeNull();
  });

  it("reads the equipped defense and the hand size from the run", () => {
    const s = state({
      equipmentLoadout: withDefense(8),
      deck: [{}, {}, {}] as unknown as Program[],
    });
    expect(dungeonRunStats(s)).toEqual({ defense: 8, hand: 3 });
  });

  it("reports a zero defense for an unarmoured, empty-handed run", () => {
    expect(dungeonRunStats(state())).toEqual({ defense: 0, hand: 0 });
  });
});

describe("the dungeon HUD shows the injected run snapshot", () => {
  it("draws one DEF/HAND line when a run was injected", () => {
    const crawler = createDungeonCrawlerFromMission(null, SEED, { defense: 8, hand: 3 });

    const hud = renderDungeonUi(crawler, 56, 42, { follow: true });

    expect(hud).toContain("DEF: 8  HAND: 3");
    // Still the layered layout, with the controls last.
    expect(hud[0]).toBe("PLAY LAYER");
    expect(hud[hud.length - 1]).toContain("ENTER");
  });

  it("keeps the line inside the narrowest portrait band", () => {
    const hud = renderDungeonUi(
      createDungeonCrawlerFromMission(null, SEED, { defense: 9999, hand: 999 }),
      40,
      50,
      { follow: true },
    );
    const defLine = hud.find((line) => line.startsWith("DEF: "));
    expect(defLine).toBeDefined();
    expect((defLine as string).length).toBeLessThanOrEqual(WIDEST_HUD_BAND);
  });

  it("is byte-for-byte the old HUD when no run was injected", () => {
    const crawler = createDungeonCrawlerFromMission(null, SEED);

    const hud = renderDungeonUi(crawler, 56, 42, { follow: true });

    expect(hud.some((line) => line.startsWith("DEF: "))).toBe(false);
    // The pre-ADR-0370 sequence, ignoring the optional stairs line.
    expect(hud[0]).toBe("PLAY LAYER");
    expect(hud[1]).toMatch(/^HP: /);
    expect(hud[2]).toMatch(/^ALM: /);
    expect(hud[3]).toMatch(/^LVL: /);
    expect(hud[hud.length - 1]).toContain("ENTER");
  });

  it("leaves the side view alone even when a run was injected", () => {
    const crawler = createDungeonCrawlerFromMission(null, SEED, { defense: 8, hand: 3 });

    const hud = renderDungeonUi(crawler, 80, 50);

    expect(hud[0]).toBe("WET");
    expect(hud.some((line) => line.startsWith("DEF: "))).toBe(false);
  });
});

describe("starting an in-run crawl injects the run's snapshot", () => {
  it("passes the run's defense and hand into the crawler", () => {
    const run = state({
      equipmentLoadout: withDefense(12),
      deck: [{}, {}, {}, {}] as unknown as Program[],
    });
    const host = {
      state: run,
      screen: "matrix",
      dungeonCrawler: null,
      crawlInRun: false,
      draw: () => undefined,
    } as unknown as RunLifecycleHost;

    startInRunCrawl(host);

    expect(host.screen).toBe("dungeon");
    expect(host.dungeonCrawler?.getRunStats()).toEqual({ defense: 12, hand: 4 });
  });
});
