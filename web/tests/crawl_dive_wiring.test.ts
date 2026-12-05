/** ADR-0359 — the dive wiring the pure tests cannot see.
 *
 * `crawl_vault.test.ts` pins the rules; this pins the controller: a route-less
 * ENTER on an un-dived vault launches the in-run crawl, and the crawler never
 * mutates the run's shared `Mission` singleton. Before this file the shipping
 * dive path had no test at all.
 */
import { describe, it, expect } from "vitest";
import { handleGameAction, type GameInputHost } from "../src/app/game_input";
import { startInRunCrawl } from "../src/app/run_lifecycle";
import { handleDungeonInput, type ScreenInputHost } from "../src/app/screen_input";
import type { DungeonCrawler } from "../src/core/dungeon/dungeon_crawler";
import { makeInitialState } from "../src/core/state/state";
import { startingDeck } from "../src/core/state/starting_deck";
import { isCrawlVaultNode } from "../src/core/state/crawl_vault";
import { CRAWL_YIELD_MATERIAL } from "../src/core/dungeon/crawl_yield";
import { loadIceCatalog, loadMissionsCatalog, loadProgramsCatalog } from "../src/core/data_loaders";
import iceJson from "../src/data/ice_types.json" with { type: "json" };
import missionsJson from "../src/data/missions.json" with { type: "json" };
import programsJson from "../src/data/programs.json" with { type: "json" };

const ice = loadIceCatalog(iceJson);
const missions = loadMissionsCatalog(missionsJson);
const programs = loadProgramsCatalog(programsJson);
const mission = Object.values(missions)[0]!;

function freshRun() {
  const baseIce = Object.values(ice)[0]!;
  return makeInitialState(mission, baseIce, startingDeck(programs, "novice"));
}

/** Minimal host: only the members `handleGameAction`/`startInRunCrawl` touch. */
function hostFor(state: ReturnType<typeof freshRun>) {
  return {
    idleSinceMs: 0,
    beatCard: null,
    beatQueue: [],
    tutorialActive: false,
    tutorialOverlay: null,
    matrixEntryHintShown: false,
    matrixTravel: null,
    contractPrepReturn: "menu",
    runIntroArc: null,
    runIntroBeat: null,
    syncGrowthReveal: () => undefined,
    loadAudio: () => Promise.resolve(null),
    state,
    screen: "menu",
    _message: "",
    inventory: state.inventory,
    equipmentLoadout: {},
    ownedEquipment: new Set<string>(),
    recipes: [],
    dungeonCrawler: null,
    crawlInRun: false,
    missions: Object.values(missions),
    iceTypes: ice,
    programs,
    draw: () => undefined,
  } as unknown as GameInputHost & { screen: string; crawlInRun: boolean };
}

describe("the dive is entered from the controller", () => {
  it("a route-less ENTER on an un-dived vault launches the in-run crawl", () => {
    const base = freshRun();
    const vaultIdx = base.matrix!.nodes.findIndex((n) => isCrawlVaultNode(n));
    const state = { ...base, currentNodeIndex: vaultIdx, selectedMatrixNodeIndex: null };
    const host = hostFor(state);

    handleGameAction(host, { type: "confirm" });

    expect(host.screen).toBe("dungeon");
    expect(host.crawlInRun).toBe(true);
    expect(host.dungeonCrawler).not.toBeNull();
  });

  it("does not dive a vault that was already dived", () => {
    const base = freshRun();
    const vaultIdx = base.matrix!.nodes.findIndex((n) => isCrawlVaultNode(n));
    const state = {
      ...base,
      currentNodeIndex: vaultIdx,
      selectedMatrixNodeIndex: null,
      divedVaults: [vaultIdx],
    };
    const host = hostFor(state);

    handleGameAction(host, { type: "confirm" });

    expect(host.screen).not.toBe("dungeon");
    expect(host.crawlInRun).toBe(false);
    expect(host.dungeonCrawler).toBeNull();
  });
});

describe("the crawler never mutates the run's mission", () => {
  it("confirm/cancel write to a copy, not the shared catalog Mission", () => {
    const state = freshRun();
    const host = hostFor(state);
    const originalRunPhase = state.mission.runPhase;

    startInRunCrawl(host);
    host.dungeonCrawler!.confirm();
    host.dungeonCrawler!.cancel();

    // The catalog mission object is untouched.
    expect(state.mission.runPhase).toBe(originalRunPhase);
  });
});

describe("leaving a dive banks into the run", () => {
  /** A crawler stub at a fixed depth; the handler only reads its stats. */
  const crawlerAt = (level: number): DungeonCrawler =>
    ({
      getPlayerStats: () => ({ hp: 100, maxHp: 100, alarm: 0, level, turnCount: 0 }),
      isGameOver: () => false,
      tryMovePlayer: () => true,
      processTurn: () => undefined,
      confirm: () => undefined,
      cancel: () => undefined,
    }) as unknown as DungeonCrawler;

  it("an in-run jack-out adds the depth yield and marks the vault dived", () => {
    const base = freshRun();
    const vaultIdx = base.matrix!.nodes.findIndex((n) => isCrawlVaultNode(n));
    const state = { ...base, currentNodeIndex: vaultIdx };
    const host = {
      ...hostFor(state),
      screen: "dungeon",
      crawlInRun: true,
      dungeonCrawler: crawlerAt(3),
    } as unknown as ScreenInputHost;

    handleDungeonInput(host, { type: "jack_out" });

    expect(host.screen).toBe("menu"); // back on the run board
    expect(host.crawlInRun).toBe(false);
    expect(host.state?.divedVaults).toContain(vaultIdx);
    expect(host.state?.inventory.materials[CRAWL_YIELD_MATERIAL] ?? 0).toBeGreaterThanOrEqual(6);
  });

  it("a flatline in a dive returns to the run, not the title", () => {
    const base = freshRun();
    const vaultIdx = base.matrix!.nodes.findIndex((n) => isCrawlVaultNode(n));
    const state = { ...base, currentNodeIndex: vaultIdx };
    const dead = { ...crawlerAt(1), isGameOver: () => true } as unknown as DungeonCrawler;
    const host = {
      ...hostFor(state),
      screen: "dungeon",
      crawlInRun: true,
      dungeonCrawler: dead,
    } as unknown as ScreenInputHost;

    handleDungeonInput(host, { type: "move_north" });

    expect(host.screen).toBe("menu");
    expect(host.state?.divedVaults).toContain(vaultIdx);
  });
});
