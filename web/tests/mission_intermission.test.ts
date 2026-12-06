/** ADR-0366 (batch B part 1) — the intermission between a contract's legs.
 *
 * Three layers, because the rule has three homes: the gate is pure, the screen
 * is a pure renderer, and the choice is controller wiring the pure tests cannot
 * see (`main.ts` is outside the harness's import graph, so this is the guard
 * the dive path already has in `crawl_dive_wiring.test.ts`).
 *
 * The gate rule itself is ADR-0369: free while the profile is young, then a
 * faction's standing. The controller reads the profile's `contractsCompleted`
 * from `wetrun_progress`, so the wiring tests seed that key.
 */
import { beforeEach, describe, it, expect } from "vitest";
import {
  DUNGEON_FACTION_SCORE,
  DUNGEON_FREE_CONTRACTS,
  dungeonGateMet,
  intermissionChoices,
} from "../src/core/dungeon/intermission_gate";
import { DEFAULT_FACTION_SCORES } from "../src/core/state/faction_reputation";
import { PERSISTENT_PROGRESS_KEY } from "../src/core/state/persistent_progress";
import { renderMissionIntermission } from "../src/renderer/between_contract";
import { handleGameAction, type GameInputHost } from "../src/app/game_input";
import { handleDungeonInput, type ScreenInputHost } from "../src/app/screen_input";
import type { DungeonCrawler } from "../src/core/dungeon/dungeon_crawler";
import { makeInitialState } from "../src/core/state/state";
import { startingDeck } from "../src/core/state/starting_deck";
import { CRAWL_YIELD_MATERIAL } from "../src/core/dungeon/crawl_yield";
import { loadIceCatalog, loadMissionsCatalog, loadProgramsCatalog } from "../src/core/data_loaders";
import { gridText } from "./view_fixtures";
import iceJson from "../src/data/ice_types.json" with { type: "json" };
import missionsJson from "../src/data/missions.json" with { type: "json" };
import programsJson from "../src/data/programs.json" with { type: "json" };

const ice = loadIceCatalog(iceJson);
const missions = loadMissionsCatalog(missionsJson);
const programs = loadProgramsCatalog(programsJson);
const mission = Object.values(missions)[0]!;

const OPEN = DUNGEON_FACTION_SCORE;
const FREE = DUNGEON_FREE_CONTRACTS;

/** Seed the profile's persistent progress so the controller's gate reads it. */
function seedProgress(contractsCompleted: number, factions = DEFAULT_FACTION_SCORES): void {
  localStorage.setItem(
    PERSISTENT_PROGRESS_KEY,
    JSON.stringify({ factionScores: factions, contractsCompleted }),
  );
}

function freshRun(factionScores = DEFAULT_FACTION_SCORES) {
  const baseIce = Object.values(ice)[0]!;
  return {
    ...makeInitialState(mission, baseIce, startingDeck(programs, "novice")),
    factionScores,
  };
}

/** Minimal host: only the members the pipeline and the crawl handlers touch. */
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
    dungeonAvailable: false,
    intermissionCursor: 0,
    prepCursor: 0,
    prepWalletOutlay: 0,
    runIntroArc: null,
    runIntroBeat: null,
    syncGrowthReveal: () => undefined,
    loadAudio: () => Promise.resolve(null),
    state,
    screen: "contract_prep",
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
  } as unknown as GameInputHost & {
    screen: string;
    crawlInRun: boolean;
    dungeonAvailable: boolean;
    intermissionCursor: number;
  };
}

beforeEach(() => {
  localStorage.clear();
});

describe("the dungeon door is free early, then a faction's standing (ADR-0369)", () => {
  it("reads its two numbers from named constants", () => {
    expect(FREE).toBe(2);
    expect(OPEN).toBe(10);
  });

  it("is free while fewer than the free-contract count are finished", () => {
    // A fresh profile, or one contract in: the dive is always offered.
    expect(dungeonGateMet(DEFAULT_FACTION_SCORES, 0)).toBe(true);
    expect(dungeonGateMet(DEFAULT_FACTION_SCORES, 1)).toBe(true);
  });

  it("needs a faction at the score once the free contracts are spent", () => {
    expect(dungeonGateMet({ ...DEFAULT_FACTION_SCORES, ta: OPEN - 1 }, 2)).toBe(false);
    expect(dungeonGateMet({ ...DEFAULT_FACTION_SCORES, ta: OPEN }, 2)).toBe(true);
    expect(dungeonGateMet({ ...DEFAULT_FACTION_SCORES, ta: OPEN }, 5)).toBe(true);
  });

  it("opens on ANY faction, and never on a hostile one", () => {
    expect(dungeonGateMet({ hosaka: -80, maas: -80, sense_net: -80, ta: OPEN }, 2)).toBe(true);
    expect(dungeonGateMet({ hosaka: -80, maas: -80, sense_net: -80, ta: -80 }, 2)).toBe(false);
  });

  it("reads a missing or corrupt count as a fresh profile (free)", () => {
    expect(dungeonGateMet(DEFAULT_FACTION_SCORES, Number.NaN)).toBe(true);
    expect(dungeonGateMet(DEFAULT_FACTION_SCORES, -5)).toBe(true);
  });

  it("offers the dungeon row only behind the gate", () => {
    expect(intermissionChoices(false)).toEqual(["next_mission"]);
    expect(intermissionChoices(true)).toEqual(["next_mission", "dungeon"]);
  });
});

