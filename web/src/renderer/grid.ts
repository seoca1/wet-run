/** The renderer's grid builder — a grid that wears the live palette.
 *
 * `core/grid.ts` builds grids from pure data: it knows *that* a cell has a
 * foreground and a background, not *which* colours those are. That split is
 * what keeps the core free of the renderer — but it means the shell has to
 * say which colours it wants, or a colorblind mode would have no effect on
 * the grid's empty cells.
 *
 * This module is the shell's side of that deal: `makeGrid` here is the
 * core's `makeGrid` with the *live* palette injected, so every renderer
 * call site keeps working unchanged and every grid follows the mode the
 * player has chosen.
 *
 * The core's own `makeGrid` stays the fallback for headless callers — a
 * test or a native shell with no accessibility mode to honour.
 */

import {
  makeGrid as makeCoreGrid,
  setText as setCoreText,
  setCell,
  recordClippedText,
  takeClippedText,
  type Grid,
  type GridColors,
} from "../core/grid";
import { PALETTE } from "./palette";

// The grid's other operations are pure and carry no colour, so they pass
// straight through — the shell re-exports them so a renderer has one import
// for the grid it draws on.
export { setCell, recordClippedText, takeClippedText };

/** The colours the live palette currently names. */
export function liveGridColors(): GridColors {
  return { foreground: PALETTE.FOREGROUND, background: PALETTE.BACKGROUND };
}

/**
 * Build an empty grid whose cells wear the live palette.
 *
 * `bgColor` still overrides the background, so a caller that wants a
 * specific backdrop (a panel, a highlight) can ask for one.
 */
export function makeGrid(width: number, height: number, bgColor?: string): Grid {
  return makeCoreGrid(width, height, bgColor ?? PALETTE.BACKGROUND, {
    foreground: PALETTE.FOREGROUND,
    background: PALETTE.BACKGROUND,
  });
}

/**
 * Write a text block whose background wears the live palette.
 *
 * `fg` still defaults to the core palette's green, but a renderer passes
 * its own colour anyway; the background is what the mode changes.
 */
export function setText(
  grid: Grid,
  x: number,
  y: number,
  text: string,
  fg?: string,
  bg?: string,
): Grid {
  return setCoreText(grid, x, y, text, fg, bg ?? PALETTE.BACKGROUND);
}

export type { Grid, GridColors };
