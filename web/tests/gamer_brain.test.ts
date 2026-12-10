/** ADR-0371 — the adaptive brain: policy, novelty, stall escape, effect table. */
import { describe, it, expect } from "vitest";
import {
  Brain,
  actionContext,
  dungeonKey,
  legalKeys,
  lowestGradeIndex,
  missionSelectKey,
  firstHop,
  nearestEncounter,
  policyKey,
  stepToward,
  STALL_THRESHOLD,
} from "../scripts/gamer/brain";
import { contextKey, type DungeonProjection, type Observation } from "../scripts/gamer/projection";
import { makeObservation, makeState, obsWith, preRun } from "./gamer_fixtures";
import { worthRepairing } from "../scripts/play_policy";
import { LOOT_REPAIR_SLOT } from "../src/core/state/loot_choice";

describe("policy keys", () => {
  it("advances the menu and skips the prologue", () => {
    expect(policyKey(preRun("menu"))).toBe("Enter");
    expect(policyKey(preRun("graphic_novel"))).toBe("Escape");
  });

  it("dismisses a card that owns the screen", () => {
    const beat = {
      ...preRun("prep"),
      ui: { beat: true, runIntro: false, coldOpen: null, lootRowButtons: 0 },
    };
    const intro = {
      ...preRun("prep"),
      ui: { beat: false, runIntro: true, coldOpen: null, lootRowButtons: 0 },
    };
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

describe("the brain", () => {  it("learns which keys move state in a context", () => {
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

describe("the dungeon crawl", () => {
  const OPEN = ["#####", "#...#", "#...#", "#...#", "#####"];
  // Blocks only (1,2): the path detours right, down, down, left.
  const WALL = ["#####", "#...#", "##..#", "#...#", "#####"];
  const snap = (over: Partial<DungeonProjection> = {}): DungeonProjection => ({
    pos: { x: 1, y: 1 },
    level: 0,
    hp: 30,
    maxHp: 30,
    alarm: 0,
    turn: 0,
    over: false,
    stairsDown: { x: 1, y: 3 },
    walkable: OPEN,
    ...over,
  });

  it("walks straight toward the down-stairs", () => {
    expect(dungeonKey(snap())).toBe("ArrowDown");
  });

  it("routes around a wall to reach the stairs", () => {
    const d = snap({ walkable: WALL });
    // (1,2) is a wall, so the first step is right, not down.
    expect(stepToward(d, d.stairsDown!)).toBe("ArrowRight");
  });

  it("leaves once it has descended enough, or the body is low, or the budget is spent", () => {
    expect(dungeonKey(snap({ level: 2 }))).toBe("Escape");
    expect(dungeonKey(snap({ hp: 10 }))).toBe("Escape");
    expect(dungeonKey(snap({ turn: 999 }))).toBe("Escape");
    expect(dungeonKey(snap({ over: true }))).toBe("Escape");
  });

  it("leaves when the level has no down-stairs", () => {
    expect(dungeonKey(snap({ stairsDown: null }))).toBe("Escape");
  });

  it("the policy hands the crawl to the dungeon key", () => {
    const obs = { ...obsWith({}, "dungeon"), dungeon: snap() };
    expect(policyKey(obs)).toBe("ArrowDown");
  });
});

describe("between-leg screens", () => {
  it("takes the advance and the next leg", () => {
    expect(policyKey(obsWith({}, "contract_prep"))).toBe("Enter");
    expect(policyKey(obsWith({}, "mission_intermission"))).toBe("Enter");
  });
});

describe("mission select", () => {
  it("picks the lowest-grade row, not row 0", () => {
    expect(lowestGradeIndex([5, 4, 5, 2, 2, 5])).toBe(3);
    expect(lowestGradeIndex([1, 2])).toBe(0);
    expect(lowestGradeIndex([])).toBe(0);
  });

  it("walks the cursor to it, then confirms", () => {
    const ms = { selected: 0, grades: [5, 4, 2, 3] };
    expect(missionSelectKey(ms)).toBe("ArrowDown"); // 0 -> 2
    expect(missionSelectKey({ selected: 2, grades: ms.grades })).toBe("Enter");
    expect(missionSelectKey({ selected: 3, grades: ms.grades })).toBe("ArrowUp");
  });

  it("the policy uses the projection on the mission list", () => {
    const obs = { ...preRun("mission_select"), missionSelect: { selected: 0, grades: [5, 2] } };
    expect(policyKey(obs)).toBe("ArrowDown");
  });
});

describe("loot", () => {
  const lootObs = (state: Parameters<typeof obsWith>[0], rowButtons: number) => {
    const o = obsWith(state);
    return { ...o, ui: { ...o.ui, lootRowButtons: rowButtons } };
  };

  it("takes the first reward when the row has a touch target", () => {
    expect(policyKey(lootObs({ runPhase: "loot", taken: null }, 3))).toBe("1");
  });

  it("confirms once a card is taken, or when a touch run has nothing to tap", () => {
    expect(policyKey(lootObs({ runPhase: "loot", taken: "scan" }, 3))).toBe("Enter");
    // A touch run with no reward button has nothing to tap -> confirm.
    expect(policyKey(lootObs({ runPhase: "loot", taken: null }, 0), undefined, "value", true)).toBe(
      "Enter",
    );
    // A keyboard run has no reward row at all (it is a touch-overlay element),
    // but its digits still work, so it takes the card.
    expect(
      policyKey(lootObs({ runPhase: "loot", taken: null, hp: 118, maxHp: 120 }, 0)),
    ).toBe("1");
  });

  it("confirms when the game says press ENTER (an empty offer)", () => {
    expect(
      policyKey(
        lootObs({ runPhase: "loot", taken: null, msg: "Hand empty — press ENTER to finish" }, 3),
      ),
    ).toBe("Enter");
  });
});

describe("loot repair policy (ADR-0377)", () => {
  const lootObs = (state: Parameters<typeof obsWith>[0]) => {
    const o = obsWith(state);
    return { ...o, ui: { ...o.ui, lootRowButtons: 3 } };
  };

  it("reuses play_policy's value rule (ADR-0305)", () => {
    // The shared rule: repair only when HP is low AND the repair is worth it.
    expect(worthRepairing(10, 120, 3)).toBe(true);
    expect(worthRepairing(115, 120, 3)).toBe(false); // nearly full -> card
    expect(worthRepairing(120, 120, 3)).toBe(false);
  });

  it("spends the stop on HP when low under the value policy", () => {
    expect(policyKey(lootObs({ runPhase: "loot", taken: null, hp: 10, maxHp: 120, grade: 3 }))).toBe(
      String(LOOT_REPAIR_SLOT),
    );
  });

  it("takes the card when healthy, and always under the card policy", () => {
    const healthy = lootObs({ runPhase: "loot", taken: null, hp: 118, maxHp: 120, grade: 3 });
    expect(policyKey(healthy)).toBe("1");
    const hurt = lootObs({ runPhase: "loot", taken: null, hp: 10, maxHp: 120, grade: 3 });
    expect(policyKey(hurt, undefined, "card")).toBe("1");
  });
});

describe("g6 stall fix — the free unique pick (ADR-0378)", () => {
  const loot = (state: Parameters<typeof obsWith>[0]) => {
    const o = obsWith({ runPhase: "loot", ...state });
    return { ...o, ui: { ...o.ui, lootRowButtons: 0 } };
  };

  it("takes the first unique while the free pick is open, never the repair slot", () => {
    // uniqueDone false = the pick is open: slots are the uniques, slot 4 is not
    // a repair there (pressing it did nothing, 11 repeats -> the g6 stall).
    expect(policyKey(loot({ taken: null, hp: 10, maxHp: 240, grade: 6, uniqueDone: false }))).toBe(
      "1",
    );
  });

  it("applies the repair rule only after the pick is resolved", () => {
    expect(policyKey(loot({ taken: null, hp: 10, maxHp: 240, grade: 6, uniqueDone: true }))).toBe(
      String(LOOT_REPAIR_SLOT),
    );
  });
});

describe("legal actions (2026-12-10, ADR-0376 follow-up)", () => {
  it("classifies the screen/phase into the context the policy and legality share", () => {
    expect(actionContext(preRun("graphic_novel"))).toBe("graphic_novel");
    expect(actionContext(preRun("menu"))).toBe("menu");
    expect(actionContext(preRun("prep"))).toBe("prep");
    expect(actionContext(obsWith({ runPhase: "loot", phase: "victory" }))).toBe("loot");
    expect(actionContext(obsWith({ runPhase: "matrix", phase: "approach" }))).toBe("board");
    expect(actionContext(obsWith({ runPhase: "matrix", phase: "combat" }))).toBe("board");
    expect(actionContext(obsWith({ runPhase: "ending" }))).toBe("ending");
    // A card owns the screen regardless of the run phase.
    expect(
      actionContext({
        ...obsWith({ runPhase: "matrix" }),
        ui: { ...obsWith().ui, beat: true },
      }),
    ).toBe("card");
  });

  it("lists the keys each context actually accepts", () => {
    expect(legalKeys(preRun("graphic_novel"))).toEqual(["Escape", "ArrowRight"]);
    expect(legalKeys(preRun("prep"))).toEqual(["ArrowUp", "ArrowDown", "Enter", "Escape"]);
    expect(legalKeys(obsWith({ runPhase: "loot", phase: "victory" }))).toContain("1");
    const board = legalKeys(obsWith({ runPhase: "matrix", phase: "approach" }));
    expect(board).toContain("Enter");
    expect(board).toContain("ArrowDown");
    // ESCAPE is NOT legal on the board — that was the run-ending input.
    expect(board).not.toContain("Escape");
  });

  it("always contains the policy's chosen key (single-basis invariant)", () => {
    const battery: Observation[] = [
      preRun("menu"),
      preRun("graphic_novel"),
      preRun("settings"),
      preRun("briefing"),
      preRun("prep"),
      preRun("between_contract"),
      {
        ...preRun("mission_select"),
        missionSelect: { selected: 0, grades: [1, 3, 5] },
      },
      obsWith({ runPhase: "matrix", phase: "approach" }),
      obsWith({ runPhase: "matrix", phase: "combat" }),
      obsWith({ runPhase: "matrix", phase: "approach", decision: true, verb: "BREACH" }),
      obsWith({ runPhase: "matrix", phase: "approach", decision: true, verb: "BYPASS" }),
      obsWith({ runPhase: "loot", phase: "victory", taken: null, hp: 10, maxHp: 240, grade: 6 }),
      obsWith({ runPhase: "loot", phase: "victory", taken: "x" }),
      obsWith({ runPhase: "loot", phase: "victory", taken: null, uniqueDone: false }),
      obsWith({ runPhase: "ending" }),
      obsWith({ runPhase: "dead" }),
      obsWith({ phase: "combat" }),
      makeObservation({
        screen: "dungeon",
        dungeon: {
          pos: { x: 1, y: 1 },
          level: 1,
          hp: 10,
          maxHp: 10,
          alarm: 0,
          turn: 0,
          over: false,
          stairsDown: { x: 1, y: 2 },
          walkable: ["###", "#.#", "#.#", "#.#"],
        },
      }),
    ];
    for (const o of battery) {
      const k = policyKey(o);
      if (k !== null) expect(legalKeys(o)).toContain(k);
    }
  });
});

describe("no-dive variant (P1 transfer check, 2026-12-10)", () => {
  // Standing on an undived Data Vault with an encounter one node away.
  const vaultHere = obsWith({
    cur: 0,
    sel: null,
    nodes: [
      { adj: [1], ice: 0, boss: false, vault: true },
      { adj: [0], ice: 1, boss: false, vault: false },
    ],
  });

  it("dives the vault by default (shipped policy unchanged)", () => {
    expect(policyKey(vaultHere)).toBe("Enter");
  });

  it("targets the nearest encounter instead when noDive is set", () => {
    expect(policyKey(vaultHere, undefined, "value", false, true)).toBe("ArrowDown");
  });
});

describe("no-crawl variant (P1 transfer check, 2026-12-10)", () => {
  const dungeon: DungeonProjection = {
    pos: { x: 1, y: 1 },
    level: 1,
    hp: 10,
    maxHp: 10,
    alarm: 0,
    turn: 0,
    over: false,
    stairsDown: { x: 1, y: 3 },
    walkable: ["###", "#.#", "#.#", "#.#"],
  };

  it("walks toward the stairs by default", () => {
    expect(dungeonKey(dungeon)).toBe("ArrowDown");
  });

  it("leaves the crawl at once when noCrawl is set", () => {
    expect(dungeonKey(dungeon, true)).toBe("Escape");
  });
});
