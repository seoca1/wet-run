/** ADR-0358 — the crawl's yield, and the screen that banks it.
 *
 * The crawl was the one thing the menu offers a broke player, and it paid
 * nothing. These tests pin the replacement contract: depth is the yield, the
 * entry floor yields nothing (so entering and leaving cannot mint materials),
 * and both exits — flatline and jack-out — bank what the crawl pulled.
 */
import { describe, it, expect, beforeEach } from "vitest";
import type { DungeonCrawler } from "../src/core/dungeon/dungeon_crawler";
import { bankCrawlYield, crawlYield, CRAWL_YIELD_MATERIAL } from "../src/core/dungeon/crawl_yield";
import { handleDungeonInput, type ScreenInputHost } from "../src/app/screen_input";
import type { Inventory } from "../src/core/types";

function inventory(materials: Readonly<Record<string, number>> = {}): Inventory {
  return { credits: 0, materials, programs: [] };
}

/** A crawler stub: the handler only needs stats, movement and the death flag. */
function stubCrawler(options: { level: number; dead?: boolean }): DungeonCrawler {
  return {
    getPlayerStats: () => ({
      hp: options.dead ? 0 : 100,
      maxHp: 100,
      alarm: 0,
      level: options.level,
      turnCount: 0,
    }),
    isGameOver: () => options.dead === true,
    tryMovePlayer: () => true,
    processTurn: () => undefined,
    confirm: () => undefined,
    cancel: () => undefined,
  } as unknown as DungeonCrawler;
}

function host(crawler: DungeonCrawler, materials: Readonly<Record<string, number>> = {}) {
  const state = {
    screen: "dungeon" as ScreenInputHost["screen"],
    _message: "",
    inventory: inventory(materials),
    equipmentLoadout: {},
    ownedEquipment: new Set<string>(),
    recipes: [],
    dungeonCrawler: crawler,
    draw: () => undefined,
  };
  return state as unknown as ScreenInputHost & { screen: string; _message: string };
}

describe("crawlYield", () => {
  it("pays two data fragments per floor below the entry", () => {
    expect(crawlYield(1)).toEqual({ [CRAWL_YIELD_MATERIAL]: 2 });
    expect(crawlYield(3)).toEqual({ [CRAWL_YIELD_MATERIAL]: 6 });
  });

  it("pays nothing on the entry floor", () => {
    expect(crawlYield(0)).toEqual({});
  });

  it("degrades on nonsense input instead of throwing", () => {
    expect(crawlYield(-2)).toEqual({});
    expect(crawlYield(Number.NaN)).toEqual({});
    expect(crawlYield(Number.POSITIVE_INFINITY)).toEqual({});
  });

  it("floors a fractional depth", () => {
    expect(crawlYield(2.9)).toEqual({ [CRAWL_YIELD_MATERIAL]: 4 });
  });
});

describe("bankCrawlYield", () => {
  it("adds the yield to what the hoard already held", () => {
    const banked = bankCrawlYield(inventory({ [CRAWL_YIELD_MATERIAL]: 2 }), 3);
    expect(banked.materials).toEqual({ [CRAWL_YIELD_MATERIAL]: 8 });
  });

  it("returns the same object when there is nothing to bank", () => {
    const before = inventory({ ice_shard: 1 });
    expect(bankCrawlYield(before, 0)).toBe(before);
  });

  it("keeps other materials untouched", () => {
    const banked = bankCrawlYield(inventory({ ice_shard: 4 }), 2);
    expect(banked.materials).toEqual({ ice_shard: 4, [CRAWL_YIELD_MATERIAL]: 4 });
  });
});

describe("handleDungeonInput — banking on exit", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("banks the depth on a flatline and returns to the menu", () => {
    const h = host(stubCrawler({ level: 2, dead: true }));
    handleDungeonInput(h, { type: "move_north" });
    expect(h.screen).toBe("menu");
    expect(h.dungeonCrawler).toBeNull();
    expect(h.inventory.materials).toEqual({ [CRAWL_YIELD_MATERIAL]: 4 });
    expect(h._message).toContain("FLATLINE");
  });

  it("banks the depth on jack-out", () => {
    const h = host(stubCrawler({ level: 3 }));
    handleDungeonInput(h, { type: "jack_out" });
    expect(h.screen).toBe("menu");
    expect(h.inventory.materials).toEqual({ [CRAWL_YIELD_MATERIAL]: 6 });
  });

  it("leaves the hoard alone when the player never descended", () => {
    const h = host(stubCrawler({ level: 0 }));
    handleDungeonInput(h, { type: "jack_out" });
    expect(h.screen).toBe("menu");
    expect(h.inventory.materials).toEqual({});
  });

  it("writes the banked hoard to storage", () => {
    const h = host(stubCrawler({ level: 1 }));
    handleDungeonInput(h, { type: "jack_out" });
    expect(JSON.parse(localStorage.getItem("wetrun_materials") ?? "{}")).toEqual({
      [CRAWL_YIELD_MATERIAL]: 2,
    });
  });

  it("cancel does not leave the screen", () => {
    const h = host(stubCrawler({ level: 2 }));
    handleDungeonInput(h, { type: "cancel" });
    expect(h.screen).toBe("dungeon");
    expect(h.dungeonCrawler).not.toBeNull();
  });
});
