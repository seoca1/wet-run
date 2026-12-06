/** The between-contract screen (meta progression, ADR-0364 step 5).
 *
 * After a contract ends and before the title, this says what CARRIES into the
 * next contract (gear, faction standing) and what RESETS (deck, credits). The
 * run itself is over — the state is already cleared — so the screen reads the
 * profile's persistent gear and standing, not the run.
 *
 * `renderMissionIntermission` below is the same screen language used mid-run,
 * where the run is still live and nothing resets (ADR-0366).
 *
 * Static, like the rest of the title surfaces: no typing, one key to continue.
 */
import type { Grid } from "../core/types";
import { makeGrid } from "../core/grid";
import { t, type Language } from "../core/i18n";
import { intermissionChoices } from "../core/dungeon/intermission_gate";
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

/** The intermission between a contract's legs (ADR-0366). */
export interface MissionIntermissionView {
  /** Does a faction's standing open the dungeon row? */
  readonly dungeonAvailable: boolean;
  /** The row under the cursor, into `intermissionChoices(dungeonAvailable)`. */
  readonly cursor: number;
  /** The run's standing, so the screen says why the door is open. */
  readonly factions: ReadonlyArray<{ readonly label: string; readonly score: number }>;
}

function fitText(text: string, width: number): string {
  if (width <= 0) return "";
  if (text.length <= width) return text;
  if (width === 1) return "…";
  return `${text.slice(0, width - 1)}…`;
}

function centered(text: string, width: number): string {
  return `${" ".repeat(Math.max(0, Math.floor((width - text.length) / 2)))}${text}`;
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
  grid = put(inner.y + 1, centered(title, maxW), PALETTE.GREEN_NEON);
  const sub = t("between.subtitle", language);
  grid = put(inner.y + 2, centered(sub, maxW), PALETTE.GRAY_MID);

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
  grid = put(inner.y + inner.height - 1, centered(footer, maxW), PALETTE.GREEN_NEON);

  return drawPanel(grid, frame).grid;
}

/** The intermission between a contract's legs (ADR-0366): next mission, or the
 * dungeon when a faction's standing opens it.
 *
 * Same frame, same title/subtitle/footer rhythm and the same standing rows as
 * `renderBetweenContract` — but the run is live behind it, so there is no
 * KEPT/RESET block: nothing resets between legs. The standing is printed
 * because it is what opens the dungeon row (ADR-0369); early profiles get the
 * row for free, so the standing reads as the gate it becomes.
 */
export function renderMissionIntermission(
  view: MissionIntermissionView,
  cols: number,
  rows: number,
  language: Language = "en",
): Grid {
  let grid = makeGrid(cols, rows);
  const frame = screenFrameRect(grid);
  const inner = panelInnerRect(grid, frame);
  const maxW = Math.max(1, inner.width - 2);
  const footerRow = inner.y + inner.height - 1;
  const put = (row: number, text: string, fg: string): Grid =>
    setInnerText(grid, inner, inner.x + 1, row, fitText(text, maxW), fg);

  grid = put(inner.y + 1, centered(t("intermission.title", language), maxW), PALETTE.GREEN_NEON);
  grid = put(inner.y + 2, centered(t("intermission.subtitle", language), maxW), PALETTE.GRAY_MID);

  let row = inner.y + 4;
  grid = put(row, t("intermission.standing", language), PALETTE.YELLOW_AMBER);
  row += 1;
  for (const f of view.factions) {
    if (row >= footerRow) break;
    grid = put(row, `  ${f.label} ${f.score >= 0 ? "+" : ""}${f.score}`, PALETTE.CYAN_LIGHT);
    row += 1;
  }
  row += 1;

  const choices = intermissionChoices(view.dungeonAvailable);
  for (let i = 0; i < choices.length; i += 1) {
    if (row >= footerRow) break;
    const choice = choices[i] ?? "next_mission";
    const selected = i === view.cursor;
    const mark = selected ? ">" : " ";
    grid = put(
      row,
      `  ${mark} ${t(`intermission.${choice}`, language)}`,
      selected ? PALETTE.CYAN_LIGHT : PALETTE.GRAY_LIGHT,
    );
    row += 1;
    if (row >= footerRow) break;
    grid = put(row, `      ${t(`intermission.${choice}.note`, language)}`, PALETTE.GRAY_DARK);
    row += 1;
  }

  grid = put(footerRow, centered(t("intermission.footer", language), maxW), PALETTE.GREEN_NEON);

  return drawPanel(grid, frame).grid;
}
