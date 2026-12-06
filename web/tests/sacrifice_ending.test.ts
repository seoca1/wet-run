/** ADR-0263 amendment (2026-12-06) — a death shows the arc's sacrifice ending.
 *
 * Before this, a flatline parked on the combat FLATLINE screen and returned to
 * the title; the resolver's sacrifice branch (gate 3, `hpPct <= 0`) never
 * reached a screen. Now the death state resolves and renders that ending.
 * The resolver's gate ORDER is unchanged — verified below.
 */
import { describe, it, expect } from "vitest";
import { applyCombatAction } from "../src/core/combat/state_actions_combat";
import { getEndingById, resolveEnding } from "../src/core/combat/ending_resolver";
import { renderRunScreen } from "../src/renderer/run_screen";
import { makeInitialState } from "../src/core/state/state";
import { startingDeck } from "../src/core/state/starting_deck";
import { loadIceCatalog, loadMissionsCatalog, loadProgramsCatalog } from "../src/core/data_loaders";
import { gridText } from "./view_fixtures";
import iceJson from "../src/data/ice_types.json" with { type: "json" };
import missionsJson from "../src/data/missions.json" with { type: "json" };
import programsJson from "../src/data/programs.json" with { type: "json" };

const ice = loadIceCatalog(iceJson);
const missions = loadMissionsCatalog(missionsJson);
const programs = loadProgramsCatalog(programsJson);
const mission = Object.values(missions)[0]!;

const fresh = () =>
  makeInitialState(mission, Object.values(ice)[0]!, startingDeck(programs, "novice"));

describe("a death shows the sacrifice ending", () => {
  it("sets the state's endingChoice to the arc's sacrifice ending", () => {
    const dead = applyCombatAction(fresh(), { type: "jack_out" });
    expect(dead.runPhase).toBe("dead");
    const ending = getEndingById(dead.endingChoice ?? "");
    expect(ending?.category).toBe("sacrifice");
  });

  it("renders the sacrifice ending's name on the death screen", () => {
    const dead = applyCombatAction(fresh(), { type: "jack_out" });
    const view = renderRunScreen(dead, 80, 50);
    expect(view).not.toBeNull();
    const name = getEndingById(dead.endingChoice ?? "")!.nameEn.toUpperCase();
    expect(gridText(view!.grid)).toContain(name);
  });

  it("gate order unchanged: hp 0 wins over finishing and over wealth", () => {
    const e = resolveEnding({
      arc: 1,
      hp: 0,
      maxHp: 100,
      credits: 99999,
      missionsCompleted: 3,
      totalDeaths: 1,
      factionScores: {},
      choices: [],
    });
    expect(e.category).toBe("sacrifice");
  });

  it("keeps the terminal-loot endings: liberation and control still resolve", () => {
    const lib = resolveEnding({
      arc: 1,
      hp: 60,
      maxHp: 100,
      credits: 100,
      missionsCompleted: 3,
      totalDeaths: 0,
      factionScores: {},
      choices: [],
    });
    expect(lib.category).toBe("liberation");
    const ctrl = resolveEnding({
      arc: 1,
      hp: 60,
      maxHp: 100,
      credits: 20000,
      missionsCompleted: 0,
      totalDeaths: 0,
      factionScores: {},
      choices: [],
    });
    expect(ctrl.category).toBe("control");
  });
});
