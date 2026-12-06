/** Tests for Sprawl Map hub renderer (ADR-0368). */
import { describe, it, expect } from "vitest";
import { renderSprawlMap, SPRAWL_DISTRICTS, getNextDistrictIndex } from "../src/renderer/sprawl_map";
import type { FactionScores } from "../src/core/state/faction_reputation";
import { gridText } from "./view_fixtures";

const DEFAULT_FACTION_SCORES: FactionScores = {
  hosaka: 0,
  maas: 0,
  sense_net: 0,
  ta: 0,
};

function makeView(overrides: Partial<{
  districts: typeof SPRAWL_DISTRICTS;
  selectedDistrictIndex: number;
  factionScores: FactionScores;
  activeContracts: ReadonlyArray<{ districtId: string; missionId: string; title: string }>;
  revealedDungeons: ReadonlySet<string>;
  language: "en" | "ko";
  layout: { cols: number; rows: number; orientation: "portrait" | "landscape" };
}> = {}) {
  return {
    districts: SPRAWL_DISTRICTS,
    selectedDistrictIndex: 0,
    factionScores: DEFAULT_FACTION_SCORES,
    activeContracts: [],
    revealedDungeons: new Set<string>(),
    language: "en" as const,
    layout: { cols: 100, rows: 60, orientation: "landscape" as const },
    ...overrides,
  };
}

function getRowText(
  grid: { cells: ReadonlyArray<ReadonlyArray<{ char: string }>> },
  y: number,
  x: number,
  length: number,
): string {
  let result = "";
  const row = grid.cells[y];
  if (!row) return result;
  for (let i = 0; i < length; i++) {
    result += row[x + i]?.char ?? " ";
  }
  return result;
}

