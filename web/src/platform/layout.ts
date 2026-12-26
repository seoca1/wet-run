/** Responsive layout — single source of truth for grid sizing.
 *
 * Decides canvas + HUD dimensions based on viewport orientation + size.
 * Used by main.ts to build the grid and by canvas.ts to size the surface.
 *
 * Breakpoints (viewport width):
 * - < 360px (compact phones): portrait 32×50 + 12 HUD
 * - 360-480px (small phones): portrait 40×60 + 16 HUD
 * - 480-768px (tablets, large phones landscape): landscape 60×40 + 20 HUD
 * - 768-1024px (small desktop): landscape 80×50 + 24 HUD
 * - ≥ 1024px (large desktop): landscape 100×60 + 28 HUD
 *
 * ADR-0367 adds the **layered view** on top of those presets: where the side
 * HUD would eat a third of a narrow screen, the scene and the HUD stack
 * instead — scene on top, HUD/input underneath.
 */

/** Where the HUD sits relative to the scene. */
export type LayoutView = "side" | "layered";

/** A breakpoint preset: the grid shape alone, before any view is chosen. */
export type LayoutPreset = Omit<Layout, "view" | "sceneRows" | "hudRows">;

/** A preset plus its view — what the canvas needs to size the two layers. */
export type LayoutBase = Omit<Layout, "sceneRows" | "hudRows">;

export interface Layout {
  readonly cols: number;
  /** Total canvas rows. In the layered view this is scene + HUD rows. */
  readonly rows: number;
  /** Side-HUD columns; 0 in the layered view, which stacks instead. */
  readonly hudCols: number;
  readonly orientation: "portrait" | "landscape";
  readonly breakpoint: "compact" | "small" | "medium" | "large" | "xlarge";
  /** ADR-0367: the HUD is beside the scene, or stacked beneath it. */
  readonly view: LayoutView;
  /** Rows the scene layer owns — what every screen renderer is handed. */
  readonly sceneRows: number;
  /** Rows the HUD layer owns beneath the scene; 0 in the side view. */
  readonly hudRows: number;
}

/** Width breakpoints */
const BREAKPOINTS = {
  COMPACT: 360,
  SMALL: 480,
  MEDIUM: 768,
  LARGE: 1024,
} as const;

/** ADR-0367: a viewport this narrow takes the layered view even when it is not
 * taller than it is wide — a side HUD would leave no usable scene. */
export const LAYERED_MAX_WIDTH = 480;

/** ADR-0367: the scene layer's share of the rows in the layered view. */
export const SCENE_LAYER_RATIO = 0.7;

/** Split `rows` into the scene layer (top) and the HUD layer (bottom).
 * Always leaves at least one row for each layer while `rows` allows it. */
export function layeredRows(rows: number): {
  readonly sceneRows: number;
  readonly hudRows: number;
} {
  const total = Math.max(0, Math.floor(rows));
  if (total <= 1) return { sceneRows: total, hudRows: 0 };
  const sceneRows = Math.max(1, Math.min(total - 1, Math.round(total * SCENE_LAYER_RATIO)));
  return { sceneRows, hudRows: total - sceneRows };
}

/** ADR-0367: the layered view owns the screen when the viewport is taller than
 * it is wide, or narrow enough that a side HUD would eat the scene. */
export function isLayeredViewport(width: number, portrait: boolean): boolean {
  return portrait || width <= LAYERED_MAX_WIDTH;
}

function isPortraitViewport(): boolean {
  if (typeof window === "undefined") return false;
  if (typeof window.matchMedia === "function") {
    return window.matchMedia("(orientation: portrait)").matches;
  }
  return window.innerHeight > window.innerWidth;
}

/** Decide layout from current viewport. Pure-ish (reads window at call time). */
export function getLayout(): Layout {
  const portrait = isPortraitViewport();
  const width = typeof window !== "undefined" ? window.innerWidth : 1280;
  return layoutForViewport(width, portrait);
}

/** Split a preset's rows between the layers its view calls for. The side view
 * stacks nothing, so the scene owns every row. */
function splitFor(
  view: LayoutView,
  rows: number,
): { readonly sceneRows: number; readonly hudRows: number } {
  return view === "layered" ? layeredRows(rows) : { sceneRows: rows, hudRows: 0 };
}

/** Pure breakpoint selection; thresholds and grid presets are unchanged. */
export function layoutForViewport(width: number, portrait: boolean): Layout {
  const view: LayoutView = isLayeredViewport(width, portrait) ? "layered" : "side";
  const preset = ((): LayoutPreset => {
    if (portrait) {
      if (width < BREAKPOINTS.COMPACT) {
        return { cols: 32, rows: 50, hudCols: 12, orientation: "portrait", breakpoint: "compact" };
      }
      if (width < BREAKPOINTS.SMALL) {
        return { cols: 40, rows: 60, hudCols: 16, orientation: "portrait", breakpoint: "small" };
      }
      return { cols: 50, rows: 80, hudCols: 20, orientation: "portrait", breakpoint: "medium" };
    }
    if (width < BREAKPOINTS.MEDIUM) {
      return { cols: 60, rows: 40, hudCols: 20, orientation: "landscape", breakpoint: "medium" };
    }
    if (width < BREAKPOINTS.LARGE) {
      return { cols: 80, rows: 50, hudCols: 24, orientation: "landscape", breakpoint: "large" };
    }
    return { cols: 100, rows: 60, hudCols: 28, orientation: "landscape", breakpoint: "xlarge" };
  })();
  return { ...preset, view, ...splitFor(view, preset.rows) };
}

/** Subscribe to layout changes (resize + orientationchange). Returns cleanup fn.
 *
 * Every resize matters: cells depend on viewport pixels, not only its category.
 */
export function watchLayout(onChange: (layout: Layout) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (): void => {
    onChange(getLayout());
  };
  window.addEventListener("resize", handler);
  window.addEventListener("orientationchange", handler);
  return () => {
    window.removeEventListener("resize", handler);
    window.removeEventListener("orientationchange", handler);
  };
}

/** Get CSS variables for layout-dependent styling. */
export function getLayoutVars(layout: Layout): Record<string, string> {
  const isPortrait = layout.orientation === "portrait";
  return {
    "--gamepad-area-top": isPortrait ? "60vh" : "70vh",
    "--gamepad-area-bottom": "5vh",
    "--gamepad-dpad-left": isPortrait ? "5vw" : "10vw",
    "--gamepad-dpad-right": isPortrait ? "95vw" : "85vw",
    "--gamepad-btn-left": isPortrait ? "5vw" : "10vw",
    "--gamepad-btn-right": isPortrait ? "95vw" : "85vw",
    "--hud-width": `${layout.hudCols * 8}px`,
    "--grid-width": `${layout.cols * 8}px`,
    "--grid-height": `${layout.rows * 16}px`,
  };
}
