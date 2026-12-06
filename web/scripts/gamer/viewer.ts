/** The `--headed` observer overlay (ADR-0371).
 *
 * A `pointer-events: none` DOM layer pinned to a corner, above the canvas, so a
 * human can watch the gamer play: the last key, the step, the seed, the
 * screen/phase and the stall streak. It never touches the canvas, the game
 * state or input — the projection the brain sees is unchanged. It is injected
 * only for a headed run; a headless run has no overlay.
 *
 * The overlay shows screen/key/step only: the crawler's internal state is not
 * projected yet (a stage-2 item), so inside the dungeon the phase is suppressed.
 */
export const VIEWER_ELEMENT_ID = "gamer-viewer";

export interface ViewerState {
  readonly seed: number;
  readonly step: number;
  readonly keys: readonly string[];
  readonly screen: string;
  /** `runPhase/phase` for a live run, or null before/after one. */
  readonly phase: string | null;
  readonly stall: number;
  /** The brain's reason, one line. */
  readonly reason: string;
}

/** The overlay's text. Pure, so the unit test pins it. */
export function viewerText(s: ViewerState): string {
  const key = s.keys.length > 0 ? s.keys.join("+") : "—";
  const where = s.phase !== null ? `${s.screen} ${s.phase}` : s.screen;
  return [
    `seed ${s.seed}  step ${s.step}`,
    `key  ${key}`,
    `scr  ${where}`,
    `stall ${s.stall}`,
    s.reason,
  ].join("\n");
}

/** The overlay's init **source**, as a string. A string, not a function: the
 *  runner is transpiled with `keepNames`, and esbuild wraps named inner
 *  functions in `__name(...)`, which does not exist in the page — a serialized
 *  function throws `__name is not defined`. */
export function viewerInitSource(): string {
  return `(() => {
    const id = "gamer-viewer";
    const mount = () => {
      let el = document.getElementById(id);
      if (el === null) {
        el = document.createElement("div");
        el.id = id;
        el.style.cssText =
          "position:fixed;right:6px;top:6px;z-index:10;pointer-events:none;" +
          "font:12px/1.35 ui-monospace,monospace;color:#00ff41;background:rgba(0,0,0,0.62);" +
          "padding:6px 8px;white-space:pre;border:1px solid #00ff41;border-radius:6px;" +
          "text-align:left;max-width:46vw";
        el.textContent = "gamer: waiting\\u2026";
      }
      (document.body || document.documentElement).appendChild(el);
      window.__gamerViewer = {
        set(t) {
          const node = document.getElementById(id);
          if (node) node.textContent = t;
        },
      };
    };
    if (document.body) mount();
    else document.addEventListener("DOMContentLoaded", mount);
  })();`;
}
