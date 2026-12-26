/**
 * ADR-0367 — the portrait layered view.
 *
 * A tall or narrow viewport stacks the screen into two layers: the scene on
 * top (70% of the rows) and the HUD/input band beneath it (30%). A wide
 * viewport keeps the HUD beside the scene, exactly as before.
 *
 * These tests pin the four things the view is made of — when it turns on, that
 * the render pipeline really branches, that the dungeon crops to a window that
 * follows the player, and that the jockey roster scrolls sideways — plus the
 * orientation flip between the two.
 */
// @vitest-environment jsdom

import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  getLayout,
  isLayeredViewport,
  layeredRows,
  layoutForViewport,
  watchLayout,
  LAYERED_MAX_WIDTH,
  SCENE_LAYER_RATIO,
  type Layout,
} from "../src/platform/layout";
import { canvasGeometry } from "../src/renderer/canvas_geometry";
import { AsciiRenderer, LAYERED_HUD_INSET } from "../src/renderer/canvas";
import { renderDungeonMap, renderDungeonUi } from "../src/renderer/dungeon";
import {
  jockeyRosterLines,
  renderJockeyFocus,
  rosterStrip,
} from "../src/renderer/jockey_select";
import {
  graphicNovelLayerLines,
  renderGraphicNovelScreen,
} from "../src/renderer/graphic_novel_screen";
import { JOCKEYS } from "../src/core/state/jockey";
import { createDungeonCrawlerFromMission } from "../src/core/dungeon/dungeon_crawler";
import { takeClippedText } from "../src/core/grid";
import { PALETTE } from "../src/renderer/palette";
import type { Grid } from "../src/core/types";

/** Six handles — the roster ADR-0367 has to stay readable at. */
const SIX = ["CASE", "SIL", "KAS", "MOLLY", "JOHNNY", "RYDELL"] as const;

interface MatchMediaStub {
  matches: boolean;
  media: string;
  onchange: null;
  addEventListener: (...args: unknown[]) => void;
  removeEventListener: (...args: unknown[]) => void;
  addListener: (...args: unknown[]) => void;
  removeListener: (...args: unknown[]) => void;
  dispatchEvent: (...args: unknown[]) => boolean;
}

function setViewport(width: number, height: number): void {
  Object.defineProperty(window, "innerWidth", { value: width, writable: true, configurable: true });
  Object.defineProperty(window, "innerHeight", {
    value: height,
    writable: true,
    configurable: true,
  });
  const stub = (query: string): MatchMediaStub => ({
    matches: query.includes("portrait") ? height > width : false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  });
  Object.defineProperty(window, "matchMedia", {
    value: stub,
    writable: true,
    configurable: true,
  });
}

function lines(grid: Grid): string[] {
  return grid.cells.map((row) => row.map((cell) => cell.char).join(""));
}

describe("ADR-0367 · viewport detection", () => {
  it("takes the layered view when the viewport is taller than it is wide", () => {
    expect(isLayeredViewport(900, true)).toBe(true);
  });

  it("takes the layered view on a narrow viewport even when it is wide", () => {
    expect(isLayeredViewport(LAYERED_MAX_WIDTH, false)).toBe(true);
    expect(isLayeredViewport(LAYERED_MAX_WIDTH - 1, false)).toBe(true);
  });

  it("keeps the side view on a wide landscape viewport", () => {
    expect(isLayeredViewport(LAYERED_MAX_WIDTH + 1, false)).toBe(false);
    expect(isLayeredViewport(1440, false)).toBe(false);
  });

  it("splits the rows 70/30 between the scene and the HUD layer", () => {
    const split = layeredRows(60);
    expect(split.sceneRows).toBe(Math.round(60 * SCENE_LAYER_RATIO));
    expect(split.hudRows).toBe(60 - split.sceneRows);
    expect(split.sceneRows + split.hudRows).toBe(60);
  });

  it.each([1, 2, 3, 10, 50, 80])("keeps both layers non-empty at %i rows", (rows) => {
    const split = layeredRows(rows);
    expect(split.sceneRows + split.hudRows).toBe(rows);
    if (rows >= 2) {
      expect(split.sceneRows).toBeGreaterThan(0);
      expect(split.hudRows).toBeGreaterThan(0);
    }
  });

  it("marks a portrait preset layered and a desktop preset side", () => {
    const phone = layoutForViewport(390, true);
    expect(phone.view).toBe("layered");
    expect(phone.hudRows).toBeGreaterThan(0);
    expect(phone.sceneRows).toBeLessThan(phone.rows);

    const desktop = layoutForViewport(1440, false);
    expect(desktop.view).toBe("side");
    // Nothing stacks in the side view, so the scene owns every row.
    expect(desktop.sceneRows).toBe(desktop.rows);
    expect(desktop.hudRows).toBe(0);
  });

  it("leaves the breakpoint presets themselves unchanged", () => {
    // The layered view re-splits rows and columns; it does not re-tune presets.
    expect([layoutForViewport(320, true).cols, layoutForViewport(320, true).rows]).toEqual([32, 50]);
    expect([layoutForViewport(390, true).cols, layoutForViewport(390, true).rows]).toEqual([40, 60]);
    expect([layoutForViewport(1440, false).cols, layoutForViewport(1440, false).rows]).toEqual([
      100, 60,
    ]);
  });
});

