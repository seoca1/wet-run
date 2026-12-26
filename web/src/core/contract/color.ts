/** Colour vocabulary — the core-side half of the palette.
 *
 * A cell's colour is *data*, not rendering: the grid records which colour a
 * character wears, and the shell decides how to put that colour on a screen.
 * Before this module, those values lived in `renderer/palette.ts` — next to
 * the mode-aware overrides and the colourblind machinery — so `core/grid.ts`
 * had to import the renderer to learn what "the default background" is.
 * That one import was the last core-to-shell crossing in the codebase.
 *
 * The split is by responsibility, not by location:
 *
 *  - **here** — the *default* palette: which colour each token means. It is
 *    pure data with no mode logic, so any shell can read it: the HTML shell
 *    paints it onto a canvas, a Godot shell paints it onto a node, and a
 *    headless test can assert on it without a screen at all.
 *  - **`renderer/palette.ts`** — the *live* palette and its mode switching:
 *    `applyPaletteMode` re-points the exported `PALETTE` at a variant, so
 *    every renderer that reads `PALETTE.X` at call time follows along.
 *
 * `renderer/palette.ts` re-exports `PaletteToken` and sources its defaults
 * from `CORE_PALETTE`, so existing importers keep working unchanged.
 *
 * A note on `PALETTE` vs `CORE_PALETTE`: `PALETTE` is *mutable* — the
 * colorblind mode re-points it in place — while `CORE_PALETTE` is frozen.
 * The core must not depend on which mode the shell happens to be in, so the
 * core reads the frozen default.
 */

/** The palette token set — one entry per colour the renderer can emit. */
export type PaletteToken =
  | "BACKGROUND"
  | "FOREGROUND"
  | "GRAY_DARK"
  | "GRAY_MID"
  | "GRAY_LIGHT"
  | "GRAY"
  | "CYAN_LIGHT"
  | "CYAN_DIM"
  | "GREEN_NEON"
  | "GREEN_DIM"
  | "RED_DEEP"
  | "RED_BRIGHT"
  | "YELLOW_AMBER"
  | "YELLOW"
  | "MAGENTA_NEON"
  | "MAGENTA_LIGHT"
  | "BLUE_BRIGHT"
  | "ICE_BLUE"
  | "ALARM_RED"
  | "PLAYER_CYAN"
  | "HEAL_COLOR"
  | "SHIELD_COLOR"
  | "BUFF_COLOR"
  | "DEBUFF_COLOR"
  | "CRIT_COLOR"
  | "DAMAGE_COLOR"
  | "ICE_CYAN_DIM"
  | "ICE_FADE_PURPLE"
  | "ICE_GREEN_BRIGHT"
  | "HIT_FLASH_COLOR"
  | "ORANGE"
  | "WARM"
  | "OLIVE"
  | "TIER_GOLD"
  | "WHITE";

/**
 * The canonical Gibson palette — the default ("none") mode.
 *
 * ADR-0199 §4.3 design goal: preserve cyberpunk tone via specific hex
 * colors. These values match wet_run's tcod color palette (combat/palette.py)
 * for visual parity between desktop and browser MVP.
 *
 * ADR-0210: extended with combat VFX palette tokens (HEAL_COLOR,
 * SHIELD_COLOR, BUFF_COLOR, DEBUFF_COLOR, CRIT_COLOR, etc.) referenced
 * by the canonical effect schema's `color_hint` field. Python has the
 * full set; web maps missing tokens to close semantic equivalents.
 *
 * Frozen: the core's default colours do not change with the shell's
 * accessibility mode. The renderer keeps a separate, mutable `PALETTE`
 * for that.
 */
export const CORE_PALETTE: Readonly<Record<PaletteToken, string>> = Object.freeze({
  BACKGROUND: "#000000",
  FOREGROUND: "#d0d0d0",
  GRAY_DARK: "#606060",
  GRAY_MID: "#909090",
  GRAY_LIGHT: "#c0c0c0",
  GRAY: "#808080",
  CYAN_LIGHT: "#00ffff",
  CYAN_DIM: "#00a0a0",
  GREEN_NEON: "#00ff41",
  GREEN_DIM: "#008020",
  RED_DEEP: "#a00020",
  RED_BRIGHT: "#ff2030",
  YELLOW_AMBER: "#ffa500",
  YELLOW: "#ffff00",
  MAGENTA_NEON: "#ff00ff",
  MAGENTA_LIGHT: "#ff80ff",
  BLUE_BRIGHT: "#4080ff",
  ICE_BLUE: "#4080ff",
  ALARM_RED: "#ff4040",
  PLAYER_CYAN: "#40ffff",
  HEAL_COLOR: "#80ff80",
  SHIELD_COLOR: "#a0e0ff",
  BUFF_COLOR: "#ffe080",
  DEBUFF_COLOR: "#e080ff",
  CRIT_COLOR: "#ffd700",
  DAMAGE_COLOR: "#ff8060",
  ICE_CYAN_DIM: "#00a0a0",
  ICE_FADE_PURPLE: "#a050c0",
  ICE_GREEN_BRIGHT: "#80ffa0",
  HIT_FLASH_COLOR: "#ffe0e0",
  ORANGE: "#ff8040",
  WARM: "#e0a060",
  OLIVE: "#a0a040",
  TIER_GOLD: "#ffd040",
  WHITE: "#ffffff",
});
