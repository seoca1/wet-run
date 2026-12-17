/** Stage 4 — the core knows *that* a cell has colours, not *which* colours.
 *
 * The last core-to-shell crossing was `core/grid.ts` importing
 * `renderer/palette` for the default background. Removing it was only safe
 * if the accessibility modes still reached the grid: a high-contrast or
 * colorblind palette re-points the colours at runtime, and a grid built
 * from the frozen core palette would have ignored the player's choice.
 *
 * These tests hold that line:
 *
 *  1. the core does not import the shell
 *  2. the shell's grid wears the *live* palette, so a mode change is visible
 *  3. the core's own grid falls back to the frozen default, for headless use
 */

import { describe, it, expect, beforeEach } from "vitest";
import { makeGrid as makeCoreGrid, setText as setCoreText } from "../src/core/grid";
import { makeGrid, setText } from "../src/renderer/grid";
import { PALETTE, applyPaletteMode, paletteFor } from "../src/renderer/palette";
import { CORE_PALETTE } from "../src/core/contract/color";
import { getHighContrastColors } from "../src/core/state/accessibility";

describe("grid colours (stage 4)", () => {
  beforeEach(() => {
    // Every test starts from the default palette — the mode is global state.
    applyPaletteMode("none", false);
  });

  it("the core's grid falls back to the frozen core palette", () => {
    const grid = makeCoreGrid(2, 2);
    expect(grid.get(0, 0)?.bg).toBe(CORE_PALETTE.BACKGROUND);
    expect(grid.get(0, 0)?.fg).toBe(CORE_PALETTE.FOREGROUND);
  });

  it("the core's grid does not follow the shell's accessibility mode", () => {
    // The core must not know which mode the shell is in — it has no shell.
    // This is why the shell injects the colours instead.
    applyPaletteMode("none", true);
    const grid = makeCoreGrid(2, 2);
    expect(grid.get(0, 0)?.fg).toBe(CORE_PALETTE.FOREGROUND);
    expect(grid.get(0, 0)?.fg).not.toBe(PALETTE.FOREGROUND);
  });

  it("the shell's grid wears the live palette", () => {
    const grid = makeGrid(2, 2);
    expect(grid.get(0, 0)?.bg).toBe(PALETTE.BACKGROUND);
    expect(grid.get(0, 0)?.fg).toBe(PALETTE.FOREGROUND);
  });

  it("a high-contrast mode reaches the shell's grid background", () => {
    applyPaletteMode("none", true);
    const high = getHighContrastColors();
    const grid = makeGrid(2, 2);
    expect(grid.get(0, 0)?.bg).toBe(high.background);
    expect(grid.get(0, 0)?.bg).toBe(PALETTE.BACKGROUND);
  });

  it("a high-contrast mode reaches the shell's grid foreground", () => {
    applyPaletteMode("none", true);
    const grid = makeGrid(2, 2);
    expect(grid.get(0, 0)?.fg).toBe(getHighContrastColors().text);
    // The high-contrast text is not the default text — this is the token
    // that proves the mode reached the grid.
    expect(grid.get(0, 0)?.fg).not.toBe(CORE_PALETTE.FOREGROUND);
  });

  it("a colorblind mode reaches the shell's grid", () => {
    applyPaletteMode("deuteranopia", false);
    const grid = makeGrid(2, 2);
    // Deuteranopia re-hues the semantic colours; the background is left
    // alone, but the grid must still be built from the live palette.
    expect(grid.get(0, 0)?.bg).toBe(paletteFor("deuteranopia").BACKGROUND);
  });

  it("turning the mode off restores the byte-identical default", () => {
    applyPaletteMode("none", true);
    applyPaletteMode("none", false);
    const grid = makeGrid(2, 2);
    expect(grid.get(0, 0)?.bg).toBe(CORE_PALETTE.BACKGROUND);
    expect(grid.get(0, 0)?.fg).toBe(CORE_PALETTE.FOREGROUND);
  });

  it("the shell's setText puts text on the live background", () => {
    applyPaletteMode("none", true);
    const grid = setText(makeGrid(4, 2), 0, 0, "HI", PALETTE.GREEN_NEON);
    expect(grid.get(0, 0)?.bg).toBe(getHighContrastColors().background);
  });

  it("the core's setText falls back to the core background", () => {
    applyPaletteMode("none", true);
    const grid = setCoreText(makeCoreGrid(4, 2), 0, 0, "HI", CORE_PALETTE.GREEN_NEON);
    expect(grid.get(0, 0)?.bg).toBe(CORE_PALETTE.BACKGROUND);
  });

  it("an explicit background still wins", () => {
    const grid = makeGrid(2, 2, "#123456");
    expect(grid.get(0, 0)?.bg).toBe("#123456");
  });
});
