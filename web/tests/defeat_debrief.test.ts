/** Defeat debrief ("C2 minimal slice", 2026-12-11): build + render, EN/KO. */
import { describe, it, expect } from "vitest";
import { buildDefeatDebrief } from "../src/core/state/defeat_debrief";
import type { Recipe } from "../src/core/state/crafting_flow";
import type { GameState } from "../src/core/types";
import { renderDefeatDebrief } from "../src/renderer/defeat_debrief";

function recipe(itemId: string, tierLevel: number, materials: Record<string, number>): Recipe {
  return { itemId, name: itemId, tierLevel, glyph: "[R]", materials, ready: true };
}

function run(materials: Record<string, number>, deck: number, credits: number): GameState {
  return {
    currentNodeIndex: 0,
    matrix: { nodes: [{ iceIds: ["watchdog"] }] },
    inventory: { credits: 0, materials, programs: [] },
    deck: Array.from({ length: deck }, () => ({ id: "p" })),
    player: { credits, hp: 0, maxHp: 100, alarm: 10 },
  } as unknown as GameState;
}

const RECIPES = [recipe("deck_street", 1, { ice_shard: 5 }), recipe("deck_corp", 2, { ice_shard: 30 })];

describe("defeat debrief (C2 minimal slice)", () => {
  const summary = buildDefeatDebrief(
    run({ ice_shard: 12, data_fragment: 3 }, 7, 420),
    { credits: 0, materials: { upgrade_t3: 0 }, programs: [] },
    RECIPES,
    ["Ono-Sendai 11"],
  );

  it("reports the real RESET and KEPT values and the craftable count", () => {
    expect(summary.lost).toEqual({ deck: 7, credits: 420 });
    expect(summary.kept.materials).toEqual({ ice_shard: 12, data_fragment: 3 });
    expect(summary.kept.gear).toEqual(["Ono-Sendai 11"]);
    expect(summary.iceName).toBe("watchdog");
    // Only deck_street (ice_shard 5) is affordable from 12 ice_shard.
    expect(summary.craftable).toEqual({ count: 1, topTier: 1 });
  });

  it("labels the loss by cause: flatline vs jacked out (never a false flatline)", () => {
    const runState = run({ ice_shard: 12 }, 7, 420);
    const seed = { credits: 0, materials: {}, programs: [] };
    const flat = renderDefeatDebrief(
      buildDefeatDebrief(runState, seed, RECIPES, [], "flatline"),
      80,
      50,
      "en",
    );
    const jacked = renderDefeatDebrief(
      buildDefeatDebrief(runState, seed, RECIPES, [], "jackout"),
      80,
      50,
      "en",
    );
    const text = (g: ReturnType<typeof renderDefeatDebrief>): string =>
      g.cells.map((r) => r.map((c) => c.char).join("")).join("\n");
    expect(text(flat)).toContain("LOST — flatline");
    expect(text(jacked)).toContain("LOST — jacked out");
    expect(text(jacked)).not.toContain("flatline");
    // No cause → the neutral label only.
    const neutral = buildDefeatDebrief(runState, seed, RECIPES, [], "unknown");
    expect(text(renderDefeatDebrief(neutral, 80, 50, "en"))).toContain("LOST");
  });

  it("renders at 80x50 and 40x60 with no line past the panel, EN and KO", () => {
    for (const [cols, rows] of [
      [80, 50],
      [40, 60],
    ] as const) {
      for (const lang of ["en", "ko"] as const) {
        const grid = renderDefeatDebrief(summary, cols, rows, lang);
        const lines = grid.cells.map((r) => r.map((c) => c.char).join(""));
        for (const line of lines) expect(line.length).toBe(cols);
        const text = lines.join("\n");
        expect(text).toContain(
          lang === "ko" ? "KEPT — 다음 런" : "KEPT — banked",
        );
        expect(text).toContain("7"); // deck
        expect(text).toContain("420"); // credits
        expect(text).toContain("ice_shard");
        // The honest expectation line is present in both languages.
        expect(text).toContain(lang === "ko" ? "여러 런에" : "fall over runs");
      }
    }
  });

  it("keeps very long material / gear lists on the panel (truncated, never overflowing)", () => {
    const manyMaterials: Record<string, number> = {};
    for (let i = 0; i < 14; i += 1) manyMaterials[`material_${i}_long_name`] = i + 1;
    const manyGear = Array.from({ length: 14 }, (_, i) => `Salvaged Gear Item Number ${i}`);
    const loaded = buildDefeatDebrief(
      run(manyMaterials, 12, 9999),
      { credits: 0, materials: {}, programs: [] },
      RECIPES,
      manyGear,
    );
    for (const [cols, rows] of [
      [80, 50],
      [40, 60],
    ] as const) {
      for (const lang of ["en", "ko"] as const) {
        const grid = renderDefeatDebrief(loaded, cols, rows, lang);
        const lines = grid.cells.map((r) => r.map((c) => c.char).join(""));
        // Every row is the panel width — a long list is cut, not spilled.
        for (const line of lines) expect(line.length).toBe(cols);
        expect(lines.length).toBe(rows);
        // The over-long KEPT rows are ellipsis-truncated at the panel edge.
        expect(lines.join("\n")).toContain("…");
      }
    }
  });
});
