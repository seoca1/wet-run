/** Combat jack-out confirmation (dispatch-26, 2026-12-13).
 *
 * ESC/Q (and the pad's B) must ask before ending the run in combat. The decision
 * is pure (host-state only, no GameState field) so the reducer golden and the
 * save format stay untouched.
 */
import { describe, it, expect } from "vitest";
import { combatQuitDecision } from "../src/core/combat/combat_quit";
import { overlayQuitConfirm } from "../src/renderer/quit_confirm";
import { makeGrid, setText } from "../src/core/grid";
import { panelInnerRect, screenFrameRect } from "../src/renderer/panel";
import { PALETTE } from "../src/renderer/palette";

describe("combatQuitDecision", () => {
  it("only engages in live combat", () => {
    expect(combatQuitDecision(false, false, "jack_out")).toBe("pass");
    expect(combatQuitDecision(false, false, "confirm")).toBe("pass");
    expect(combatQuitDecision(true, false, "jack_out")).toBe("open");
  });

  it("opens on the first jack_out, cancels on the next", () => {
    expect(combatQuitDecision(true, false, "jack_out")).toBe("open");
    expect(combatQuitDecision(true, true, "jack_out")).toBe("cancel");
  });

  it("ENTER confirms only while the prompt is open", () => {
    expect(combatQuitDecision(true, true, "confirm")).toBe("confirm");
    expect(combatQuitDecision(true, false, "confirm")).toBe("pass");
  });

  it("ignores other keys while the prompt is open, passes them when closed", () => {
    expect(combatQuitDecision(true, true, "select_program")).toBe("keep");
    expect(combatQuitDecision(true, true, "move_east")).toBe("keep");
    expect(combatQuitDecision(true, false, "select_program")).toBe("pass");
    expect(combatQuitDecision(true, false, "cycle_target")).toBe("pass");
  });
});

describe("overlayQuitConfirm", () => {
  it("stays inside the grid and shows the prompt, EN and KO", () => {
    const grid = makeGrid(40, 20);
    for (const lang of ["en", "ko"] as const) {
      const out = overlayQuitConfirm(grid, lang);
      expect(out.cells.length).toBe(20);
      for (const row of out.cells) expect(row.length).toBe(40);
      const text = out.cells.map((r) => r.map((c) => c.char).join("")).join("\n");
      expect(text).toContain(lang === "ko" ? "잭아웃?" : "JACK OUT?");
      expect(text).toContain("ENTER");
      expect(text).toContain("ESC/Q");
    }
  });

  it("clips to tiny grids without overflowing", () => {
    for (const [w, h] of [
      [12, 4],
      [8, 3],
    ] as const) {
      const out = overlayQuitConfirm(makeGrid(w, h), "en");
      expect(out.cells.length).toBe(h);
      for (const row of out.cells) expect(row.length).toBe(w);
    }
  });

  it("blanks the covered rows' inner width; the frame rails stay intact", () => {
    // Fill the frame with a marker so a partial clear would leave "X" behind.
    let grid = makeGrid(40, 20);
    for (let y = 0; y < 20; y += 1) {
      for (let x = 0; x < 40; x += 1) grid = setText(grid, x, y, "X", PALETTE.FOREGROUND);
    }
    const out = overlayQuitConfirm(grid, "en");
    const rows = out.cells.map((r) => r.map((c) => c.char).join(""));
    const inner = panelInnerRect(grid, screenFrameRect(grid));
    const h = 5; // 3 lines + 2 borders
    const top = inner.y + Math.floor((inner.height - h) / 2);
    for (let r = top; r < top + h; r += 1) {
      // No combat-frame residue left inside the panel's span.
      expect(rows[r]!.slice(inner.x, inner.x + inner.width)).not.toContain("X");
      // The frame's outer rails are preserved (not blanked to the grid edge).
      expect(rows[r]![inner.x - 1]).toBe("X");
      expect(rows[r]![inner.x + inner.width]).toBe("X");
    }
  });
});