describe("ADR-0367 · portrait ↔ landscape transition", () => {
  beforeEach(() => {
    setViewport(1280, 800);
  });

  it("flips the view when the viewport is turned", () => {
    setViewport(390, 844);
    expect(getLayout().view).toBe("layered");

    setViewport(844, 390);
    expect(getLayout().view).toBe("side");
  });

  it("reports the flip through watchLayout", () => {
    setViewport(390, 844);
    const seen: Layout[] = [];
    const unwatch = watchLayout((next) => seen.push(next));

    setViewport(844, 390);
    window.dispatchEvent(new Event("orientationchange"));

    expect(seen).toHaveLength(1);
    expect(seen[0]?.view).toBe("side");
    expect(seen[0]?.hudRows).toBe(0);

    unwatch();
  });

  it("keeps the same cells across the flip — only the HUD's place moves", () => {
    setViewport(390, 844);
    const portrait = canvasGeometry(getLayout(), { width: 390, height: 844, dpr: 1 });
    setViewport(844, 390);
    const landscape = canvasGeometry(getLayout(), { width: 844, height: 390, dpr: 1 });

    expect(portrait.layout.view).toBe("layered");
    expect(landscape.layout.view).toBe("side");
    // Both fill their viewport, and neither reserves side columns while layered.
    expect([portrait.cssWidth, portrait.cssHeight]).toEqual([390, 844]);
    expect([landscape.cssWidth, landscape.cssHeight]).toEqual([844, 390]);
    expect(portrait.layout.hudCols).toBe(0);
    expect(landscape.layout.hudCols).toBeGreaterThan(0);
    expect(portrait.layout.sceneRows).toBeLessThan(portrait.layout.rows);
    expect(landscape.layout.sceneRows).toBe(landscape.layout.rows);
  });
});

/** jsdom has no 2D context — a stub that records every `fillText` call. */
class FakeCtx {
  font = "";
  calls: Array<[string, number, number, number | undefined]> = [];
  fillRect = (): void => {};
  setTransform = (): void => {};
  save = (): void => {};
  restore = (): void => {};
  translate = (): void => {};
  fillText = (text: string, x: number, y: number, maxWidth?: number): void => {
    this.calls.push([text, x, y, maxWidth]);
  };
  get textBaseline(): string {
    return "";
  }
  set textBaseline(_v: string) {}
  get fillStyle(): string {
    return "";
  }
  set fillStyle(_v: string) {}
}

function makeRenderer(): { renderer: AsciiRenderer; ctx: FakeCtx } {
  const ctx = new FakeCtx();
  const canvas = document.createElement("canvas");
  vi.spyOn(canvas, "getContext").mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  return { renderer: new AsciiRenderer(canvas), ctx };
}

