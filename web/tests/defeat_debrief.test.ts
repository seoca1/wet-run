/** Defeat debrief ("C2 minimal slice", 2026-12-11; polish 2026-12-12):
 * build + render, EN/KO. Materials show the crafting screen's display names;
 * long KEPT lists name their total so nothing is silently lost.
 */
import { describe, it, expect } from "vitest";
import { buildDefeatDebrief } from "../src/core/state/defeat_debrief";
import { makeMaterialsFromData, type Recipe } from "../src/core/state/crafting_flow";
import type { GameState } from "../src/core/types";
import { renderDefeatDebrief } from "../src/renderer/defeat_debrief";
import materialsData from "../src/data/materials.json" with { type: "json" };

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

const text = (g: ReturnType<typeof renderDefeatDebrief>): string => {
  const lines = g.cells.map((r) => r.map((c) => c.char).join(""));
  return lines.join("\n");
};

const RECIPES = [
  recipe("deck_street", 1, { ice_shard: 5 }),
  recipe("deck_corp", 2, { ice_shard: 30 }),
];

// The SAME registry the crafting screen reads (materials.json → MaterialDef).
const MATERIALS = makeMaterialsFromData(materialsData as unknown as Record<string, unknown>);
const NAME_BY_ID = Object.fromEntries(MATERIALS.map((m) => [m.id, m.name]));

describe("defeat debrief (C2 minimal slice)", () => {
  const summary = buildDefeatDebrief(
    run({ ice_shard: 12, data_fragment: 3 }, 7, 420),
    { credits: 0, materials: { upgrade_t3: 0 }, programs: [] },
    RECIPES,
    ["Ono-Sendai 11"],
    "flatline",
    NAME_BY_ID,
  );

  it("reports the real RESET and KEPT values and the craftable count", () => {
    expect(summary.lost).toEqual({ deck: 7, credits: 420 });
    expect(summary.kept.gear).toEqual(["Ono-Sendai 11"]);
    expect(summary.iceName).toBe("watchdog");
    // Only deck_street (ice_shard 5) is affordable from 12 ice_shard.
    expect(summary.craftable).toEqual({ count: 1, topTier: 1 });
  });

  it("names materials with the SAME display name the crafting screen uses", () => {
    // The kept materials carry materials.json's name, not the internal id.
    expect(summary.kept.materials).toEqual([
      { id: "ice_shard", name: "ICE Shard", qty: 12 },
      { id: "data_fragment", name: "Loose Data", qty: 3 },
    ]);
    for (const m of summary.kept.materials) {
      expect(m.name).toBe(MATERIALS.find((d) => d.id === m.id)?.name);
    }
    expect(text(renderDefeatDebrief(summary, 80, 50, "en"))).toContain("ICE Shard 12 · Loose Data 3");
  });

  it("falls back to the id when a material has no display name", () => {
    const s = buildDefeatDebrief(run({ mystery_goo: 4 }, 3, 10), null, RECIPES, [], "flatline", {});
    expect(s.kept.materials).toEqual([{ id: "mystery_goo", name: "mystery_goo", qty: 4 }]);
  });

  it("labels the loss by cause: flatline vs jacked out (never a false flatline)", () => {
    const runState = run({ ice_shard: 12 }, 7, 420);
    const seed = { credits: 0, materials: {}, programs: [] };
    const flat = buildDefeatDebrief(runState, seed, RECIPES, [], "flatline", NAME_BY_ID);
    const jacked = buildDefeatDebrief(runState, seed, RECIPES, [], "jackout", NAME_BY_ID);
    expect(text(renderDefeatDebrief(flat, 80, 50, "en"))).toContain("LOST — flatline");
    expect(text(renderDefeatDebrief(jacked, 80, 50, "en"))).toContain("LOST — jacked out");
    expect(text(renderDefeatDebrief(jacked, 80, 50, "en"))).not.toContain("flatline");
    // No cause → the neutral label only.
    const neutral = buildDefeatDebrief(runState, seed, RECIPES, [], "unknown", NAME_BY_ID);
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
        const t = lines.join("\n");
        expect(t).toContain(lang === "ko" ? "KEPT — 다음 런" : "KEPT — banked");
        expect(t).toContain("7"); // deck
        expect(t).toContain("420"); // credits
        // The display name shows when it fits, otherwise the count does — the
        // raw id never leaks and the total always survives.
        expect(t).toMatch(/ICE Shard|외 \d+종|\(\+\d+ more\)/);
        expect(t).not.toContain("ice_shard");
        // The honest expectation line is present in both languages.
        expect(t).toContain(lang === "ko" ? "여러 런에" : "fall over runs");
      }
    }
  });

  it("names the hidden remainder with a worded suffix (never a bare +N)", () => {
    const manyMaterials: Record<string, number> = {};
    for (let i = 0; i < 14; i += 1) manyMaterials[`material_${i}_long_name`] = i + 1;
    const manyGear = Array.from({ length: 14 }, (_, i) => `Salvaged Gear Item Number ${i}`);
    const loaded = buildDefeatDebrief(
      run(manyMaterials, 12, 9999),
      { credits: 0, materials: {}, programs: [] },
      RECIPES,
      manyGear,
      "flatline",
      {},
    );
    for (const [cols, rows] of [
      [80, 50],
      [40, 60],
    ] as const) {
      for (const lang of ["en", "ko"] as const) {
        const grid = renderDefeatDebrief(loaded, cols, rows, lang);
        const lines = grid.cells.map((r) => r.map((c) => c.char).join(""));
        // Every row is the panel width — a long list never spills.
        for (const line of lines) expect(line.length).toBe(cols);
        expect(lines.length).toBe(rows);
        const t = lines.join("\n");
        if (lang === "en") {
          // Worded: "(+N more)" — never a bare "+N" that reads as a quantity.
          expect(t).toMatch(/\(\+\d+ more\)/);
          expect(t).not.toMatch(/\d +\+\d/);
        } else {
          // "외 N종" (materials) / "외 N개" (gear).
          expect(t).toMatch(/외 \d+종/);
          expect(t).toMatch(/외 \d+개/);
        }
        // And no silent ellipsis truncation anywhere on this screen.
        expect(t).not.toContain("…");
      }
    }
  });
});
