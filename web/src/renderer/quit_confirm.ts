/** "Jack out?" confirmation panel (dispatch-26, 2026-12-13).
 *
 * Drawn over the live combat frame so the fight stays visible behind it. Text
 * only, from the i18n dictionary; the panel is centred and clipped to the grid.
 */
import type { Grid } from "../core/types";
import { setText } from "../core/grid";
import { t, type Language } from "../core/i18n";
import { PALETTE } from "./palette";

export function overlayQuitConfirm(grid: Grid, language: Language = "en"): Grid {
  const lines = [
    t("quit.title", language),
    t("quit.confirm", language),
    t("quit.cancel", language),
  ];
  const inner = Math.max(...lines.map((l) => l.length));
  const w = Math.min(grid.width, inner + 4);
  const h = Math.min(grid.height, lines.length + 2);
  const x = Math.max(0, Math.floor((grid.width - w) / 2));
  const y = Math.max(0, Math.floor((grid.height - h) / 2));
  let g = grid;
  for (let j = 0; j < h; j += 1) {
    for (let i = 0; i < w; i += 1) {
      const edge = j === 0 || j === h - 1 || i === 0 || i === w - 1;
      const corner = (j === 0 || j === h - 1) && (i === 0 || i === w - 1);
      const ch = corner ? "+" : j === 0 || j === h - 1 ? "-" : i === 0 || i === w - 1 ? "|" : " ";
      g = setText(g, x + i, y + j, ch, edge ? PALETTE.YELLOW_AMBER : PALETTE.BACKGROUND);
    }
  }
  lines.forEach((line, k) => {
    const pad = Math.max(1, Math.floor((w - 2 - line.length) / 2));
    g = setText(g, x + 1 + pad, y + 1 + k, line, k === 0 ? PALETTE.RED_BRIGHT : PALETTE.GRAY_LIGHT);
  });
  return g;
}