describe("renderSprawlMap", () => {
  it("renders the title 'SPRAWL MAP' centered at top", () => {
    const view = makeView();
    const grid = renderSprawlMap(view);
    const title = "SPRAWL MAP";
    const expectedX = Math.floor((100 - title.length) / 2);
    expect(getRowText(grid, 0, expectedX, title.length)).toBe(title);
  });

  it("renders all five district nodes (unlocked ones show names)", () => {
    const view = makeView();
    const grid = renderSprawlMap(view);
    const text = gridText(grid);
    // Four unlocked districts should show names
    expect(text).toContain("CHIBA CITY");
    expect(text).toContain("SPRAWL CORE");
    expect(text).toContain("NIGHT MARKET");
    expect(text).toContain("MAAS BIOZONE");
    // Freeside is locked (unlocked: false) so it shows █ not name
    expect(text).not.toContain("FREESIDE");
  });

  it("highlights the selected district with ◆ marker", () => {
    const view = makeView({ selectedDistrictIndex: 0 }); // Chiba
    const grid = renderSprawlMap(view);
    // Selected district should have ◆ marker
    // Chiba is at position (10, 10)
    expect(getRowText(grid, 10, 10, 1)).toBe("◆");
  });

  it("shows unselected districts with ◇ marker (or ░ for hidden dungeons)", () => {
    const view = makeView({ selectedDistrictIndex: 1 }); // Sprawl Core
    const grid = renderSprawlMap(view);
    // Chiba (index 0) has a dungeon, not selected, not revealed -> shows ░
    expect(getRowText(grid, 10, 10, 1)).toBe("░");
    // Sprawl Core (index 1) is selected -> shows ◆
    expect(getRowText(grid, 12, 40, 1)).toBe("◆");
    // Night Market (index 3) no dungeon, not selected -> shows ◇
    expect(getRowText(grid, 30, 15, 1)).toBe("◇");
  });

  it("renders connections between districts in landscape mode", () => {
    const view = makeView({ layout: { cols: 100, rows: 60, orientation: "landscape" } });
    const grid = renderSprawlMap(view);
    const text = gridText(grid);
    // Connections should use · character
    expect(text).toContain("·");
  });

  it("renders vertical connections in portrait mode", () => {
    const view = makeView({ layout: { cols: 40, rows: 80, orientation: "portrait" } });
    const grid = renderSprawlMap(view);
    const text = gridText(grid);
    // Portrait connections should use │ and ─
    expect(text).toContain("│");
    expect(text).toContain("─");
  });

  it("shows faction standing in detail panel for selected district", () => {
    const view = makeView({
      selectedDistrictIndex: 0, // Chiba - Sense/Net
      factionScores: { ...DEFAULT_FACTION_SCORES, sense_net: 50 },
    });
    const grid = renderSprawlMap(view);
    const text = gridText(grid);
    // Detail panel should show faction standing
    expect(text).toContain("SENSE_NET");
    expect(text).toContain("50");
  });

  it("shows locked districts as noise (█)", () => {
    const view = makeView({
      districts: SPRAWL_DISTRICTS.map(d =>
        d.id === "freeside" ? { ...d, unlocked: false } : d
      ) as typeof SPRAWL_DISTRICTS,
    });
    const grid = renderSprawlMap(view);
    // Freeside is at (70, 8) - should show █
    expect(getRowText(grid, 8, 70, 1)).toBe("█");
  });

  it("shows hidden dungeons as map noise (░)", () => {
    const view2 = makeView({
      selectedDistrictIndex: 0, // Chiba selected
      revealedDungeons: new Set(),
    });
    const grid2 = renderSprawlMap(view2);
    // Sprawl Core at (40, 12) has dungeon, not selected, not revealed -> shows ░
    expect(getRowText(grid2, 12, 40, 1)).toBe("░");
    // Chiba at (10, 10) has dungeon but IS selected -> shows ◆
    expect(getRowText(grid2, 10, 10, 1)).toBe("◆");
  });

  it("renders detail panel at bottom with district info", () => {
    const view = makeView({ selectedDistrictIndex: 0 });
    const grid = renderSprawlMap(view);
    const text = gridText(grid);
    // Detail panel should be at bottom
    expect(text).toContain("CHIBA CITY");
    expect(text).toContain("neon artery");
  });

  it("shows active contracts in detail panel", () => {
    const view = makeView({
      selectedDistrictIndex: 0,
      activeContracts: [{ districtId: "chiba", missionId: "data_retrieval", title: "Data Retrieval" }],
    });
    const grid = renderSprawlMap(view);
    const text = gridText(grid);
    expect(text).toContain("CONTRACTS:");
    expect(text).toContain("Data Retrieval");
  });

  it("renders controls hint at bottom row", () => {
    const view = makeView();
    const grid = renderSprawlMap(view);
    const hint = "←→↑↓: navigate | ENTER: select | ESC: menu";
    expect(getRowText(grid, 59, 2, hint.length)).toBe(hint);
  });

  it("supports Korean language", () => {
    const view = makeView({ language: "ko" });
    const grid = renderSprawlMap(view);
    const text = gridText(grid);
    expect(text).toContain("스프롤 맵");
    expect(text).toContain("치바 시티");
    expect(text).toContain("이동 | ENTER: 선택 | ESC: 메뉴");
  });
});

describe("getNextDistrictIndex", () => {
  it("returns same index when no other districts in direction", () => {
    const index = getNextDistrictIndex(0, "north", SPRAWL_DISTRICTS);
    expect(index).toBe(0);
  });

  it("moves east from Chiba to Sprawl Core", () => {
    const index = getNextDistrictIndex(0, "east", SPRAWL_DISTRICTS);
    // Chiba (0) at x=10, Sprawl Core (1) at x=40 - east should go to Sprawl Core
    expect(index).toBe(1);
  });

  it("moves south from Chiba to Night Market", () => {
    const index = getNextDistrictIndex(0, "south", SPRAWL_DISTRICTS);
    // Chiba (0) at y=10, Night Market (3) at y=30 - south should go to Night Market
    expect(index).toBe(3);
  });

  it("moves west from Sprawl Core to Chiba", () => {
    const index = getNextDistrictIndex(1, "west", SPRAWL_DISTRICTS);
    expect(index).toBe(0);
  });

  it("moves north from Night Market to Chiba", () => {
    const index = getNextDistrictIndex(3, "north", SPRAWL_DISTRICTS);
    expect(index).toBe(0);
  });

  it("skips locked districts", () => {
    const districts = SPRAWL_DISTRICTS.map(d =>
      d.id === "freeside" ? { ...d, unlocked: false } : d
    ) as typeof SPRAWL_DISTRICTS;
    const index = getNextDistrictIndex(1, "east", districts); // From Sprawl Core east
    // Freeside is locked, should not go there
    expect(index).not.toBe(2); // Freeside index
  });
});