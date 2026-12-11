import type { GameAction, GameState, Ice, Program } from "../types";
import programs from "../../data/programs.json";
import iceTypesData from "../../data/ice_types.json";
import { loadIceCatalog } from "../data_loaders";
import { iceHpForGrade, missionGradeOf } from "../combat/ice_scaling";
import { clearIceEffects } from "../combat/ice_combat_effects";
import { durationForKind, import_vfx } from "./state_helpers";
import { t, type Language } from "../i18n";

// Owner-set route prices: the combat-only balance harness never walks the graph
// and cannot validate them. Validate the route economy with real play passes.
export const ENCOUNTER_VERB_COSTS = {
  probe: 8, // Small but nonzero information investment before committing.
  bypass: 60, // At most one bypass per run: COST only rises and the cap is 100.
  limit: 100, // Existing player.alarm cap; no new resource or TRACE coupling.
} as const;

export const ENCOUNTER_VERBS = ["PROBE", "BYPASS", "BREACH", "JACK OUT", "SCAN"] as const;
export type EncounterVerb = (typeof ENCOUNTER_VERBS)[number];

// parseProgram drops role; resolve catalog metadata here without changing combat.
// Utility T1–T3 all grant the same intel, with no tier-scaled price or effect.
const scanProgramIds = new Set(
  Object.entries(programs)
    .filter(([, program]) => program.role === "utility")
    .map(([id]) => id),
);

export function encounterScanProgram(state: GameState): Program | undefined {
  return state.deck.find((program) => scanProgramIds.has(program.id));
}

/** Why BYPASS is unavailable, or null when it is. The renderer passes the UI
 * language so the reason matches the screen; every state-message caller keeps
 * the default `"en"`, so `state.message` is unchanged (2026-12-11 i18n slice). */
export function bypassBlockReason(state: GameState, language: Language = "en"): string | null {
  const node = state.matrix?.nodes[state.currentNodeIndex];
  if (!node) return t("encounter.bypass_no_encounter", language);
  // applyLootAction completes the run only after combat at these terminal nodes.
  if (node.isBoss) return t("encounter.bypass_must_breach", language);
  if (node.adjacent.length === 0) return t("encounter.bypass_no_route", language);
  return null;
}

/** ADR-0250: a node is resolved for travel once cleared or bypassed this run. */
export function encounterResolved(state: GameState, index: number): boolean {
  return (
    (state.clearedEncounterNodes?.includes(index) ?? false) ||
    (state.bypassedEncounterNodes?.includes(index) ?? false)
  );
}

/** Unresolved ICE at `index`: arriving opens the decision, leaving is blocked. */
export function encounterGates(state: GameState, index: number): boolean {
  const node = state.matrix?.nodes[index];
  return node !== undefined && node.iceIds.length > 0 && !encounterResolved(state, index);
}

function bypassPayable(state: GameState): boolean {
  return (
    bypassBlockReason(state) === null &&
    state.player.alarm + ENCOUNTER_VERB_COSTS.bypass <= ENCOUNTER_VERB_COSTS.limit
  );
}

/** Message shown when the gate opens the decision: every way forward. */
export function encounterGateMessage(state: GameState): string {
  const bypass =
    bypassBlockReason(state) !== null
      ? "BYPASS: blocked here"
      : !bypassPayable(state)
        ? "BYPASS: COST too high"
        : `BYPASS: ${ENCOUNTER_VERB_COSTS.bypass} COST (once per run)`;
  // ADR-0323: settleRun banks the run's materials, and salvaged gear becomes
  // owned, on every end path. So a blocked runner keeps its growth — name that
  // here, or JACK OUT reads as pure loss.
  return `Travel blocked. BREACH: fight. ${bypass}. JACK OUT: abandon run. Gear and materials carry over — grow, then return.`;
}

function exitsHint(state: GameState): string {
  return bypassPayable(state)
    ? "Exits: BYPASS, BREACH, JACK OUT."
    : "Exits: BREACH, JACK OUT (BYPASS blocked).";
}

/** Load and run start count as an arrival: standing on unresolved ICE with no
 * decision open opens it, so a save-reload cannot skip the encounter. */
export function openArrivalEncounter(state: GameState): GameState {
  if (
    state.runPhase !== "matrix" ||
    state.encounterDecision ||
    !encounterGates(state, state.currentNodeIndex)
  )
    return state;
  return {
    ...state,
    selectedMatrixNodeIndex: null,
    encounterDecision: { selectedVerb: null, probed: false },
    message: encounterGateMessage(state),
  };
}

/** JACK OUT (verb or ESC) on the Matrix ends the run: the controller must
 * leave the board, or Enter would land back on the same ICE. */
export function runAbandoned(previous: GameState, next: GameState): boolean {
  return (
    previous.runPhase === "matrix" &&
    previous.phase !== "menu" &&
    next.runPhase === "matrix" &&
    next.phase === "menu"
  );
}

/** Verbs the arrows can land on: SCAN needs a utility program in hand. */
function selectableVerbs(state: GameState): readonly EncounterVerb[] {
  const scannable = encounterScanProgram(state) !== undefined;
  return ENCOUNTER_VERBS.filter((verb) => verb !== "SCAN" || scannable);
}

/** The ICE catalog, loaded once. `encounterRoster` resolves the node's ids
 * against it; cloning the mission's opening ICE made every encounter a copy of
 * that one ICE (name, armor, skills) with only the id swapped — the boss room
 * was fought as a 35 HP "Wisp". */
let iceCatalogCache: Readonly<Record<string, Ice>> | null = null;
function iceCatalog(): Readonly<Record<string, Ice>> {
  iceCatalogCache ??= loadIceCatalog(iceTypesData);
  return iceCatalogCache;
}