function emptyGrid(width: number, height: number): Grid {
  const cells: { char: string; fg: string; bg: string }[][] = [];
  for (let y = 0; y < height; y++) {
    const row: { char: string; fg: string; bg: string }[] = [];
    for (let x = 0; x < width; x++) {
      row.push({ char: " ", fg: PALETTE.FOREGROUND, bg: PALETTE.BACKGROUND });
    }
    cells.push(row);
  }
  return { width, height, cells, get: () => cells[0]?.[0] ?? null };
}

describe("ADR-0367 · the render pipeline branches", () => {
  beforeEach(() => {
    Object.defineProperty(window, "innerWidth", { value: 390, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 844, configurable: true });
    Object.defineProperty(window, "devicePixelRatio", { value: 1, configurable: true });
    document.body.style.padding = "0px";
  });

  it("draws the HUD beneath the scene in the layered view", () => {
    const { renderer, ctx } = makeRenderer();
    const layout = renderer.resizeGrid(40, 60, 16, "portrait", "small", "layered");

    renderer.render(emptyGrid(layout.cols, layout.sceneRows), ["PLAY LAYER", "HP: 100/100"]);

    const seam = ctx.calls.find((call) => call[0].startsWith("═"));
    expect(seam, "the layered view marks the seam between its layers").toBeDefined();
    // The seam is the first row of the HUD layer.
    expect(seam?.[2]).toBeCloseTo(layout.sceneRows * (844 / layout.rows));
    const first = ctx.calls.find((call) => call[0] === "PLAY LAYER");
    expect(first?.[2]).toBeGreaterThan(seam?.[2] ?? 0);
    // The band spans the scene's full width; its text is inset past the
    // portrait touch D-pad (LAYERED_HUD_INSET of the grid width).
    const cellWidth = 390 / layout.cols;
    const insetCols = Math.round(layout.cols * LAYERED_HUD_INSET);
    expect(first?.[1]).toBeCloseTo(cellWidth * (1 + insetCols));
  });

  it("does not inset the layered band in a landscape viewport", () => {
    const { renderer, ctx } = makeRenderer();
    const layout = renderer.resizeGrid(40, 60, 16, "landscape", "small", "layered");

    renderer.render(emptyGrid(layout.cols, layout.sceneRows), ["PLAY LAYER"]);

    const first = ctx.calls.find((call) => call[0] === "PLAY LAYER");
    // One-cell gutter, no inset: the D-pad is not in the band in landscape.
    expect(first?.[1]).toBeCloseTo(390 / layout.cols);
  });

  it("keeps drawing the HUD beside the scene in the side view", () => {
    const { renderer, ctx } = makeRenderer();
    const layout = renderer.resizeGrid(100, 60, 28, "landscape", "xlarge", "side");

    renderer.render(emptyGrid(layout.cols, layout.rows), ["MAIN MENU"]);

    const hud = ctx.calls.find((call) => call[0] === "MAIN MENU");
    // One column past the grid's right edge, on the grid's first row.
    const cellWidth = 390 / (layout.cols + layout.hudCols);
    expect(hud?.[1]).toBeCloseTo((layout.cols + 1) * cellWidth);
    expect(hud?.[2]).toBeCloseTo(844 / layout.rows);
    expect(ctx.calls.some((call) => call[0].startsWith("═"))).toBe(false);
  });

  it("drops HUD lines that would spill past the band", () => {
    const { renderer, ctx } = makeRenderer();
    const layout = renderer.resizeGrid(40, 60, 16, "portrait", "small", "layered");
    const tooMany = Array.from({ length: 40 }, (_, i) => `LINE ${i}`);

    renderer.render(emptyGrid(layout.cols, layout.sceneRows), tooMany);

    const drawn = ctx.calls.filter((call) => call[0].startsWith("LINE "));
    // One band row is the seam, so the lines own what is left of it.
    expect(drawn.length).toBe(layout.hudRows - 1);
    for (const call of drawn) {
      expect(call[2]).toBeLessThan(844);
    }
  });
});

