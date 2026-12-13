// @vitest-environment jsdom
/** Tutorial progression (dispatch-28, 2026-12-13).
 *
 * The first step was missing its `action`, so ENTER (and the pad's A) could not
 * advance it — the overlay returned `none` forever and stuck at 1/6. Every step
 * must accept the advance key.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { createTutorialOverlay } from "../src/renderer/tutorial";

describe("tutorial progression", () => {
  beforeEach(() => {
    try {
      localStorage.clear();
    } catch {
      // ignore
    }
  });

  it("the FIRST step advances on Enter", () => {
    const overlay = createTutorialOverlay();
    expect(overlay.handleInput("Enter")).toEqual({ action: "next" });
  });

  it("advances through every step and closes", () => {
    const overlay = createTutorialOverlay();
    let closed = false;
    for (let i = 0; i < 12; i += 1) {
      const r = overlay.handleInput("Enter");
      if (r.action === "skip") {
        closed = true;
        break;
      }
      expect(r.action).toBe("next");
    }
    expect(closed).toBe(true);
  });

  it("Escape still skips", () => {
    const overlay = createTutorialOverlay();
    expect(overlay.handleInput("Escape")).toEqual({ action: "skip" });
  });
});