describe("the intermission screen", () => {
  const render = (dungeonAvailable: boolean, cursor = 0, language: "en" | "ko" = "en") =>
    gridText(
      renderMissionIntermission(
        {
          dungeonAvailable,
          cursor,
          factions: [{ label: "TA", score: OPEN }],
        },
        80,
        50,
        language,
      ),
    );

  it("offers both rows when the door is open, cursor on the next mission", () => {
    const text = render(true);
    expect(text).toContain("MISSION COMPLETE");
    expect(text).toContain("> next mission");
    expect(text).toContain("dungeon crawl");
    expect(text).toContain("TA +10");
    expect(text).toContain("[ENTER] pick");
  });

  it("hides the dungeon row when the door is shut", () => {
    const text = render(false);
    expect(text).toContain("next mission");
    expect(text).not.toContain("dungeon crawl");
  });

  it("moves the cursor with the row", () => {
    const text = render(true, 1);
    expect(text).toContain("> dungeon crawl");
    expect(text).not.toContain("> next mission");
  });

  it("resolves the Korean copy", () => {
    const text = render(true, 0, "ko");
    expect(text).toContain("미션 완료");
    expect(text).toContain("다음 미션으로");
    expect(text).toContain("던전 탐색");
  });

  it("prints nothing that falls off a narrow panel", () => {
    const text = gridText(
      renderMissionIntermission(
        { dungeonAvailable: true, cursor: 0, factions: [{ label: "SENSE_NET", score: OPEN }] },
        40,
        50,
        "en",
      ),
    );
    expect(text).toContain("MISSION COMPLETE");
    expect(text).toContain("next mission");
  });
});

describe("the intermission is entered from the controller", () => {
  it("appears on a young profile with no standing at all (the free path)", () => {
    // contractsCompleted 0 (cleared storage) + default standing → open.
    const host = hostFor(freshRun());

    handleGameAction(host, { type: "confirm" });

    expect(host.screen).toBe("mission_intermission");
    expect(host.dungeonAvailable).toBe(true);
    expect(host.intermissionCursor).toBe(0);
  });

  it("appears past the free contracts when a faction opens the door", () => {
    seedProgress(FREE, { ...DEFAULT_FACTION_SCORES, ta: OPEN });
    const host = hostFor(freshRun({ ...DEFAULT_FACTION_SCORES, ta: OPEN }));

    handleGameAction(host, { type: "confirm" });

    expect(host.screen).toBe("mission_intermission");
    expect(host.dungeonAvailable).toBe(true);
  });

  it("does not appear past the free contracts when no faction reaches the score", () => {
    seedProgress(FREE); // DEFAULT_FACTION_SCORES, all below OPEN
    const host = hostFor(freshRun());

    handleGameAction(host, { type: "confirm" });

    expect(host.screen).toBe("menu"); // `contractPrepReturn`
    expect(host.dungeonAvailable).toBe(false);
  });

  it("skips the advance and still reaches the intermission (ESC spends nothing)", () => {
    const host = hostFor(freshRun());

    handleGameAction(host, { type: "jack_out" });

    expect(host.screen).toBe("mission_intermission");
    expect(host.dungeonAvailable).toBe(true);
  });

  it("ENTER on the default row returns to the run's board", () => {
    const host = hostFor(freshRun());
    handleGameAction(host, { type: "confirm" });

    handleGameAction(host, { type: "confirm" });

    expect(host.screen).toBe("menu");
    expect(host.dungeonCrawler).toBeNull();
    expect(host.crawlInRun).toBe(false);
  });

  it("ESC keeps the default — the next leg, never the dive", () => {
    const host = hostFor(freshRun());
    handleGameAction(host, { type: "confirm" });
    handleGameAction(host, { type: "move_south" });
    expect(host.intermissionCursor).toBe(1);

    handleGameAction(host, { type: "jack_out" });

    expect(host.screen).toBe("menu");
    expect(host.crawlInRun).toBe(false);
  });

  it("the cursor wraps over the two rows", () => {
    const host = hostFor(freshRun());
    handleGameAction(host, { type: "confirm" });

    handleGameAction(host, { type: "move_south" });
    expect(host.intermissionCursor).toBe(1);
    handleGameAction(host, { type: "move_south" });
    expect(host.intermissionCursor).toBe(0);
    handleGameAction(host, { type: "move_north" });
    expect(host.intermissionCursor).toBe(1);
  });

  it("ENTER on the dungeon row dives the run's own crawl", () => {
    const host = hostFor(freshRun());
    handleGameAction(host, { type: "confirm" });
    handleGameAction(host, { type: "move_south" });

    handleGameAction(host, { type: "confirm" });

    expect(host.screen).toBe("dungeon");
    expect(host.crawlInRun).toBe(true);
    expect(host.dungeonCrawler).not.toBeNull();
  });

  it("the dive banks into the run and hands the board back", () => {
    const host = hostFor(freshRun());
    handleGameAction(host, { type: "confirm" });
    handleGameAction(host, { type: "move_south" });
    handleGameAction(host, { type: "confirm" });
    // A crawler stub at a fixed depth; the handler only reads its stats.
    host.dungeonCrawler = {
      getPlayerStats: () => ({ hp: 100, maxHp: 100, alarm: 0, level: 3, turnCount: 0 }),
      isGameOver: () => false,
      tryMovePlayer: () => true,
      processTurn: () => undefined,
      confirm: () => undefined,
      cancel: () => undefined,
    } as unknown as DungeonCrawler;

    handleDungeonInput(host as unknown as ScreenInputHost, { type: "jack_out" });

    expect(host.screen).toBe("menu"); // back on the run board
    expect(host.crawlInRun).toBe(false);
    expect(host.state?.inventory.materials[CRAWL_YIELD_MATERIAL] ?? 0).toBeGreaterThanOrEqual(6);
  });
});