describe("ADR-0367 · the dungeon crops to a window that follows the player", () => {
  const SEED = 1337;
  /** A grid whose inner area (4×2) is smaller than any generated level. */
  const TINY = [8, 6] as const;

  it("keeps the player on screen when the map is larger than the window", () => {
    const crawler = createDungeonCrawlerFromMission(null, SEED);
    const { width, height } = crawler.state;
    // The window really is smaller than the map, on both axes.
    expect(width).toBeGreaterThan(TINY[0] - 4);
    expect(height).toBeGreaterThan(TINY[1] - 4);

    const text = lines(renderDungeonMap(crawler, TINY[0], TINY[1], { follow: true })).join("");

    expect(text).toContain("@");
  });

  it("keeps the player on screen from every cell of the map", () => {
    const crawler = createDungeonCrawlerFromMission(null, SEED);
    const state = crawler["_state"];
    const { width, height } = state;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        state.playerX = x;
        state.playerY = y;
        const grid = renderDungeonMap(crawler, TINY[0], TINY[1], { follow: true });
        const ats: Array<[number, number]> = [];
        grid.cells.forEach((row, ry) =>
          row.forEach((cell, rx) => {
            if (cell.char === "@") ats.push([rx, ry]);
          }),
        );
        expect(ats, `player at (${x}, ${y}) left the window`).toHaveLength(1);
        // And never on a rail or in the gutter outside the frame.
        const [px, py] = ats[0] ?? [0, 0];
        expect(px).toBeGreaterThanOrEqual(2);
        expect(px).toBeLessThanOrEqual(TINY[0] - 3);
        expect(py).toBeGreaterThanOrEqual(2);
        expect(py).toBeLessThanOrEqual(TINY[1] - 3);
      }
    }
  });

  it("scrolls vertically — the window holds the rows around the player", () => {
    const crawler = createDungeonCrawlerFromMission(null, SEED);
    const state = crawler["_state"];
    // Deep in the map: an anchored window would show only its top-left corner.
    state.playerX = state.width - 1;
    state.playerY = state.height - 1;

    const text = lines(renderDungeonMap(crawler, TINY[0], TINY[1], { follow: true }));

    const playerRow = text.findIndex((row) => row.includes("@"));
    expect(playerRow).toBeGreaterThanOrEqual(2);
    expect(playerRow).toBeLessThanOrEqual(TINY[1] - 3);
    // The frame is drawn last, so the crop never eats a rail.
    expect(text[1]).toContain("╔");
    expect(text[TINY[1] - 2]).toContain("╚");
  });

  it("leaves the side view's anchoring alone", () => {
    const crawler = createDungeonCrawlerFromMission(null, SEED);
    const state = crawler["_state"];
    state.playerX = state.width - 1;
    state.playerY = state.height - 1;

    const anchored = lines(renderDungeonMap(crawler, TINY[0], TINY[1])).join("");
    // Without a camera the window holds the map's top-left corner, so a player
    // deep in the map is off screen — the behaviour ADR-0367 leaves in place
    // for the side view.
    expect(anchored).not.toContain("@");
    expect(lines(renderDungeonMap(crawler, TINY[0], TINY[1], { follow: true })).join("")).toContain(
      "@",
    );
  });

  it("stacks the crawler's stats in the HUD band", () => {
    const crawler = createDungeonCrawlerFromMission(null, SEED);

    const hud = renderDungeonUi(crawler, 56, 42, { follow: true });

    expect(hud[0]).toBe("PLAY LAYER");
    expect(hud.some((line) => line.startsWith("HP: "))).toBe(true);
    // The alarm stays on its own line so the HUD can tint it alone.
    expect(hud.some((line) => line.startsWith("ALM: "))).toBe(true);
    expect(hud[hud.length - 1]).toContain("ENTER");
    // The side view's column is unchanged.
    expect(renderDungeonUi(crawler, 80, 50)[0]).toBe("WET");
  });
});

