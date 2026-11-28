/** Main menu definition + renderer (Tier 4, ADR-0207+/ADR-0209).
 *
 * Split from the former 1039-LOC `menu.ts` monolith (2026-10-12). This module
 * owns the menu option table and the top-level main-menu / stub screens.
 * Mirrors Python's main_menu.py (9 options: NEW_RUN, GRAPHIC_NOVEL,
 * CONTINUE, SETTINGS, CREDITS, HALL_OF_DEAD, HELP, ENDINGS, STATS).
 * Web Tier 4 implements the 6 reachable + 3 deferred (rendered as
 * "Coming soon" stubs to keep the menu 1:1 with Python for design parity).
 *
 * Layout: Green Grid frame (renderer/panel.ts) around a centred title block,
 * the numbered options and a footer pinned to the bottom inner rows. Selected
 * option highlighted with ▸ marker (matches mission select convention).
 */
import type { Grid } from "../core/types";
import { makeGrid, setText } from "../core/grid";
import { t, type Language } from "../core/i18n";
import { PALETTE } from "./palette";
import { formatNavIndex } from "./nav_index";
import { drawPanel, panelInnerRect, screenFrameRect, setInnerText, type PanelRect } from "./panel";
import {
  MENU_OPTIONS,
  type MenuEntry,
  type MenuOption,
  visibleDestinations,
  visibleMenuOptions,
} from "./menu_registry";
import { recommendedDestination, type MenuProfile } from "./menu_profile";
import { fixerPacket } from "./menu_fixer";

// The registry owns the destination table; this module owns the renderer.
// Re-exported so every existing import path keeps working.
export { MENU_OPTIONS, visibleDestinations, visibleMenuOptions };
export type { MenuEntry, MenuOption };

/** Rows an option block needs: one per entry plus one per group header. */
export function menuBlockRows(options: ReadonlyArray<MenuEntry>): number {
  return options.length + options.filter((o) => o.group !== undefined).length;
}

/** Width of the label column, so descriptions line up under each other. */
function labelColumnWidth(language: Language): number {
  let widest = 0;
  for (const opt of MENU_OPTIONS) {
    widest = Math.max(widest, t(opt.label, language).length);
  }
  return widest;
}

/** Where the main menu places its content inside the Green Grid frame. */
export interface MainMenuLayout {
  readonly frame: PanelRect;
  readonly inner: PanelRect;
  readonly titleY: number;
  readonly optionsX: number;
  readonly optionsY: number;
  /** First of the two footer rows (controls hint, then version). */
  readonly footerY: number;
}

/** Widest option row in any gating state, so the column never jumps.
 *
 * Compact grids (cols < 40) drop the inline description, so the widest row is
 * just the label. The caller decides which form to centre on. */
function widestOptionRow(language: Language, compact: boolean): number {
  const labelW = labelColumnWidth(language);
  // marker + space + [NN] + space (two-digit indices are the widest)
  const prefix = 5;
  if (compact) return prefix + labelW + 2;
  let widestDesc = 0;
  for (const opt of MENU_OPTIONS) {
    widestDesc = Math.max(widestDesc, t(opt.desc, language).length);
  }
  const gated = Math.max(t("menu.no_save", language).length, t("menu.locked", language).length);
  return prefix + labelW + 1 + Math.max(widestDesc, gated) + 2;
}

/** Fit a string to a width without ever letting the grid clip it. */
function fitText(text: string, width: number): string {
  if (width <= 0) return "";
  if (text.length <= width) return text;
  if (width === 1) return "…";
  return `${text.slice(0, width - 1)}…`;
}

/** One-line situation summary above the options (ADR-0315 slice 1). */
function menuStatusLine(profile: MenuProfile, language: Language): string {
  if (profile.hasSave) {
    const turn = profile.saveMeta ? profile.saveMeta.turnCount + 1 : 1;
    return `${t("menu.status.save", language)} · ${t("menu.status.turn", language)} ${turn}`;
  }
  if (profile.lastOutcome === "death") return t("menu.status.dead", language);
  if (profile.lastOutcome === "ending") return t("menu.status.ended", language);
  if (profile.runsFinished > 0) return t("menu.status.no_save", language);
  return t("menu.status.fresh", language);
}

/** Compose the main menu inside a screen frame inset one cell from the grid
 * edge (ADR-0237 §2, `screenFrameRect`).
 *
 * The footer sits on the last two inner rows; the title-to-status block is
 * centred vertically in the space above it and the option column is centred
 * horizontally. Grids too small to centre fall back to the original offsets
 * relative to the inner box (title one row below its top, options three
 * columns in).
 */
