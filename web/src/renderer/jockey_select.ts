/** Choose the jockey the run belongs to (ADR-0274).
 *
 * The graphic-novel prologue is one story per jockey. It used to hand over to
 * mission select and the run began anonymous, so the story just read left no
 * trace. This is the handover: pick the jockey, then the mission, then play —
 * and the run names its runner in the intro and in the ending summary.
 *
 * ADR-0315: the choice changes the starting deck (ADR-0276), so the screen says
 * what each jockey brings. Tagline and deck wrap; the old one-line slice cut
 * them mid-word at 40 columns.
 */
import { makeGrid, setText, type Grid } from "../core/grid";
import { JOCKEYS } from "../core/state/jockey";
import { startingDeckIds } from "../core/state/starting_deck";
import { PALETTE } from "./palette";

/** Word-wrap to `width`, at most `maxLines` lines (last line may end short). */
function wrap(text: string, width: number, maxLines: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current === "" ? word : `${current} ${word}`;
    if (next.length > width && current !== "") {
      lines.push(current);
      current = word;
      if (lines.length === maxLines) return lines;
    } else {
      current = next;
    }
  }
  if (current !== "") lines.push(current);
  return lines.slice(0, maxLines);
}

/** Centre `text` in `cols`, never left of column 2. */
function centre(grid: Grid, cols: number, y: number, text: string, fg: string): Grid {
  return setText(grid, Math.max(2, Math.floor((cols - text.length) / 2)), y, text, fg);
}

/** One roster row: handles left to right, the selected one bracketed.
 *
 * ADR-0367: the roster scrolls. Six handles do not fit a 40-column band, so the
 * row shows a window of whole entries that always contains the selection, and
 * `‹`/`›` say whether there is more to either side. The result never exceeds
 * `width`.
 */
export function rosterStrip(
  handles: ReadonlyArray<string>,
  selected: number,
  width: number,
): string {
  if (handles.length === 0) return "";
  const index = Math.max(0, Math.min(selected, handles.length - 1));
  const tokens = handles.map((handle, i) => (i === index ? `[${handle}]` : ` ${handle} `));
  const entry = Math.max(...tokens.map((token) => token.length)) + 1;
  const cells = tokens.map((token) => token.padEnd(entry, " "));
  const whole = cells.join("").trimEnd();
  // Two columns are reserved for the scroll markers.
  if (whole.length <= width - 2) return ` ${whole} `;
  const perRow = Math.max(1, Math.floor((width - 2) / entry));
  const start = Math.max(0, Math.min(index - Math.floor(perRow / 2), handles.length - perRow));
  const body = cells
    .slice(start, start + perRow)
    .join("")
    .trimEnd();
  const left = start > 0 ? "‹" : " ";
  const right = start + perRow < handles.length ? "›" : " ";
  return `${left}${body}${right}`;
}

/** ADR-0367: the HUD layer's lines for the layered view — the roster itself,
 * then the keys that move along it. */
export function jockeyRosterLines(selected: number, width: number): ReadonlyArray<string> {
  return [
    "ROSTER",
    rosterStrip(
      JOCKEYS.map((jockey) => jockey.handle),
      selected,
      width,
    ),
    "←→: pick | ENTER: jack in",
  ];
}

/** ADR-0367: the scene layer of the layered view — the one jockey under the
 * cursor, given the whole scene to itself. The roster beneath it says who else
 * is on the bench. */
export function renderJockeyFocus(selected: number, cols: number, rows: number): Grid {
  let grid = makeGrid(cols, rows);
  const jockey = JOCKEYS[selected] ?? JOCKEYS[0];
  if (jockey === undefined) return grid;
  const textWidth = Math.max(16, cols - 4);
  grid = centre(grid, cols, 2, "WHO IS JACKING IN", PALETTE.GREEN_NEON);
  grid = centre(grid, cols, 4, jockey.handle, PALETTE.GREEN_NEON);
  let y = 6;
  for (const line of wrap(jockey.tagline, textWidth, 3)) {
    grid = centre(grid, cols, y, line, PALETTE.GRAY_LIGHT);
    y += 1;
  }
  y += 1;
  for (const line of wrap(`deck: ${startingDeckIds(jockey.id).join(" ")}`, textWidth, 3)) {
    grid = centre(grid, cols, y, line, PALETTE.CYAN_LIGHT);
    y += 1;
  }
  return grid;
}

export function renderJockeySelect(selected: number, cols: number, rows: number): Grid {
  let grid = makeGrid(cols, rows);
  const title = "WHO IS JACKING IN";
  grid = setText(
    grid,
    Math.max(2, Math.floor((cols - title.length) / 2)),
    Math.max(2, Math.floor(rows / 2) - 6),
    title,
    PALETTE.GREEN_NEON,
  );

  let y = Math.floor(rows / 2) - 3;
  // ADR-0315: the jockey changes the starting deck (ADR-0276), so the screen
  // says who they are AND what they bring. Wrapped, never truncated — at 40
  // columns the old one-line slice cut the tagline mid-word.
  const textWidth = Math.max(16, cols - 10);
  JOCKEYS.forEach((jockey, i) => {
    const isSelected = i === selected;
    const row = `${i + 1} ${jockey.handle}`;
    grid = setText(
      grid,
      Math.max(2, Math.floor((cols - 24) / 2)),
      y,
      `${isSelected ? ">" : " "} ${row}`,
      isSelected ? PALETTE.GREEN_NEON : PALETTE.GRAY_MID,
    );
    const x = Math.max(2, Math.floor((cols - textWidth) / 2));
    for (const line of wrap(jockey.tagline, textWidth, 2)) {
      y += 1;
      grid = setText(grid, x, y, line, isSelected ? PALETTE.GRAY_LIGHT : PALETTE.GRAY_DARK);
    }
    y += 1;
    const deck = `deck: ${startingDeckIds(jockey.id).join(" ")}`;
    for (const line of wrap(deck, textWidth, 2)) {
      grid = setText(grid, x, y, line, PALETTE.CYAN_LIGHT);
      y += 1;
    }
    y += 1;
  });

  grid = setText(
    grid,
    Math.max(2, Math.floor((cols - 30) / 2)),
    rows - 3,
    "↑↓: pick | ENTER: jack in",
    PALETTE.GRAY_DARK,
  );
  return grid;
}
