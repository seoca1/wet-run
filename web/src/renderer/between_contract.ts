/** The between-contract screen (meta progression, ADR-0364 step 5).
 *
 * After a contract ends and before the title, this says what CARRIES into the
 * next contract (gear, faction standing) and what RESETS (deck, credits). The
 * run itself is over — the state is already cleared — so the screen reads the
 * profile's persistent gear and standing, not the run.
 *
 * Static, like the rest of the title surfaces: no typing, one key to continue.
 */
import type { Grid } from "../core/types";
import { makeGrid } from "../core/grid";
import { t, type Language } from "../core/i18n";
import { PALETTE } from "./palette";
import { drawPanel, panelInnerRect, screenFrameRect, setInnerText } from "./panel";

export interface BetweenContractSummary {
  /** Equipped gear, by display name. */
  readonly gear: ReadonlyArray<string>;
  /** Faction standing the profile carries. */
  readonly factions: ReadonlyArray<{ readonly label: string; readonly score: number }>;
  /** Contracts finished so far (the ICE curve's driver). */
  readonly contractsCompleted: number;
}

function fitText(text: string, width: number): string {
  if (width <= 0) return "";
  if (text.length <= width) return text;
  if (width === 1) return "…";
  return `${text.slice(0, width - 1)}…`;
}

export function renderBetweenContract(
  summary: BetweenContractSummary,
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

  const title = t("between.title", language);
  grid = put(
    inner.y + 1,
    `${" ".repeat(Math.max(0, Math.floor((maxW - title.length) / 2)))}${title}`,
    PALETTE.GREEN_NEON,
  );
  const sub = t("between.subtitle", language);
  grid = put(
    inner.y + 2,
    `${" ".repeat(Math.max(0, Math.floor((maxW - sub.length) / 2)))}${sub}`,
    PALETTE.GRAY_MID,
  );

  let row = inner.y + 4;
  grid = put(row, t("between.kept", language), PALETTE.YELLOW_AMBER);
  row += 1;
  if (summary.gear.length === 0) {
    grid = put(row, `  ${t("between.gear_none", language)}`, PALETTE.GRAY_DARK);
    row += 1;
  } else {
    for (const name of summary.gear) {
      if (row >= inner.y + inner.height - 4) break;
      grid = put(row, `  ${name}`, PALETTE.CYAN_LIGHT);
      row += 1;
    }
  }
  for (const f of summary.factions) {
    if (row >= inner.y + inner.height - 4) break;
    grid = put(row, `  ${f.label} ${f.score >= 0 ? "+" : ""}${f.score}`, PALETTE.CYAN_LIGHT);
    row += 1;
  }
  row += 1;
  grid = put(row, t("between.reset", language), PALETTE.YELLOW_AMBER);
  row += 1;
  grid = put(row, `  ${t("between.reset_body", language)}`, PALETTE.GRAY_MID);
  row += 1;
  grid = put(
    row,
    `  ${t("between.contracts", language)} ${summary.contractsCompleted}`,
    PALETTE.GRAY_DARK,
  );

  const footer = t("between.footer", language);
  grid = put(
    inner.y + inner.height - 1,
    `${" ".repeat(Math.max(0, Math.floor((maxW - footer.length) / 2)))}${footer}`,
    PALETTE.GREEN_NEON,
  );

  return drawPanel(grid, frame).grid;
}
