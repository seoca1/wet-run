/** Meta ICE curve (2026-12-06): the run count raises ICE difficulty.
 *
 * The curve is applied at `encounterRoster`, so the bonus lifts the effective
 * grade used for ICE HP. 0 for a fresh profile / the balance harness. */
import { describe, it, expect } from "vitest";
import { encounterRoster } from "../src/core/state/encounter_verbs";
import { makeInitialState } from "../src/core/state/state";
import { startingDeck } from "../src/core/state/starting_deck";
import { loadIceCatalog, loadMissionsCatalog, loadProgramsCatalog } from "../src/core/data_loaders";
import { missionGradeOf } from "../src/core/combat/ice_scaling";
import iceJson from "../src/data/ice_types.json" with { type: "json" };
import missionsJson from "../src/data/missions.json" with { type: "json" };
import programsJson from "../src/data/programs.json" with { type: "json" };

const ice = loadIceCatalog(iceJson);
const missions = loadMissionsCatalog(missionsJson);
const programs = loadProgramsCatalog(programsJson);
// Lowest grade, so a +3 step is not clamped away by the grade cap.
const mission = Object.values(missions).sort((a, b) => missionGradeOf(a) - missionGradeOf(b))[0]!;

function onIceNode(bonus: number) {
  const base = makeInitialState(mission, Object.values(ice)[0]!, startingDeck(programs, "novice"));
  const iceIdx = base.matrix!.nodes.findIndex((n) => n.iceIds.length > 0);
  return { ...base, currentNodeIndex: iceIdx, iceTierBonus: bonus };
}

describe("meta ICE curve", () => {
  it("a positive bonus raises the encounter's ICE HP", () => {
    const flat = encounterRoster(onIceNode(0)).map((i) => i.hp);
    const stepped = encounterRoster(onIceNode(3)).map((i) => i.hp);
    expect(flat.length).toBe(stepped.length);
    expect(stepped.length).toBeGreaterThan(0);
    stepped.forEach((hp, i) => {
      expect(hp).toBeGreaterThanOrEqual(flat[i]!);
    });
    expect(stepped.some((hp, i) => hp > flat[i]!)).toBe(true);
  });

  it("a missing bonus is a no-op (the harness path)", () => {
    const base = makeInitialState(
      mission,
      Object.values(ice)[0]!,
      startingDeck(programs, "novice"),
    );
    const iceIdx = base.matrix!.nodes.findIndex((n) => n.iceIds.length > 0);
    const none = encounterRoster({ ...base, currentNodeIndex: iceIdx, iceTierBonus: undefined });
    const zero = encounterRoster({ ...base, currentNodeIndex: iceIdx, iceTierBonus: 0 });
    expect(none.map((i) => i.hp)).toEqual(zero.map((i) => i.hp));
  });
});
