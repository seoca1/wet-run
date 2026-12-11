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
import type { DefeatDebrief } from "../core/state/defeat_debrief";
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

function materialLine(materials: Readonly<Record<string, number>>): string {
  const parts = Object.entries(materials)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${k} ${Math.floor(n)}`);
  return parts.length > 0 ? parts.join(" · ") : "—";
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
  grid = put(
    row,
    `  ${t("debrief.materials", language)}  ${materialLine(summary.kept.materials)}`,
    PALETTE.GRAY_DARK,
  );
  row += 1;
  grid = put(
    row,
    `  ${t("debrief.gear", language)}  ${summary.kept.gear.length > 0 ? summary.kept.gear.join(" · ") : "—"}`,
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
