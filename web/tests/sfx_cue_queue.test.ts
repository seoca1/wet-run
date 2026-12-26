/** Stage 3 — the reducer queues a sound cue; the shell plays it.
 *
 * The rule that owns the sound ("that program hit") and the rule that owns
 * the speaker (Howler, in the HTML shell) are now separate. The reducer
 * *names* the cue; the shell *makes* it. This file locks that contract:
 *
 *  1. a program play queues a cue that survives the whole reducer chain
 *  2. a matrix step queues a cue
 *  3. the queue is invisible to `JSON.stringify` — the run golden and the
 *     save slot must not see it
 *  4. the queue does not leak into the next action (no replay)
 */

import { describe, it, expect } from "vitest";
import { applyAction, makeInitialState } from "../src/core/state/state";
import { takeSfxCues } from "../src/core/contract/sound";
import type { GameState, Ice, Mission, Program } from "../src/core/types";

const mockMission: Mission = {
  id: "test",
  title: "Test Mission",
  fixer: "test",
  arc: 1,
  zone: "test_zone",
  grade_min: 1,
  grade_max: 1,
  rewards: { credits: 100, materials: {} },
};

const mockProgram: Program = {
  id: "p1",
  name: "Attack",
  tier: 1,
  cost: 0,
  effect: "damage",
  description: "test program",
  aoe: false,
};

const mockIce: Ice = {
  id: "enemy1",
  name: "Test Enemy",
  tier: 1,
  hp: 1,
  maxHp: 50,
  armor: 0,
  personality: "aggressive",
  aggression: "standard",
  skills: [],
};

function makeCombatState(overrides: Partial<GameState> = {}): GameState {
  const state = makeInitialState(mockMission, mockIce, [mockProgram]);
  return {
    ...state,
    iceRoster: [mockIce],
    activeIceIndex: 0,
    phase: "combat",
    runPhase: "combat",
    lastEnemyAttackMs: 0,
    dixieLastAttackMs: 0,
    skillCooldowns: {},
    unlockedAchievements: [],
    achievementCredits: 0,
    ...overrides,
  };
}

describe("sound cue queue (stage 3)", () => {
  it("a program play queues a cue that survives the reducer chain", () => {
    const state = makeCombatState();
    const result = applyAction(state, { type: "use_program", programId: "p1" });
    const cues = takeSfxCues(result);
    expect(cues.length).toBeGreaterThan(0);
    expect(cues[0]).toBeTypeOf("string");
  });

  it("the same cue is queued once, however many times it fires", () => {
    const state = makeCombatState();
    const result = applyAction(state, { type: "use_program", programId: "p1" });
    const cues = takeSfxCues(result);
    expect(new Set(cues).size).toBe(cues.length);
  });

  it("the queue is invisible to JSON.stringify — the golden and the save cannot see it", () => {
    const state = makeCombatState();
    const result = applyAction(state, { type: "use_program", programId: "p1" });
    expect(takeSfxCues(result).length).toBeGreaterThan(0);
    // The state IS the game's identity; a cue must not rewrite it.
    expect(JSON.stringify(result)).not.toContain("sfxCues");
    expect(Object.keys(result)).not.toContain("sfxCues");
  });

  it("the queue is invisible to JSON.stringify even when it is enumerable", () => {
    const state = makeCombatState();
    const result = applyAction(state, { type: "use_program", programId: "p1" });
    // The queue must be *enumerable* so it survives a reducer's spread — but
    // `JSON.stringify` ignores symbol keys entirely, so enumerable costs
    // the golden nothing.
    expect(Object.getOwnPropertySymbols(result).length).toBe(1);
    expect(JSON.stringify(result)).not.toContain("sfx");
    expect(JSON.stringify(result)).not.toContain("sounds/");
  });

  it("the queue survives a spread — a reducer's composition cannot lose it", () => {
    const state = makeCombatState();
    const result = applyAction(state, { type: "use_program", programId: "p1" });
    const spread = { ...result };
    expect(takeSfxCues(spread).length).toBeGreaterThan(0);
  });

  it("the queue does not leak into the next action — no replay", () => {
    const state = makeCombatState();
    const afterProgram = applyAction(state, { type: "use_program", programId: "p1" });
    expect(takeSfxCues(afterProgram).length).toBeGreaterThan(0);
    // The next action starts from a state that carries no queue: a reducer
    // that spreads its input does not inherit the symbol, so the cue is
    // spent exactly once.
    const afterNext = applyAction(afterProgram, { type: "confirm" });
    expect(takeSfxCues(afterNext)).toEqual([]);
  });

  it("a matrix step queues a movement cue", () => {
    const state = makeInitialState(mockMission, mockIce, [mockProgram]);
    // The matrix flow is: pick a route (move_*), then travel to it (confirm).
    const routed = applyAction(state, { type: "move_south" });
    const routedNode = routed.selectedMatrixNodeIndex;
    if (routedNode == null) {
      // No route south — walk the other way until one exists.
      const north = applyAction(state, { type: "move_north" });
      expect(north.selectedMatrixNodeIndex).not.toBeNull();
      const traveled = applyAction(north, { type: "confirm" });
      expect(takeSfxCues(traveled).length).toBeGreaterThan(0);
      return;
    }
    const traveled = applyAction(routed, { type: "confirm" });
    expect(takeSfxCues(traveled).length).toBeGreaterThan(0);
  });

  it("an action that decides no sound queues nothing", () => {
    const state = makeCombatState();
    const result = applyAction(state, { type: "cycle_target" });
    expect(takeSfxCues(result)).toEqual([]);
  });
});