export function mainMenuLayout(
  grid: Grid,
  language: Language = "en",
  options: ReadonlyArray<MenuEntry> = MENU_OPTIONS,
): MainMenuLayout {
  const frame = screenFrameRect(grid);
  const inner = panelInnerRect(grid, frame);
  const footerY = inner.y + inner.height - 2;
  const available = footerY - 1 - inner.y;
  const compact = grid.width < 40;
  // 6 title rows + the option block + 3 footer/hint rows.
  const blockRows = 6 + menuBlockRows(options) + 3;
  const titleY = inner.y + Math.max(1, Math.floor((available - blockRows) / 2));
  const optionsX =
    inner.x + Math.max(3, Math.floor((inner.width - widestOptionRow(language, compact)) / 2));
  return { frame, inner, titleY, optionsX, optionsY: titleY + 6, footerY };
}

function centredX(inner: PanelRect, width: number): number {
  return inner.x + Math.max(1, Math.floor((inner.width - width) / 2));
}

/** Render the main menu screen with the selected option highlighted.
 *
 * CONTINUE option is grayed out (GRAY_DARK + " (no save)") when hasSave=false.
 * Pass hasSave=true and saveMeta (optional) for full continue hint.
 *
 * FAR GRID option is grayed out (GRAY_DARK + " (locked)") when
 * farGridUnlocked=false (ADR-0213 Phase 2 gate). Status messages from the
 * locked-selection path will surface on the existing `statusMessage` line —
 * main.ts owns the message text (no UI strings here).
 *
 * Content is placed by `mainMenuLayout` inside a `drawPanel` frame.
 */
