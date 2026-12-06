import { describe, it, expect } from "vitest";
import { applyLootAction } from "../src/core/state/state_actions_phases";
import { MISSION_REWARD_MAP } from "../src/core/state/faction_reputation";
import type { GameState } from "../src/core/types";

/**
 * Which mission awards reputation to which faction.
 *
 * The rule used to be a substring match, so `vegas_stakeout` counted as `ta`
 * (the letters sit inside "stakeout") and `data_retrieval`, `first_contact`
 * and `armitage_infiltration` did too — 4 of 6 "ta" missions were false, and
 * every false award discounted Info Market prices for that faction. The rule
 * is now token-exact: a mission with no faction token belongs to nobody.
 *
 * Measured 2026-11-26 (`docs/design/ending-reachability-2026-11-26.md` §7).
 */
function terminalLootState(missionId: string): GameState {
  return {
    runPhase: "loot",
    phase: "victory",
    turnCount: 3,
    player: { hp: 48, maxHp: 100, alarm: 15, credits: 100, playerCombo: 0 },
    deck: [],
    discardPile: [],
    drawPile: [],
    iceRoster: [],
    activeIceIndex: 0,
    statusEffects: [],
    combatLog: [],
    vfxInstances: [],
    matrix: {
      nodes: [
        {
          id: "n1",
          zone: "mid",
          iceIds: [],
          // No forward path => terminal node => the run resolves its ending.
          adjacent: [],
          isBoss: false,
          reward: { credits: 0, materials: {} },
        },
      ],
    },
    visitedNodes: [0],
    currentNodeIndex: 0,
    selectedMatrixNodeIndex: null,
    encounterDecision: null,
    bypassedEncounterNodeIndex: null,
    missionsCompleted: ["m1"],
    missionId,
    tier: 1,
    mission: { id: missionId, arc: 1, rewards: { credits: 100 } },
    inventory: { programs: [], credits: 0, materials: {} },
    equipmentLoadout: {
      slots: {},
      totalStats: () => ({
        attackBonus: 0,
        critBonusPct: 0,
        damageBonusPct: 0,
        armorBonus: 0,
      }),
    },
    activeMutators: [],
    factionReputation: {},
    unlockedAchievements: [],
    achievementCredits: 0,
    factionScores: {},
  } as unknown as GameState;
}

function scoreAfter(missionId: string, faction: string): number {
  const after = applyLootAction(terminalLootState(missionId), { type: "confirm" });
  return (after.factionScores as Record<string, number>)[faction] ?? 0;
}

describe("mission faction is matched on whole tokens", () => {
  it("awards the faction when the id carries its token", () => {
    expect(scoreAfter("ta_heist", "ta")).toBe(MISSION_REWARD_MAP.ta);
    expect(scoreAfter("sense_net_tip", "sense_net")).toBe(MISSION_REWARD_MAP.sense_net);
    expect(scoreAfter("hosaka_extraction", "hosaka")).toBe(MISSION_REWARD_MAP.hosaka);
    // 2026-12-06: one maas mission added (fiction-derived, ADR-0365).
    expect(scoreAfter("maas_heist", "maas")).toBe(MISSION_REWARD_MAP.maas);
  });

  it("does not read a faction out of the middle of another word", () => {
    // "stakeout" contains "ta"; "retrieval"/"contact"/"infiltration" too.
    expect(scoreAfter("vegas_stakeout", "ta")).toBe(0);
    expect(scoreAfter("data_retrieval", "ta")).toBe(0);
    expect(scoreAfter("first_contact", "ta")).toBe(0);
    expect(scoreAfter("armitage_infiltration", "ta")).toBe(0);
  });
});
