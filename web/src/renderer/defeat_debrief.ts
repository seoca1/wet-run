/** The post-defeat debrief screen ("C2 minimal slice", 2026-12-11).
 *
 * Shown once, after a lost run (flatline / jack-out death). It states the FACTS
 * of the settlement — what the run lost, what it kept, what the kept materials
 * can craft — and points at the EXISTING craft / equipment / title screens. It
 * grants nothing and softens nothing (Pillar 3); ESC always leaves (ADR-0263).
 *
 * Text-grid only (VFX is composited on the combat path); static like the other
 * title surfaces. All text is in the i18n dictionary (EN/KO).
 */
import type { Grid } from "../core/types";
import { makeGrid } from "../core/grid";
import { t, type Language } from "../core/i18n";
import type { DefeatDebrief, DefeatMaterial } from "../core/state/defeat_debrief";
import { PALETTE } from "./palette";
import { panelInnerRect, screenFrameRect, setInnerText } from "./panel";

function fitText(text: string, width: number): string {
  if (width <= 0) return "";
  if (text.length <= width) return text;
  if (width === 1) return "…";
  return `${text.slice(0, width - 1)}…`;
}

function centered(text: string, width: number): string {
  return `${" ".repeat(Math.max(0, Math.floor((width - text.length) / 2)))}${text}`;
}

/** Join items with " · ", and when the line is too narrow to hold them all,
 * hide a trailing run and name the total with a worded suffix ("(+N more)" /
 * "외 N종·외 N개") — the count can never be lost or read as part of the last
 * quantity (a bare "+4" next to "Loose Data 3" looked like "3+4"). One line
 * always, so it costs less vertical room than wrapping.
 * `more(hidden)` renders the suffix for a hidden count. */
function fitList(
  parts: readonly string[],
  width: number,
  more: (hidden: number) => string,
): string {
  if (parts.length === 0) return "—";
  const full = parts.join(" · ");
  if (full.length <= width) return full;
  if (parts.length === 1) return fitText(parts[0], width);
  for (let visible = parts.length - 1; visible >= 1; visible -= 1) {
    const hidden = parts.length - visible;
    const label = `${parts.slice(0, visible).join(" · ")} ${more(hidden)}`;
    if (label.length <= width) return label;
  }
  return more(parts.length);
}

/** "Name qty" parts, in the crafting screen's display names. */
function materialParts(materials: readonly DefeatMaterial[]): readonly string[] {
  return materials.map((m) => `${m.name} ${m.qty}`);
}

export function renderDefeatDebrief(
  summary: DefeatDebrief,
  cols: number,
  rows: number,
  language: Language = "en",
): Grid {
  let grid = makeGrid(cols, rows);
  const frame = screenFrameRect(grid);
  const inner = panelInnerRect(grid, frame);
  const maxW = Math.max(1, inner.width - 2);
  const put = (row: number, text: string, fg: string): Grid =>
    setInnerText(grid, inner, inner.x + 1, row, fitText(text, maxW), fg);

  grid = put(inner.y + 1, centered(t("debrief.title", language), maxW), PALETTE.YELLOW_AMBER);
  const lostKey =
    summary.cause === "flatline"
      ? "debrief.lost_flatline"
      : summary.cause === "jackout"
        ? "debrief.lost_jackout"
        : "debrief.lost";
  const where = summary.iceName === null ? "" : ` · ${summary.iceName}`;
  grid = put(inner.y + 2, centered(`${t(lostKey, language)}${where}`, maxW), PALETTE.GRAY_MID);

  let row = inner.y + 4;
  grid = put(row, t("debrief.reset", language), PALETTE.GRAY_MID);
  row += 1;
  grid = put(
    row,
    `  ${t("debrief.deck", language)} ${summary.lost.deck} · ${t("debrief.credits", language)} ${summary.lost.credits}`,
    PALETTE.GRAY_DARK,
  );
  row += 2;

  grid = put(row, t("debrief.kept", language), PALETTE.CYAN_LIGHT);
  row += 1;
  const more = (key: string) => (n: number) => t(key, language).replace("{n}", String(n));
  const matPrefix = `  ${t("debrief.materials", language)}  `;
  grid = put(
    row,
    `${matPrefix}${fitList(materialParts(summary.kept.materials), maxW - matPrefix.length, more("debrief.more_materials"))}`,
    PALETTE.GRAY_DARK,
  );
  row += 1;
  const gearPrefix = `  ${t("debrief.gear", language)}  `;
  grid = put(
    row,
    `${gearPrefix}${fitList(summary.kept.gear, maxW - gearPrefix.length, more("debrief.more_gear"))}`,
    PALETTE.GRAY_DARK,
  );
  row += 2;

  grid = put(row, t("debrief.craft", language), PALETTE.GREEN_NEON);
  row += 1;
  grid = put(
    row,
    summary.craftable.count > 0
      ? `  ${summary.craftable.count} · T${summary.craftable.topTier}`
      : `  ${t("debrief.craft_none", language)}`,
    PALETTE.GRAY_DARK,
  );
  row += 2;

  grid = put(row, t("debrief.act_craft", language), PALETTE.CYAN_LIGHT);
  row += 1;
  grid = put(row, t("debrief.act_equip", language), PALETTE.CYAN_LIGHT);
  row += 1;
  grid = put(row, t("debrief.act_retry", language), PALETTE.CYAN_LIGHT);
  row += 1;
  grid = put(row, t("debrief.act_esc", language), PALETTE.GRAY_DARK);
  row += 2;
  grid = put(row, t("debrief.expectation", language), PALETTE.GRAY_DARK);
  return grid;
}
