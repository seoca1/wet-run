/** Regression guards for the portrait integration fixes (F1–F3, 2026-12-06).
 *
 * Each guard mirrors a deterministic probe from the merged-screen integration
 * check (`docs/design/integration-check-2026-12-06.md`) so the same defect
 * cannot return: the intermission exceeding the scene layer (F1), the sprawl map
 * mis-reading its orientation from the layered scene's aspect (F2), and the map
 * dropping/overlaying districts that do not fit the short portrait scene (F3).
 */
import { describe, it, expect } from "vitest";
import { renderMissionIntermission } from "../src/renderer/between_contract";
import { renderSprawlMap, placeDistricts, SPRAWL_DISTRICTS } from "../src/renderer/sprawl_map";
import { renderPreGameScreen } from "../src/renderer/pre_game_screen";
import { readControllerSource } from "./controller_source";
import { gridText, preGameView } from "./view_fixtures";

const count = (s: string, ch: string): number => s.split(ch).length - 1;

/** The sprawl map as the app composes it in the layered portrait view
 *  (cols=56, sceneRows=42) — the shape the integration check measured. */
function sprawl(orientation: "portrait" | "landscape", cols = 56, rows = 42): string {
  return gridText(
    renderSprawlMap({
      districts: SPRAWL_DISTRICTS,
      selectedDistrictIndex: 0,
      factionScores: { hosaka: 0, maas: 0, sense_net: 0, ta: 0 },
      activeContracts: [],
      revealedDungeons: new Set<string>(),
      language: "en",
      layout: { cols, rows, orientation },
    }),
  );
}

describe("F1 — the intermission is composed with the scene rows", () => {
  it("keeps its footer inside the grid it is handed", () => {
    const text = gridText(
      renderMissionIntermission(
        { dungeonAvailable: true, cursor: 0, factions: [{ label: "TA", score: 10 }] },
        56,
        42,
        "en",
      ),
    );
    const footer = text.split("\n").findIndex((line) => line.includes("[ENTER] pick"));
    expect(footer).toBeGreaterThanOrEqual(0);
    expect(footer).toBeLessThan(42);
  });

  it("the controller passes sceneRows, not rows, to the intermission", () => {
    const src = readControllerSource();
    const at = src.indexOf("renderMissionIntermission(");
    expect(at).toBeGreaterThanOrEqual(0);
    const call = src.slice(at, at + 500);
    expect(call).toContain("this.layout.sceneRows");
    expect(call).not.toContain("this.layout.rows");
  });
});

describe("F2 — the sprawl map adapts to the viewport, not the scene's aspect", () => {
  it("draws vertical connections in portrait (the map's own portrait path)", () => {
    const text = sprawl("portrait");
    expect(count(text, "│")).toBeGreaterThan(0);
    expect(count(text, "·")).toBe(0);
  });

  it("draws diagonal connections in landscape", () => {
    expect(count(sprawl("landscape"), "·")).toBeGreaterThan(0);
  });

  it("the controller hands the real orientation to the renderer", () => {
    expect(readControllerSource()).toContain("orientation: host.layout.orientation");
  });

  it("renderPreGameScreen forwards its orientation option to the map", () => {
    const view = preGameView({ screen: "sprawl_map" });
    const portrait = gridText(renderPreGameScreen(view, 56, 42, { orientation: "portrait" }).grid);
    const landscape = gridText(
      renderPreGameScreen(view, 56, 42, { orientation: "landscape" }).grid,
    );
    expect(count(portrait, "│")).toBeGreaterThan(0);
    expect(count(landscape, "·")).toBeGreaterThan(0);
  });
});

describe("F3 — every district fits the short portrait scene", () => {
  it("clamps the authored positions into the grid", () => {
    for (const d of placeDistricts(SPRAWL_DISTRICTS, 56, 42)) {
      expect(d.position.x).toBeGreaterThanOrEqual(7);
      expect(d.position.x).toBeLessThanOrEqual(48); // FREESIDE was x=70 → off a 56-col grid
      expect(d.position.y).toBeGreaterThanOrEqual(2);
      expect(d.position.y).toBeLessThanOrEqual(31); // MAAS y=32 sat under the panel top (33)
    }
  });

  it("leaves a wide desktop grid untouched", () => {
    const byId = new Map(placeDistricts(SPRAWL_DISTRICTS, 100, 60).map((d) => [d.id, d.position]));
    expect(byId.get("freeside")).toEqual({ x: 70, y: 8 });
    expect(byId.get("maas_biozone")).toEqual({ x: 45, y: 32 });
  });

  it("shows the districts that used to be off-grid or under the panel", () => {
    const text = sprawl("portrait");
    expect(text).toContain("MAAS BIOZONE"); // was overwritten by the detail panel
    expect(text).toContain("NIGHT MARKET");
    expect(text).toContain("█"); // FREESIDE's locked marker no longer clips off the edge
  });
});