describe("ADR-0367 · the roster scrolls sideways", () => {
  it("shows every handle when the band is wide enough", () => {
    const strip = rosterStrip(JOCKEYS.map((j) => j.handle), 0, 56);
    for (const jockey of JOCKEYS) expect(strip).toContain(jockey.handle);
    expect(strip).toContain("[CASE]");
  });

  it.each([32, 40, 44, 56])("never exceeds a %i-column band with six handles", (width) => {
    for (let selected = 0; selected < SIX.length; selected++) {
      expect(rosterStrip(SIX, selected, width).length).toBeLessThanOrEqual(width);
    }
  });

  it("always keeps the selected handle inside the window", () => {
    for (let selected = 0; selected < SIX.length; selected++) {
      const strip = rosterStrip(SIX, selected, 40);
      expect(strip, `selection ${selected} fell out of the roster`).toContain(
        `[${SIX[selected]}]`,
      );
    }
  });

  it("marks that there is more roster to either side", () => {
    const first = rosterStrip(SIX, 0, 40);
    expect(first).toContain("›");
    expect(first).not.toContain("‹");

    const last = rosterStrip(SIX, SIX.length - 1, 40);
    expect(last).toContain("‹");
    expect(last).not.toContain("›");
  });

  it("walks the window along as the selection moves", () => {
    const atStart = rosterStrip(SIX, 0, 40);
    const atEnd = rosterStrip(SIX, SIX.length - 1, 40);
    expect(atStart).not.toBe(atEnd);
    expect(atStart).toContain("[CASE]");
    expect(atEnd).toContain("[RYDELL]");
  });

  it("keeps every HUD line inside the band", () => {
    for (const width of [32, 40, 56]) {
      for (const line of jockeyRosterLines(0, width)) {
        expect(line.length).toBeLessThanOrEqual(width);
      }
    }
  });

  it("hands the scene layer to the one selected jockey", () => {
    const grid = renderJockeyFocus(1, 56, 42);
    const text = lines(grid).join("\n");

    expect(text).toContain(JOCKEYS[1]?.handle ?? "");
    // The scene layer is one jockey, not the list — the roster names the rest.
    for (const other of JOCKEYS.filter((_, i) => i !== 1)) {
      expect(text).not.toContain(other.handle);
    }
  });

  it("cuts nothing from the focused jockey at any layered size", () => {
    for (const [cols, rows] of [
      [44, 35],
      [56, 42],
      [70, 56],
    ] as const) {
      for (let selected = 0; selected < JOCKEYS.length; selected++) {
        takeClippedText();
        renderJockeyFocus(selected, cols, rows);
        expect(takeClippedText(), `focus clips at ${cols}x${rows}`).toEqual([]);
      }
    }
  });
});

describe("ADR-0367 · the story screen splits into two layers", () => {
  const view = {
    chapter: { order: 2, title: "The Construct Awakens", speaker: "Dixie" },
    text: "The matrix is grey.",
    dialogueText: "Hey. Hey cowboy. You hear me?",
    progress: 0.42,
    isPaused: false,
  } as const;

  it("gives the whole scene layer to the story when the footer is off", () => {
    takeClippedText();
    const grid = renderGraphicNovelScreen(view, 56, 42, { footer: false });

    expect(takeClippedText()).toEqual([]);
    const text = lines(grid).join("\n");
    expect(text).toContain("Chapter: II");
    expect(text).toContain("The matrix is grey.");
    // Status and keys belong to the HUD layer now.
    expect(text).not.toContain("Progress:");
    expect(text).not.toContain("ESC: exit");
  });

  it("keeps the footer in the grid by default", () => {
    const text = lines(renderGraphicNovelScreen(view, 80, 50)).join("\n");
    expect(text).toContain("Progress: 42%");
    expect(text).toContain("ESC: exit");
  });

  it.each([32, 40, 44, 56])("keeps every HUD line inside a %i-column band", (width) => {
    for (const variant of [view, { ...view, done: true }, { ...view, isPaused: true }]) {
      for (const line of graphicNovelLayerLines(variant, width)) {
        expect(line.length, `"${line}" is too long for ${width}`).toBeLessThanOrEqual(width);
      }
    }
  });

  it("names the layer, the speaker, the status and the keys", () => {
    const hud = graphicNovelLayerLines(view, 56);
    expect(hud[0]).toBe("STORY LAYER");
    expect(hud).toContain("Speaker: Dixie");
    expect(hud).toContain("[PLAYING] Progress: 42%");
    expect(hud[hud.length - 1]).toContain("ESC: exit");
  });
});
