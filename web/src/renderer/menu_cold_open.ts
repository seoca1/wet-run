/** Cold-open scenes for the title screen (ADR-0356 slice 4).
 *
 * A cold-open is a one-screen beat that leads into the menu: the run ended, the
 * grid came back, someone is talking. It is chosen deterministically from the
 * profile, shown once per milestone, and skipped with a single key — never an
 * unskippable cinematic (ADR-0354 §10 failure mode 1).
 *
 * The selection is pure; the "played once" bookkeeping lives in storage beside
 * the last-run record. The renderer only draws what `menuColdOpen` returns.
 */
import type { Grid } from "../core/types";
import { makeGrid } from "../core/grid";
import { t, type Language } from "../core/i18n";
import { PALETTE } from "./palette";
import { drawPanel, panelInnerRect, screenFrameRect, setInnerText } from "./panel";
import type { MenuProfile } from "./menu_profile";

export type ColdOpenId = "after_death" | "after_ending" | "orbit" | "first_return";

export interface ColdOpen {
  readonly id: ColdOpenId;
  /** i18n key for the headline. */
  readonly title: string;
  /** i18n keys for the body, in order. */
  readonly lines: readonly string[];
}

export const COLD_OPEN_SEEN_KEY = "wetrun_cold_open_seen";

const ALL_COLD_OPENS: ReadonlyArray<ColdOpenId> = Object.freeze([
  "after_death",
  "after_ending",
  "orbit",
  "first_return",
]);

/** Minimal storage port. `localStorage` satisfies it. */
export interface ColdOpenStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Which cold-opens this profile has already been shown. */
export function readColdOpenSeen(
  storage: ColdOpenStorage | null | undefined,
): ReadonlySet<ColdOpenId> {
  if (!storage) return new Set();
  try {
    const raw = storage.getItem(COLD_OPEN_SEEN_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed.filter((id): id is ColdOpenId => ALL_COLD_OPENS.includes(id as ColdOpenId)),
    );
  } catch {
    // A corrupt hint must never keep the player off the menu.
    return new Set();
  }
}

/** Remember that a cold-open has been played. Failed writes are ignored. */
export function markColdOpenSeen(
  storage: ColdOpenStorage | null | undefined,
  id: ColdOpenId,
): void {
  if (!storage) return;
  try {
    const seen = new Set(readColdOpenSeen(storage));
    seen.add(id);
    storage.setItem(COLD_OPEN_SEEN_KEY, JSON.stringify([...seen].sort()));
  } catch {
    // Quota / private mode: the beat replays next boot instead.
  }
}

function scene(id: ColdOpenId): ColdOpen {
  switch (id) {
    case "after_death":
      return {
        id,
        title: "menu.cold_open.after_death.title",
        lines: ["menu.cold_open.after_death.line1", "menu.cold_open.after_death.line2"],
      };
    case "after_ending":
      return {
        id,
        title: "menu.cold_open.after_ending.title",
        lines: ["menu.cold_open.after_ending.line1", "menu.cold_open.after_ending.line2"],
      };
    case "orbit":
      return {
        id,
        title: "menu.cold_open.orbit.title",
        lines: ["menu.cold_open.orbit.line1", "menu.cold_open.orbit.line2"],
      };
    case "first_return":
      return {
        id,
        title: "menu.cold_open.first_return.title",
        lines: ["menu.cold_open.first_return.line1", "menu.cold_open.first_return.line2"],
      };
  }
}

/** The cold-open this profile should see, or null when none is due.
 *
 * A save resumes straight into the palette — that moment is the fixer packet's,
 * not a cold-open's. Each milestone plays at most once per profile.
 */
export function menuColdOpen(profile: MenuProfile, seen: ReadonlySet<ColdOpenId>): ColdOpen | null {
  if (profile.hasSave) return null;
  if (profile.runsFinished < 1) return null;
  const due: ColdOpenId[] = [];
  if (profile.lastOutcome === "death") due.push("after_death");
  if (profile.lastOutcome === "ending") due.push("after_ending");
  if (profile.farGridUnlocked) due.push("orbit");
  due.push("first_return");
  for (const id of due) {
    if (!seen.has(id)) return scene(id);
  }
  return null;
}

/** Fit a string to a width without letting the grid clip it. */
function fitText(text: string, width: number): string {
  if (width <= 0) return "";
  if (text.length <= width) return text;
  if (width === 1) return "…";
  return `${text.slice(0, width - 1)}…`;
}

function centredX(x: number, width: number, textWidth: number): number {
  return x + Math.max(0, Math.floor((width - textWidth) / 2));
}

/** Draw a cold-open: headline, body, and the one-key exit. Static. */
export function renderColdOpen(
  coldOpen: ColdOpen,
  cols: number,
  rows: number,
  language: Language = "en",
): Grid {
  let grid = makeGrid(cols, rows);
  const frame = screenFrameRect(grid);
  const inner = panelInnerRect(grid, frame);
  const maxWidth = Math.max(1, inner.width - 2);

  const title = fitText(t(coldOpen.title, language), maxWidth);
  const body = coldOpen.lines.map((key) => fitText(t(key, language), maxWidth));
  const take = fitText(t("menu.cold_open.take", language), maxWidth);
  const skip = fitText(t("menu.cold_open.skip", language), maxWidth);

  // Centre the whole block vertically: title, blank, body, blank, exit lines.
  const blockHeight = 1 + 1 + body.length + 1 + 2;
  const top = inner.y + Math.max(0, Math.floor((inner.height - blockHeight) / 2));

  grid = setInnerText(
    grid,
    inner,
    centredX(inner.x, inner.width, title.length),
    top,
    title,
    PALETTE.GREEN_NEON,
  );
  body.forEach((line, i) => {
    grid = setInnerText(
      grid,
      inner,
      centredX(inner.x, inner.width, line.length),
      top + 2 + i,
      line,
      PALETTE.GRAY_LIGHT,
    );
  });
  grid = setInnerText(
    grid,
    inner,
    centredX(inner.x, inner.width, take.length),
    top + 2 + body.length + 1,
    take,
    PALETTE.YELLOW_AMBER,
  );
  grid = setInnerText(
    grid,
    inner,
    centredX(inner.x, inner.width, skip.length),
    top + 2 + body.length + 2,
    skip,
    PALETTE.GRAY_DARK,
  );

  return drawPanel(grid, frame).grid;
}
