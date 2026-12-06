/** ADR-0371 — the adaptive brain: policy, novelty, stall escape, effect table. */
import { describe, it, expect } from "vitest";
import {
  Brain,
  firstHop,
  nearestEncounter,
  policyKey,
  STALL_THRESHOLD,
} from "../scripts/gamer/brain";
import { contextKey } from "../scripts/gamer/projection";
import { makeState, obsWith, preRun } from "./gamer_fixtures";

describe("policy keys", () => {
  it("advances the menu and skips the prologue", () => {
    expect(policyKey(preRun("menu"))).toBe("Enter");
    expect(policyKey(preRun("graphic_novel"))).toBe("Escape");
  });

  it("dismisses a card that owns the screen", () => {
    const beat = { ...preRun("prep"), ui: { beat: true, runIntro: false, coldOpen: null } };
    const intro = { ...preRun("prep"), ui: { beat: false, runIntro: true, coldOpen: null } };
    expect(policyKey(beat)).toBe("Enter");
    expect(policyKey(intro)).toBe("Enter");
  });

  it("fires the strongest affordable card in combat", () => {
    const key = policyKey(
      obsWith({
        phase: "combat",
        deck: [
          { id: "weak", cost: 1, tier: 1 },
          { id: "strong", cost: 2, tier: 5 },
        ],
      }),
    );
    expect(key).toBe("2"); // slot 2 is the tier-5 card
  });

  it("falls back to Enter when nothing is affordable", () => {
    expect(policyKey(obsWith({ phase: "combat", alarm: 100 }))).toBe("Enter");
  });

  it("navigates the matrix toward the nearest encounter", () => {
    const nodes = [
      { adj: [1], ice: 0, boss: false, vault: false },
      { adj: [0], ice: 1, boss: false, vault: false },
    ];
    expect(policyKey(obsWith({ cur: 0, sel: null, nodes }))).toBe("ArrowDown"); // select hop 1
    expect(policyKey(obsWith({ cur: 0, sel: 1, nodes }))).toBe("Enter"); // then confirm
    expect(policyKey(obsWith({ cur: 1, sel: 1, nodes }))).toBe("Enter"); // on the target
  });

  it("Enters an undived vault it stands on, but not one already dived", () => {
    const nodes = [
      { adj: [1], ice: 0, boss: false, vault: true },
      { adj: [0], ice: 1, boss: false, vault: false },
    ];
    // Fresh vault: confirm to dive.
    expect(policyKey(obsWith({ cur: 0, sel: null, nodes, visited: [0], divedVaults: [] }))).toBe(
      "Enter",
    );
    // Dived vault: a spent node — navigate it like any other, do not keep Entering.
    expect(policyKey(obsWith({ cur: 0, sel: null, nodes, visited: [0], divedVaults: [0] }))).toBe(
      "ArrowDown",
    );
  });
});

describe("board helpers", () => {
  it("nearestEncounter walks to the closest unresolved ICE", () => {
    const st = makeState({
      cur: 0,
      nodes: [
        { adj: [1], ice: 0, boss: false, vault: false },
        { adj: [0, 2], ice: 0, boss: false, vault: false },
        { adj: [1], ice: 1, boss: false, vault: false },
      ],
    });
    expect(nearestEncounter(st)).toBe(2);
    expect(firstHop(st, 0, 2)).toBe(1);
  });
});

describe("the brain", () => {
  it("learns which keys move state in a context", () => {
    const brain = new Brain();
    const before = preRun("menu");
    brain.record(before, ["Enter"], true);
    brain.record(before, ["Enter"], true);
    brain.record(before, ["ArrowDown"], false);
    const state = brain.toState();
    expect(state.effects[contextKey(before)].Enter).toEqual({ tried: 2, changed: 2 });
    expect(state.effects[contextKey(before)].ArrowDown).toEqual({ tried: 1, changed: 0 });
  });

  it("follows the policy when it has an opinion", () => {
    const d = new Brain().choose(preRun("menu"), 0);
    expect(d.source).toBe("policy");
    expect(d.keys).toEqual(["Enter"]);
  });

  it("probes an unseen context with an untried key (novelty)", () => {
    const d = new Brain().choose(preRun("mystery_screen"), 0);
    expect(d.source).toBe("novelty");
  });

  it("abandons the policy once it has stalled", () => {
    const d = new Brain().choose(preRun("menu"), STALL_THRESHOLD);
    expect(d.source).toBe("explore");
  });

  it("prefers the least-tried key when exploring", () => {
    const brain = new Brain();
    const before = preRun("menu");
    brain.record(before, ["Enter"], false);
    brain.record(before, ["Enter"], false);
    brain.record(before, ["Escape"], false);
    // "ArrowUp" has never been tried, so explore lands on it.
    expect(brain.choose(before, STALL_THRESHOLD).keys).toEqual(["ArrowUp"]);
  });
});
