/** "Jack out?" confirmation panel (dispatch-26/27, 2026-12-13).
 *
 * Drawn over the live combat frame so the fight stays visible behind it. Text
 * only, from the i18n dictionary; centred in the frame's inner area.
 *
 * dispatch-27: every covered row is blanked to the FULL inner width first —
 * clearing only the box left cut-off glyphs of the combat frame (the enemy name
 * / HP row) beside the box. Blanking the inner area (not the whole row) keeps
 * the Green Grid frame's vertical rails intact.
 */
import type { Grid } from "../core/types";
import { setText } from "../core/grid";
import { t, type Language } from "../core/i18n";
import { PALETTE } from "./palette";
import { panelInnerRect, screenFrameRect } from "./panel";

export function overlayQuitConfirm(grid: Grid, language: Language = "en"): Grid {
  const lines = [
    t("quit.title", language),
    t("quit.confirm", language),
    t("quit.cancel", language),
  ];
  const inner = panelInnerRect(grid, screenFrameRect(grid));
  const innerW = Math.max(1, inner.width);
  const innerH = Math.max(1, inner.height);
  const w = Math.min(innerW, Math.max(...lines.map((l) => l.length)) + 4);
  const h = Math.min(innerH, lines.length + 2);
  const x = inner.x + Math.max(0, Math.floor((innerW - w) / 2));
  const y = inner.y + Math.max(0, Math.floor((innerH - h) / 2));
  let g = grid;
  // Blank the full inner width of every covered row (no half-erased glyphs).
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < innerW; i += 1) {
      g = setText(g, inner.x + i, y + j, " ", PALETTE.BACKGROUND);
    }
  }
  // The box: corners `+`, edges `-`/`|`, interior blank.
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      const topBottom = j === 0 || j === h - 1;
      const leftRight = i === 0 || i === w - 1;
      const corner = topBottom && leftRight;
      const ch = corner ? "+" : topBottom ? "-" : leftRight ? "|" : " ";
      g = setText(
        g,
        x + i,
        y + j,
        ch,
        topBottom || leftRight ? PALETTE.YELLOW_AMBER : PALETTE.BACKGROUND,
      );
    }
  }
  lines.forEach((line, k) => {
    const pad = Math.max(1, Math.floor((w - 2 - line.length) / 2));
    g = setText(g, x + 1 + pad, y + 1 + k, line, k === 0 ? PALETTE.RED_BRIGHT : PALETTE.GRAY_LIGHT);
  });
  return g;
}