export function renderMainMenu(
  selected: number,
  cols: number,
  rows: number,
  hasSave: boolean = false,
  saveMeta: { missionId: string; turnCount: number } | null = null,
  statusMessage: string = "",
  farGridUnlocked: boolean = true,
  language: Language = "en",
  /** ADR-0315: the entries this player has unlocked. Defaults to all of them
   * so a caller that does not care about the reveal still works. */
  options: ReadonlyArray<MenuEntry> = MENU_OPTIONS,
  /** ADR-0315 slice 1: the situation summary + recommended destination. */
  profile?: MenuProfile,
  /** ADR-0354 slice 2: draw the cyberdeck shell — the fixer's packet replaces
   * the subtitle when the profile has something to say. Static, no typing. */
  shell: boolean = false,
): Grid {
  let grid = makeGrid(cols, rows);
  const layout = mainMenuLayout(grid, language, options);
  const { inner, titleY, optionsX, optionsY: startY, footerY } = layout;
  const compact = cols < 40;
  const recommended = profile ? recommendedDestination(profile) : null;

  // Title block. In shell mode the fixer's packet takes the subtitle row and
  // the speaker gets its own row above it (ADR-0354 slice 2). Static, no typing.
  const packet = shell && profile ? fixerPacket(profile) : null;
  const title = t(packet ? "menu.shell.title" : "menu.title", language);
  grid = setInnerText(
    grid,
    inner,
    centredX(inner, title.length),
    titleY,
    title,
    PALETTE.GREEN_NEON,
  );
  if (packet) {
    const speaker = fitText(t(packet.speaker, language), inner.width - 2);
    grid = setInnerText(
      grid,
      inner,
      Math.max(inner.x + 1, centredX(inner, speaker.length)),
      titleY + 1,
      speaker,
      PALETTE.YELLOW_AMBER,
    );
    const line = fitText(t(packet.line, language), inner.width - 2);
    grid = setInnerText(
      grid,
      inner,
      Math.max(inner.x + 1, centredX(inner, line.length)),
      titleY + 2,
      line,
      PALETTE.GRAY_LIGHT,
    );
  } else {
    const subtitle = t(compact ? "menu.subtitle.compact" : "menu.subtitle", language);
    grid = setInnerText(
      grid,
      inner,
      centredX(inner, subtitle.length),
      titleY + 2,
      subtitle,
      PALETTE.GRAY_LIGHT,
    );
  }

  // Situation summary (ADR-0315 slice 1). One line between subtitle and divider.
  if (profile) {
    const status = fitText(menuStatusLine(profile, language), inner.width - 2);
    grid = setInnerText(
      grid,
      inner,
      Math.max(inner.x + 1, centredX(inner, status.length)),
      titleY + 3,
      status,
      PALETTE.GRAY_LIGHT,
    );
  }

  // Divider
  const dividerWidth = Math.max(0, Math.min(inner.width - 2, 60));
  grid = setInnerText(
    grid,
    inner,
    centredX(inner, dividerWidth),
    titleY + 4,
    "─".repeat(dividerWidth),
    PALETTE.GRAY_MID,
  );

  // Options list — grouped, each entry with its one-line description so the
  // column reads as choices rather than a list of words (ADR-0315).
  // Compact grids drop the inline description and show the selected one below.
  const labelW = labelColumnWidth(language);
  let row = startY;
  let lastRow = startY;
  for (let i = 0; i < options.length; i++) {
    const opt = options[i];
    if (!opt) continue;
    if (row >= footerY) break;
    if (opt.group !== undefined) {
      grid = setInnerText(grid, inner, optionsX, row, t(opt.group, language), PALETTE.GRAY_MID);
      row += 1;
      if (row >= footerY) break;
    }
    const isSelected = i === selected;
    const isRecommended = recommended !== null && opt.key === recommended;
    const marker = isSelected ? "▸" : isRecommended ? "*" : " ";
    const num = formatNavIndex(i);
    const label = t(opt.label, language).padEnd(labelW);
    // Gating replaces the description with the reason, so the row still says
    // what is wrong instead of going quiet (ADR-0251 rule 5).
    let suffix = t(opt.desc, language);
    let gated = false;
    if (opt.key === "continue" && !hasSave) {
      suffix = t("menu.no_save", language);
      gated = true;
    }
    if (opt.key === "far_grid_hub" && !farGridUnlocked) {
      suffix = t("menu.locked", language);
      gated = true;
    }
    const fg = gated ? PALETTE.GRAY_DARK : isSelected ? PALETTE.GREEN_NEON : PALETTE.GRAY_LIGHT;
    const head = `${marker} ${num} ${label} `;
    grid = setInnerText(grid, inner, optionsX, row, head, fg);
    if (!compact) {
      const suffixX = optionsX + head.length;
      const maxSuffix = inner.x + inner.width - suffixX;
      grid = setInnerText(
        grid,
        inner,
        suffixX,
        row,
        fitText(suffix, maxSuffix),
        gated ? PALETTE.GRAY_DARK : PALETTE.GRAY_MID,
      );
    }
    lastRow = row;
    row += 1;
  }

  // Compact: the selected destination's description, one line below the block.
  if (compact && options[selected]) {
    const sel = options[selected];
    let desc = t(sel.desc, language);
    if (sel.key === "continue" && !hasSave) desc = t("menu.no_save", language);
    if (sel.key === "far_grid_hub" && !farGridUnlocked) desc = t("menu.locked", language);
    const descRow = lastRow + 2;
    if (descRow < footerY) {
      const max = inner.x + inner.width - optionsX;
      grid = setInnerText(grid, inner, optionsX, descRow, fitText(desc, max), PALETTE.GRAY_MID);
    }
  }

  // Continue hint sub-line (when save exists). Place below the option block.
  if (!compact && hasSave && saveMeta) {
    const hintRow = lastRow + 2;
    if (hintRow < footerY) {
      const hint = `→ ${saveMeta.missionId} (turn ${saveMeta.turnCount + 1})`;
      const max = inner.x + inner.width - (optionsX + 2);
      grid = setInnerText(
        grid,
        inner,
        optionsX + 2,
        hintRow,
        fitText(hint, max),
        PALETTE.YELLOW_AMBER,
      );
    }
  }

  // Status message line (shown after save hint, before footer).
  if (statusMessage) {
    const msgRow = lastRow + 3;
    if (msgRow < footerY) {
      const msgX = Math.max(inner.x + 1, optionsX - 2);
      const max = inner.x + inner.width - msgX;
      grid = setInnerText(
        grid,
        inner,
        msgX,
        msgRow,
        fitText(statusMessage, max),
        PALETTE.YELLOW_AMBER,
      );
    }
  }

  // Footer
  grid = setInnerText(
    grid,
    inner,
    inner.x + 1,
    footerY,
    fitText(t(compact ? "menu.footer.compact" : "menu.footer", language), inner.width - 2),
    PALETTE.GRAY_DARK,
  );
  grid = setInnerText(
    grid,
    inner,
    inner.x + 1,
    footerY + 1,
    fitText(t(compact ? "menu.version.compact" : "menu.version", language), inner.width - 2),
    PALETTE.GRAY_DARK,
  );

  // Frame last, so an overlong status line can never erase a rail.
  return drawPanel(grid, layout.frame).grid;
}

/** Render a stub screen for options not yet implemented (Tier 5+).
 *
 * Shows the option name + "Coming soon" message so the user gets
 * immediate feedback when selecting a deferred menu item.
 */
export function renderStubScreen(optionLabel: string, cols: number, rows: number): Grid {
  let grid = makeGrid(cols, rows);
  grid = setText(
    grid,
    Math.max(2, Math.floor((cols - optionLabel.length) / 2)),
    Math.floor(rows / 2) - 2,
    optionLabel,
    PALETTE.GREEN_NEON,
  );
  grid = setText(
    grid,
    Math.max(2, Math.floor((cols - 20) / 2)),
    Math.floor(rows / 2),
    "[ Coming soon — Tier 5+ ]",
    PALETTE.YELLOW_AMBER,
  );
  grid = setText(grid, 2, rows - 2, "ESC: back to main menu", PALETTE.GRAY_DARK);
  return grid;
}
