/** Graphic novel composition from already-resolved story data. */
import { makeGrid, setText, type Grid } from "../core/grid";
import {
  computeTypedPageIndex,
  paginateLines,
  toRoman,
  wrapTextForNovel,
} from "../core/graphic_novel/graphic_novel_text";
import { PALETTE } from "./palette";

export interface GraphicNovelView {
  readonly chapter: {
    readonly order: number;
    readonly title: string;
    readonly speaker: string;
  } | null;
  readonly text: string;
  readonly dialogueText: string | null;
  readonly progress: number;
  readonly isPaused: boolean;
  /** ADR-0273: the chain finished — the screen offers the run that follows. */
  readonly done?: boolean;
  /** ADR-0317 3b: this jockey's prologue has been watched to the end, so the
   * player knows ESC costs nothing. */
  readonly seen?: boolean;
}

/** Original dialogue area and footer rows, including the 15-line page size. */
export function graphicNovelLayout(cols: number, rows: number) {
  return {
    x: 2,
    textY: 8,
    textBottom: rows - 2,
    wrapWidth: cols - 4,
    linesPerPage: 15,
    statusY: rows - 2,
    hintY: rows - 1,
  } as const;
}

/** ADR-0367: how the layered view splits the screen between its two layers. */
export interface GraphicNovelRenderOptions {
  /** Draw the status and key rows inside the grid. The layered view turns this
   * off and puts them in the HUD layer beneath the scene instead. */
  readonly footer?: boolean;
}

/** The key hint, in its full or its narrow form (ADR-0300). */
function keyHint(view: GraphicNovelView, cols: number): string {
  if (view.done === true) return "ENTER: start a run | ESC: exit";
  const full = "ENTER: continue | TAB: pause | ESC: exit";
  const narrow = "ENTER: next | TAB: pause | ESC: exit";
  return full.length <= cols - 2 ? full : narrow;
}

/** The shortest hint that still names every key the screen promises. */
function shortestKeyHint(view: GraphicNovelView): string {
  return view.done === true ? "ENTER: start | ESC: exit" : "ENTER: next | ESC: exit";
}

/** `[PLAYING] Progress: 42%`, plus the watched marker (ADR-0317 3b). */
function statusLine(view: GraphicNovelView): string {
  const statusText = view.isPaused ? "PAUSED" : "PLAYING";
  // ADR-0317 3b: a watched prologue says so. The story does not change between
  // runs, so the marker is what tells the player ESC is not skipping anything.
  const status = `[${statusText}] Progress: ${Math.round(view.progress * 100)}%`;
  return view.seen === true ? `${status} · seen` : status;
}

/** ADR-0367: the HUD layer's lines for the layered view — who speaks, where the
 * story is, and what the keys do.
 *
 * The HUD band is drawn by the canvas rather than by `setText`, so nothing
 * would record a line that ran past it (ADR-0300's recorder only sees the
 * grid). Every line is therefore built to fit `width`: the hint steps down to
 * its shortest form, and a line that still would not fit is cut here, where
 * the loss is at least explicit.
 */
export function graphicNovelLayerLines(
  view: GraphicNovelView,
  width: number,
): ReadonlyArray<string> {
  const hint = keyHint(view, width);
  const lines = [
    "STORY LAYER",
    view.chapter !== null ? `Speaker: ${view.chapter.speaker}` : null,
    statusLine(view),
    hint.length <= width ? hint : shortestKeyHint(view),
  ];
  return lines
    .filter((line): line is string => line !== null)
    .map((line) => (line.length <= width ? line : line.slice(0, Math.max(0, width))));
}

/** Render the current typed page; story loading and playback stay in the controller. */
export function renderGraphicNovelScreen(
  view: GraphicNovelView,
  cols: number,
  rows: number,
  options: GraphicNovelRenderOptions = {},
): Grid {
  let grid = makeGrid(cols, rows);
  const layout = graphicNovelLayout(cols, rows);
  grid = setText(grid, 2, 1, "GRAPHIC NOVEL", PALETTE.GREEN_NEON);
  if (view.chapter) {
    grid = setText(grid, 2, 3, `Chapter: ${toRoman(view.chapter.order)}`, PALETTE.GRAY_LIGHT);
    grid = setText(grid, 2, 4, `Speaker: ${view.chapter.speaker}`, PALETTE.YELLOW_AMBER);
    grid = setText(grid, 2, 5, `Title: ${view.chapter.title}`, PALETTE.GRAY_LIGHT);
  }
  const wrapped = wrapTextForNovel(view.text, { width: layout.wrapWidth });
  const paginated = paginateLines(wrapped, layout.linesPerPage);
  const typedChars = view.dialogueText !== null ? view.dialogueText.length : 0;
  const pageIndex = computeTypedPageIndex(paginated, typedChars);
  const page = paginated[pageIndex] ?? [];
  let y: number = layout.textY;
  for (const line of page) {
    if (y >= layout.textBottom) break;
    grid = setText(grid, 2, y, line, PALETTE.FOREGROUND);
    y += 1;
  }
  // ADR-0367: the layered view keeps the whole scene layer for the story and
  // hands the status and the keys to the HUD layer under it.
  if (options.footer === false) return grid;
  grid = setText(grid, 2, layout.statusY, statusLine(view), PALETTE.GRAY_DARK);
  // ADR-0300: the hint used to be one string and lost its tail at 40 columns —
  // "ESC: exit" was cut off, which is the key the screen exists to promise
  // (ADR-0251 rule 5). The narrow form keeps all three keys inside the frame.
  return setText(grid, 2, layout.hintY, keyHint(view, cols), PALETTE.GRAY_DARK);
}