export function encounterRoster(state: GameState): readonly Ice[] {
  const node = state.matrix?.nodes[state.currentNodeIndex];
  if (!node || node.iceIds.length === 0) return [];
  const catalog = iceCatalog();
  const activeIce = state.iceRoster[state.activeIceIndex] ?? state.ice;
  const encounterMultiplier = state.activeMutators.includes("ice_x2") ? 2 : 1;
  const baseCount = Math.min(node.iceIds.length * encounterMultiplier, 4);
  // Meta ICE curve (2026-12-06): the profile's difficulty step raises the
  // effective grade, so ICE HP scales with runs finished. 0 in the harness.
  const grade = missionGradeOf(state.mission) + (state.iceTierBonus ?? 0);
  // Preserve the existing roster construction, including ICE_X2 cycling.
  return Array.from({ length: baseCount }, (_, i) => {
    const id = node.iceIds[i % node.iceIds.length] ?? activeIce.id;
    // The node names the ICE; the catalog is what that name means. Falling
    // back to `activeIce` keeps a hand-built state (tests, old saves) playable.
    const entry = catalog[id] ?? activeIce;
    const hp =
      node.iceHp[i % Math.max(1, node.iceHp.length)] ??
      iceHpForGrade(entry, grade, node.isBoss === true);
    return { ...entry, id, hp, maxHp: hp };
  });
}

export function applyEncounterDecision(state: GameState, action: GameAction): GameState {
  const decision = state.encounterDecision;
  if (!decision) return state;
  if (["move_north", "move_south", "move_east", "move_west"].includes(action.type)) {
    const forward = action.type === "move_south" || action.type === "move_east";
    const verbs = selectableVerbs(state);
    const current = verbs.findIndex((verb) => verb === decision.selectedVerb);
    const index =
      current < 0
        ? forward
          ? 0
          : verbs.length - 1
        : (current + (forward ? 1 : -1) + verbs.length) % verbs.length;
    return {
      ...state,
      encounterDecision: { ...decision, selectedVerb: verbs[index] ?? null },
    };
  }
  if (action.type !== "confirm") return state;
  const verb = decision.selectedVerb;
  const revealed = `Threat already revealed. ${exitsHint(state)}`;
  switch (verb) {
    case null:
      return {
        ...state,
        message: `Nothing selected. Press ↓ to pick a verb, then ENTER. ${exitsHint(state)}`,
      };
    case "SCAN": {
      if (decision.probed) return { ...state, message: revealed };
      const program = encounterScanProgram(state);
      if (!program) {
        return {
          ...state,
          message: "SCAN unavailable — no utility program in hand.",
        };
      }
      const spentIndex = state.deck.indexOf(program);
      return {
        ...state,
        deck: state.deck.filter((_, index) => index !== spentIndex),
        discardPile: [...state.discardPile, program],
        encounterDecision: { ...decision, probed: true },
        message: `${program.name} discarded — threat revealed; combat card spent.`,
      };
    }
    case "PROBE":
    case "BYPASS": {
      const bypassReason = bypassBlockReason(state);
      if (verb === "BYPASS" && bypassReason) {
        return { ...state, message: `BYPASS blocked — ${bypassReason}` };
      }
      if (verb === "PROBE" && decision.probed) return { ...state, message: revealed };
      const cost = verb === "PROBE" ? ENCOUNTER_VERB_COSTS.probe : ENCOUNTER_VERB_COSTS.bypass;
      if (state.player.alarm + cost > ENCOUNTER_VERB_COSTS.limit) {
        return {
          ...state,
          message: `COST too high for ${verb} — choose another verb.`,
        };
      }
      const paid = {
        ...state,
        player: { ...state.player, alarm: state.player.alarm + cost },
      };
      return verb === "PROBE"
        ? {
            ...paid,
            encounterDecision: { ...decision, probed: true },
            message: bypassReason
              ? "Threat revealed — choose BREACH or JACK OUT."
              : "Threat revealed — choose BYPASS or BREACH.",
          }
        : {
            ...paid,
            encounterDecision: null,
            selectedMatrixNodeIndex: null,
            bypassedEncounterNodes: [
              ...(state.bypassedEncounterNodes ?? []),
              state.currentNodeIndex,
            ],
            message: "Bypassed — no reward. Routes are open: ↑↓ then ENTER.",
          };
    }
    case "BREACH": {
      const node = state.matrix?.nodes[state.currentNodeIndex];
      if (!node || state.clearedEncounterNodes?.includes(state.currentNodeIndex)) return state;
      const iceRoster = encounterRoster(state);
      const matrixEntryVfx = [import_vfx("room_flash", "TIER_GOLD", 1)];
      if (node.eventKind === "cache") {
        matrixEntryVfx.push(import_vfx("data_acquired", "", durationForKind("data_acquired")));
      }
      return {
        ...clearIceEffects(state),
        encounterDecision: null,
        selectedMatrixNodeIndex: null,
        runPhase: "combat",
        phase: "approach",
        message: `Entering ${node.zone}... (${iceRoster.length} ICE)`,
        iceRoster,
        activeIceIndex: 0,
        bossPhase: node.isBoss ? 1 : 0,
        turnCount: state.turnCount + 1,
        vfxInstances: [...state.vfxInstances, ...matrixEntryVfx],
      };
    }
    case "JACK OUT":
      return {
        ...state,
        encounterDecision: null,
        phase: "menu",
        message: "Jacked out — run abandoned",
        vfxInstances: [
          ...state.vfxInstances,
          import_vfx("jackout_whiteout", "", durationForKind("jackout_whiteout")),
        ],
      };
    default: {
      const exhaustive: never = verb;
      return exhaustive;
    }
  }
}
