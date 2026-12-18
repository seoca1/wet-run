/** Non-combat phase action handlers — split from state_actions.ts per ADR-0110.
 *
 * Covers the phase transitions that do not run the combat tick:
 * - applyMatrixAction: matrix navigation + encounter entry
 * - applyLootAction: post-combat loot + mission completion
 * - applyDeathAction: death cycle / restart
 * - applyEndingAction: ending screen
 * - applyMenuAction: main menu
 * - applyApproachAction: pre-combat
 * - applyEndAction: victory/defeat exit
 *
 * The combat tick handlers live in `state_actions_combat.ts`; program
 * resolution lives in `state_actions_programs.ts`. All three are re-exported
 * from `state_actions.ts` so existing imports keep working.
 */

import type { GameState, GameAction, Program } from "../types";
import {
  import_vfx,
  import_vfx_deterministic,
  durationForKind,
  pickMovementSfxId,
} from "./state_helpers";
import { iceIntroPayload } from "../combat/combat_entry_vfx";
import { withSfxCue } from "../contract/sound";
import {
  applyEncounterDecision,
  encounterGateMessage,
  encounterGates,
  encounterResolved,
  openArrivalEncounter,
} from "./encounter_verbs";
import { createDeceasedJockey, generateDeathSummary } from "./death_cycle";
import { isTerminalNode } from "./run_end";
import { offeredCardIds, rewardProgram, uniqueChoicesFor } from "./card_reward";
import { offeredEquipmentDrop } from "./equipment_drops";
import { carriedConsumable } from "./consumables";
import { materialOfferForGrade } from "./material_market";
import { refillHand } from "../combat/hand";
import {
  BURN_COST,
  intelTargets,
  RECOVER_COST,
  RECOVER_MIN_COST,
  recoverHpAmount,
  VENT_COST,
  ventHpPrice,
  lootIntelPrice,
  lootRepairAmount,
  lootSlotChoice,
} from "./loot_choice";
import { bossGateNeed, missionGradeOf } from "../combat/ice_scaling";
import { activeIceOf } from "../combat/roster";
import { isCrawlVaultNode } from "./crawl_vault";
import { resolveEnding, type EndingContext, type ArcId } from "../combat/ending_resolver";
import { onMissionComplete, type FactionId } from "./faction_reputation";
import { recordMissionComplete, evaluateFarGridUnlock } from "../dungeon/far_grid_gate";
import { storageOf } from "../contract/storage";

/** Tier 5: matrix view actions (navigate, enter combat, jack out). */
export function applyMatrixAction(state: GameState, action: GameAction): GameState {
  if (state.encounterDecision && action.type !== "jack_out") {
    return applyEncounterDecision(state, action);
  }
  if (action.type === "confirm" && state.matrix != null) {
    const node = state.matrix.nodes[state.currentNodeIndex];
    if (!node) return state;
    const destination = state.selectedMatrixNodeIndex;
    // ADR-0250: the gate is on the entry only. Departing never reopens the
    // decision; load and run start open it instead (openArrivalEncounter).
    if (destination != null && node.adjacent.includes(destination)) {
      const target = state.matrix.nodes[destination];
      if (!target) return state;
      // ADR-0290: the core opens after a real path, not after a walk.
      if (target.isBoss) {
        const need = bossGateNeed(state);
        const have = (state.clearedEncounterNodes ?? []).length;
        if (have < need) {
          return {
            ...state,
            message: `Core sealed — ${need - have} more ICE must fall (${have}/${need}).`,
          };
        }
      }
      // The cue is queued, not played: the reducer decides *what* should
      // sound, the shell decides *how*. See `core/contract/sound.ts`.
      return withSfxCue(
        openArrivalEncounter({
          ...state,
          currentNodeIndex: destination,
          selectedMatrixNodeIndex: null,
          encounterDecision: null,
          visitedNodes: state.visitedNodes.includes(destination)
            ? state.visitedNodes
            : [...state.visitedNodes, destination],
          turnCount: state.turnCount + 1,
          // ADR-0359: a Data Vault announces itself and how to dive, so the
          // affordance is discoverable without a tutorial.
          message:
            isCrawlVaultNode(target) && !(state.divedVaults ?? []).includes(destination)
              ? "Data Vault — ENTER to dive, ↑↓ to move on"
              : `Moved to ${target.zone} — ↑↓ picks the next route`,
        }),
        pickMovementSfxId(true),
      );
    }
    // Enter with no route on the unresolved ICE you stand on enters it.
    if (encounterGates(state, state.currentNodeIndex)) {
      return {
        ...state,
        selectedMatrixNodeIndex: null,
        encounterDecision: { selectedVerb: null, probed: false },
        message: encounterGateMessage(state),
      };
    }
    if (encounterResolved(state, state.currentNodeIndex)) {
      return {
        ...state,
        message: "Encounter resolved — choose an adjacent route.",
      };
    }
    if (node.iceIds.length === 0) {
      return {
        ...state,
        message: "No ICE here — move to a node with an encounter.",
      };
    }
    return state;
  }

  // List navigation only: travel (including retreat) requires a separate confirm.
  if (
    (action.type === "move_north" ||
      action.type === "move_south" ||
      action.type === "move_east" ||
      action.type === "move_west") &&
    state.matrix != null
  ) {
    const node = state.matrix.nodes[state.currentNodeIndex];
    if (!node) return state;

    const forward = action.type === "move_south" || action.type === "move_east";
    const neighbours = node.adjacent;
    if (neighbours.length === 0) return { ...state, message: "No adjacent routes" };
    const current = neighbours.findIndex((i) => i === state.selectedMatrixNodeIndex);
    const index =
      current < 0
        ? forward
          ? 0
          : neighbours.length - 1
        : (current + (forward ? 1 : -1) + neighbours.length) % neighbours.length;
    return {
      ...state,
      selectedMatrixNodeIndex: neighbours[index],
      message: encounterGates(state, neighbours[index] ?? -1)
        ? "Route highlighted — ENTER enters its ICE; ↑↓ to change destination"
        : "Route highlighted — ENTER to travel; ↑↓ to change destination",
    };
  }

  if (action.type === "jack_out") {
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
  }
  if (action.type === "select_program") {
    return {
      ...state,
      message: "ENTER for encounter options; utility cards can SCAN before combat",
    };
  }
  return state;
}

export function applyLootAction(state: GameState, action: GameAction): GameState {
  // Mission complete: matrix cleared, OR dead-end node (no forward path), OR boss defeated.
  if (isTerminalNode(state)) return applyTerminalLoot(state, action);

  // ADR-0311: the unique pick comes before the stop and is free — it does not
  // touch `cardRewardTaken`, so every loot option is still available after it.
  const uniques = uniqueChoicesFor(state);
  if (uniques.length > 0) {
    if (action.type === "select_program") {
      const id = uniques[action.handIndex - 1];
      if (id === undefined) {
        return {
          ...state,
          message: `Pick 1-${uniques.length} — ENTER takes nothing`,
        };
      }
      const card = rewardProgram(id);
      if (card === undefined) return { ...state, uniquePickDone: true };
      return {
        ...state,
        // ADR-0278: on top of the draw pile, so the next encounter deals it.
        drawPile: [card, ...state.drawPile],
        inventory: {
          ...state.inventory,
          programs: [...state.inventory.programs, card],
        },
        uniquePickDone: true,
        message: `Acquired ${card.name} — ENTER for the loot stop`,
      };
    }
    if (action.type === "confirm" || action.type === "cancel") {
      return {
        ...state,
        uniquePickDone: true,
        message: "Unique skipped — ENTER for the loot stop",
      };
    }
    return state;
  }

  // ADR-0259: a non-terminal win offers cards — the run's only growth.
  // ADR-0282: the same screen is a spend — a program, a repair, or the credits.
  if (action.type === "select_program") {
    const choice = lootSlotChoice(action.handIndex);
    if (choice === "repair") return takeLootRepair(state);
    if (choice === "intel") return takeLootIntel(state);
    if (choice === "vent") return takeLootVent(state);
    if (choice === "burn") return takeLootBurn(state);
    if (choice === "recover") return takeLootRecover(state);
    if (choice === "gear") return takeLootGear(state);
    if (choice === "item") return takeLootItem(state);
    if (choice === "buy") return takeLootBuy(state);
    return takeCardReward(state, action.handIndex - 1);
  }
  if (action.type === "use_program") {
    return {
      ...state,
      message: "Hand empty — press ENTER to return to route selection",
    };
  }
  if (action.type !== "confirm") return state;
  // ENTER skips the card and travels on.
  return continueToMatrix(state);
}

/** Confirm (or ESC) on a terminal loot screen: the run is over. */
function applyTerminalLoot(state: GameState, action: GameAction): GameState {
  if (action.type === "select_program" || action.type === "use_program") {
    return {
      ...state,
      message: "Hand empty — press ENTER to finish the run",
    };
  }
  // ADR-0254: the terminal loot footer promises only ENTER, and cancel stays
  // a no-op, so the screen keeps saying the truth.
  if (action.type !== "confirm") return state;
  const missionFaction = getMissionFaction(state.mission.id);
  let updatedScores = state.factionScores;
  if (missionFaction) {
    updatedScores = onMissionComplete(updatedScores, missionFaction);
  }
  const arc: ArcId = (state.mission.arc as ArcId) || 1;
  // ADR-0213 Phase 2 + tightening: full Sprawl Arc-1 clear unlocks the Far
  // Grid. Always record the mission id; on Arc-1, route the unlock decision
  // through the helper (legacy flag short-circuits to keep already-unlocked
  // saves unlocked; otherwise the helper evaluates the full-clear rule).
  // The store rides on the state, so the reducer asks for it rather than
  // naming one — a rule that reached for `localStorage` itself could not be
  // reused by a shell that keeps its profile somewhere else.
  const storage = storageOf(state);
  recordMissionComplete(storage, state.mission.id);
  if (arc === 1) {
    evaluateFarGridUnlock(storage);
  }
  const ctx: EndingContext = {
    arc,
    hp: state.player.hp,
    maxHp: state.player.maxHp,
    // ADR-0279: the resolver reads what the run actually earned, the same
    // number the ending screen prints (ADR-0277). `inventory.credits` is the
    // mission's base reward seeded for crafting and never grows from combat, so
    // the `control` branch used it to test a wallet that combat could not fill:
    // reachable on 2 of 53 missions.
    credits: state.player.credits,
    // ADR-0315 slice 2: a campaign counts the missions it has finished. A run
    // without a contract (tests, older saves) is still the single mission it
    // always was, so it reports 1.
    missionsCompleted: (state.campaign?.completed ?? 0) + 1,
    totalDeaths: state.totalDeaths,
    factionScores: updatedScores,
    choices: [],
  };
  const ending = resolveEnding(ctx);
  return {
    ...state,
    runPhase: "ending",
    endingChoice: ending.id,
    factionScores: updatedScores,
  };
}

/**
 * Take the offered card at `index` (0-based).
 *
 * ADR-0261: taking no longer travels on immediately. The screen holds the
 * moment so the acquisition is visible, and ENTER carries on — the classic
 * "pick, then proceed" beat. `cardRewardTaken` records the choice so a reload
 * shows the same thing instead of offering a second card.
 */
function takeCardReward(state: GameState, index: number): GameState {
  if (state.cardRewardTaken) {
    const already = rewardProgram(state.cardRewardTaken);
    return {
      ...state,
      message: `${already?.name ?? state.cardRewardTaken} already taken — press ENTER`,
    };
  }
  const offered = offeredCardIds(state);
  const id = index >= 0 && index < offered.length ? offered[index] : undefined;
  if (id === undefined) {
    return {
      ...state,
      message:
        offered.length === 0
          ? "No new programs left — press ENTER to continue"
          : `Reward ${index + 1} does not exist — press ENTER to continue`,
    };
  }
  const card = rewardProgram(id);
  if (card === undefined) {
    return {
      ...state,
      message: "Reward unavailable — press ENTER to continue",
    };
  }
  return {
    ...state,
    // ADR-0278: the card goes on TOP of the draw pile, and the next encounter
    // opens on a full hand — so the card taken here is the next one dealt
    // instead of waiting for a recycle that a short run never reaches.
    drawPile: [card, ...state.drawPile],
    inventory: {
      ...state.inventory,
      programs: [...state.inventory.programs, card],
    },
    cardRewardTaken: card.id,
    message: `Acquired ${card.name} — press ENTER to continue`,
  };
}

/** Non-terminal loot resolution: travel on, taking whatever was chosen.
 *
 * ADR-0282: this no longer heals. Recovery is now the repair option on the loot
 * screen, so a runner that wants HP gives up the card for it. ENTER means "take
 * nothing and move on", which is a real choice rather than a no-op.
 */
function continueToMatrix(state: GameState, note = ""): GameState {
  const newVisited = state.visitedNodes.includes(state.currentNodeIndex)
    ? state.visitedNodes
    : [...state.visitedNodes, state.currentNodeIndex];
  // ADR-0261: name the card the player just took, so the destination carries
  // the growth instead of the reward vanishing with the screen.
  const taken = state.cardRewardTaken ? rewardProgram(state.cardRewardTaken) : undefined;
  const grown = taken ? `Took ${taken.name}. ` : "";
  // ADR-0278: the next encounter opens on a full hand. This runs after the card
  // reward is in the draw pile, so the card just taken is dealt here — a short
  // run used to end with the reward still unseen. Refilling at loot (not at
  // BREACH) keeps a SCAN spent on the encounter screen spent for that fight.
  const ready = refillHand({
    ...state,
    // ADR-0282: the next fight opens on a full hand; the reward card taken here
    // is the next one dealt.
    cardRewardTaken: null,
  });
  return {
    ...ready,
    runPhase: "matrix",
    selectedMatrixNodeIndex: null,
    visitedNodes: newVisited,
    phase: "approach",
    message: `${grown}${note}Choose an adjacent route — HP ${ready.player.hp}/${ready.player.maxHp}`,
  };
}

/** ADR-0282: spend the loot stop on a repair instead of a card. */
function takeLootRepair(state: GameState): GameState {
  const amount = lootRepairAmount(state.player.maxHp, missionGradeOf(state.mission));
  return continueToMatrix(
    {
      ...state,
      player: {
        ...state.player,
        hp: Math.min(state.player.maxHp, state.player.hp + amount),
      },
    },
    `Repair +${amount} HP. `,
  );
}

/** ADR-0295: spend credits to clear the trace the last kill left behind.
 *
 * ADR-0294 made the trace the cost of fighting. A cost with no answer is a trap,
 * so it can be paid off — but at a rate worse than the bounty that earned it
 * (~33cr per COST at g6 against 40), so venting is never a way to farm, only a
 * way to buy capacity when the next fight needs it more than the money does.
 */
function takeLootVent(state: GameState): GameState {
  const price = ventHpPrice(state.player.maxHp);
  if (state.player.hp <= price) {
    return {
      ...state,
      message: `Venting costs ${price} HP — you have ${state.player.hp}.`,
    };
  }
  const cleared = Math.min(VENT_COST, state.player.alarm);
  // Staying on the screen is the point: venting is a purchase, not a loot pick,
  // so it does not cost the card. The price is the whole cost.
  return {
    ...state,
    player: {
      ...state.player,
      hp: state.player.hp - price,
      alarm: Math.max(0, state.player.alarm - VENT_COST),
    },
    message: `Vented ${cleared} COST for ${price} HP (COST ${state.player.alarm - cleared}/100).`,
  };
}

/** The card a burn would take: the one the run would miss most (ADR-0296).
 *
 * Deterministic on purpose — the screen has no card picker, and asking the player
 * to choose WHICH card to lose turns a quick decision into a menu.
 *
 * The STRONGEST card is the measured choice, not the intuitive one: burning the
 * weakest is free (it was never going to be played), and the measurement showed
 * exactly that — it reopened the fight/skip lead at +6.9pp. Burning the card the
 * deck leans on is the first version that costs something.
 */
export function burnTarget(state: GameState): Program | null {
  const pools = [state.deck, state.drawPile, state.discardPile];
  let best: Program | null = null;
  for (const pile of pools) {
    for (const card of pile) {
      if (
        best === null ||
        card.tier > best.tier ||
        (card.tier === best.tier && card.id > best.id)
      ) {
        best = card;
      }
    }
  }
  return best;
}

/** True when there is a card the run can spare (it never burns the last one). */
function canBurn(state: GameState): boolean {
  const total = state.deck.length + state.drawPile.length + state.discardPile.length;
  return total > 1 && burnTarget(state) !== null;
}

/** ADR-0296: burn a card to clear the trace, instead of paying in HP.
 *
 * The curve never reads a card away from the runner, so this is the one exit that
 * cannot break the fitted balance; what it costs is the growth a fight was for.
 */
function takeLootBurn(state: GameState): GameState {
  const target = burnTarget(state);
  if (!target || !canBurn(state)) {
    return {
      ...state,
      message: "Nothing to burn — the deck cannot lose its last program.",
    };
  }
  const drop = (pile: ReadonlyArray<Program>): Program[] => {
    const out: Program[] = [];
    let removed = false;
    for (const card of pile) {
      if (!removed && card.id === target.id) {
        removed = true;
        continue;
      }
      out.push(card);
    }
    return out;
  };
  const cleared = Math.min(BURN_COST, state.player.alarm);
  return {
    ...state,
    deck: drop(state.deck),
    drawPile: drop(state.drawPile),
    discardPile: drop(state.discardPile),
    player: {
      ...state.player,
      alarm: Math.max(0, state.player.alarm - BURN_COST),
    },
    message: `Burned ${target.id} for ${cleared} COST (COST ${state.player.alarm - cleared}/100).`,
  };
}

/** ADR-0331: buy the grade's material offer with the run's credits.
 *
 * A purchase, not a loot pick — it does not cost the card. Repeatable while the
 * credits last; the price is the limit. */
function takeLootBuy(state: GameState): GameState {
  const offer = materialOfferForGrade(missionGradeOf(state.mission));
  if (offer === null) {
    return { ...state, message: "Nothing on the bench." };
  }
  if (state.player.credits < offer.price) {
    return {
      ...state,
      message: `${offer.name} costs ${offer.price}cr — you have ${state.player.credits}.`,
    };
  }
  const materials: Record<string, number> = { ...state.inventory.materials };
  materials[offer.materialId] = (materials[offer.materialId] ?? 0) + offer.quantity;
  return {
    ...state,
    player: { ...state.player, credits: state.player.credits - offer.price },
    inventory: { ...state.inventory, materials: Object.freeze(materials) },
    message: `Bought ${offer.quantity} ${offer.name} for ${offer.price}cr.`,
  };
}

/** ADR-0330: spend a carried consumable for a one-off effect.
 *
 * The dose buys shield pool for the next fight, not HP — the repair slot owns
 * HP, and a second repair would not be a decision. The spend goes through the
 * run's material wallet, which `mergeRunIntoWallet` now decrements correctly
 * (ADR-0330's other half). */
function takeLootItem(state: GameState): GameState {
  const item = carriedConsumable(state.inventory.materials);
  if (item === null) {
    return { ...state, message: "Nothing to use." };
  }
  const pool = Math.floor(state.player.maxHp * (item.shieldPct / 100));
  const materials: Record<string, number> = { ...state.inventory.materials };
  const left = (materials[item.id] ?? 0) - 1;
  if (left > 0) materials[item.id] = left;
  else delete materials[item.id];
  return {
    ...state,
    inventory: { ...state.inventory, materials: Object.freeze(materials) },
    statusEffects: [
      ...state.statusEffects,
      {
        kind: "shield",
        target: "player",
        magnitude: pool,
        remaining: 9999,
      },
    ],
    message: `Used ${item.name} — +${pool} shield for the next fight.`,
  };
}

/** ADR-0329: salvage the offered equipment drop.
 *
 * Taking it does NOT cost the card — like the repair/vent/recover slots it is a
 * purchase on the same screen, and the piece is granted when the run ends
 * (`main.ts` merges `droppedEquipment` into the owned set, the way materials
 * merge into the hoard). */
function takeLootGear(state: GameState): GameState {
  const id = offeredEquipmentDrop(state);
  if (id === null) {
    return { ...state, message: "Nothing on the bench." };
  }
  return {
    ...state,
    droppedEquipment: [...(state.droppedEquipment ?? []), id],
    message: `Salvaged ${id} — yours when the run ends.`,
  };
}

/** ADR-0298: turn spare capacity back into body.
 *
 * The mirror of `takeLootVent`, and the only way to spend a budget the run did not
 * need. It stays on the screen for the same reason: it is a purchase, not a loot
 * pick, so it never costs the card.
 */
function takeLootRecover(state: GameState): GameState {
  if (state.player.alarm < RECOVER_MIN_COST) {
    return {
      ...state,
      message: `The trace is too cold to draw on — needs ${RECOVER_MIN_COST} COST, you have ${state.player.alarm}.`,
    };
  }
  if (state.player.hp >= state.player.maxHp) {
    return { ...state, message: "Nothing to recover — already at full HP." };
  }
  const healed = recoverHpAmount(state.player.maxHp);
  return {
    ...state,
    player: {
      ...state.player,
      alarm: state.player.alarm - RECOVER_COST,
      hp: Math.min(state.player.maxHp, state.player.hp + healed),
    },
    message: `Recovered ${healed} HP for ${RECOVER_COST} COST (COST ${state.player.alarm - RECOVER_COST}/100).`,
  };
}

/** ADR-0287: spend the loot stop on route intel instead of a card.
 *
 * Information, never power: it reveals which ICE the routes ahead hold, and
 * nothing in combat or the ending resolver reads it. Buying it therefore cannot
 * move the difficulty curve, which is exactly why it is the one sink that four
 * rejected power-granting sinks left standing (ADR-0286).
 */
function takeLootIntel(state: GameState): GameState {
  const price = lootIntelPrice(missionGradeOf(state.mission));
  if (state.player.credits < price) {
    return {
      ...state,
      message: `Intel costs ${price}cr — you have ${state.player.credits}.`,
    };
  }
  const targets = intelTargets(
    state.matrix?.nodes ?? [],
    state.clearedEncounterNodes ?? [],
    state.bypassedEncounterNodes ?? [],
  );
  const revealed = new Set([...(state.intelNodes ?? []), ...targets]);
  return continueToMatrix(
    {
      ...state,
      player: { ...state.player, credits: state.player.credits - price },
      intelNodes: [...revealed],
    },
    `Intel paid (${price}cr): ${targets.length} encounters mapped. `,
  );
}

export function applyDeathAction(state: GameState, action: GameAction): GameState {
  if (action.type === "trigger_death") {
    const jockey = createDeceasedJockey({
      name: state.mission.title,
      characterId: "novice",
      grade: state.mission.grade ?? 1,
      missionId: state.mission.id,
      inventory: state.inventory.programs.map((p) => p.id),
      missionsCompleted: 0,
      dataRecovered: 0,
      playtimeMinutes: Math.floor(state.turnCount * 0.5),
    });
    const summary = generateDeathSummary(
      jockey,
      state.totalRuns,
      state.totalDeaths + 1,
      Math.max(state.longestRunMinutes, Math.floor(state.turnCount * 0.5)),
    );
    return {
      ...state,
      phase: "defeat",
      lastDeathSummary: summary,
      totalDeaths: state.totalDeaths + 1,
      deceasedJockeys: [...state.deceasedJockeys, jockey],
      message: "FLATLINE",
    };
  }
  if (action.type === "confirm" || action.type === "jack_out") {
    // The defeat screen must be escapable. ENTER / ESC end the run at the
    // title, mirroring the ending screen (ADR-0252). Before this the screen
    // accepted no input at all, so a flatline parked the player forever.
    return { ...state, phase: "menu", message: "FLATLINE — back at the title" };
  }
  if (action.type === "select_restart") {
    switch (action.choice) {
      case "new_jockey":
        return {
          ...state,
          phase: "menu",
          runPhase: "matrix",
          message: "Select a new jockey",
        };
      case "same_jockey":
        return {
          ...state,
          phase: "menu",
          runPhase: "matrix",
          player: { ...state.player, hp: state.player.maxHp, alarm: 0 },
          message: "The Finn took you back. Even dead, you owe him.",
        };
      case "hall_of_dead":
        return { ...state, phase: "menu", message: "Hall of Dead Jockeys" };
      case "main_menu":
        return { ...state, phase: "menu", runPhase: "matrix" };
    }
  }
  if (action.type === "view_hall_of_dead") {
    return { ...state, phase: "menu", message: "Hall of Dead Jockeys" };
  }
  return state;
}

export function applyEndingAction(state: GameState, action: GameAction): GameState {
  if (action.type === "confirm" || action.type === "jack_out") {
    return {
      ...state,
      phase: "menu",
      message: `Ending ${state.endingChoice}: returning to title`,
    };
  }
  return state;
}

export function applyMenuAction(state: GameState, action: GameAction): GameState {
  if (action.type === "confirm") {
    return {
      ...state,
      phase: "approach",
      message: "Jacking in...",
      vfxInstances: [
        ...state.vfxInstances,
        import_vfx("jackin_glitch", "", durationForKind("jackin_glitch")),
      ],
    };
  }
  if (action.type === "jack_out") {
    return { ...state, phase: "exit" };
  }
  return state;
}

export function applyApproachAction(state: GameState, action: GameAction): GameState {
  if (action.type === "confirm") {
    // P15 — combat entry presentation. The `ice_intro` banner ("INCOMING:
    // <ICE>" + scanning line) had a renderer but no spawn site, so combat
    // started as an instant cut from the approach screen.
    // `import_vfx_deterministic` draws no `Math.random` value — the balance
    // harness seeds `Math.random`, so a new `import_vfx` call here would
    // silently shift the ADR-0229 grade curve.
    // ADR-0278: name the ICE that is actually in front of the player. The
    // base ICE (`state.ice`) is only the mission's opening opponent.
    const opponent = activeIceOf(state);
    return {
      ...state,
      phase: "combat",
      message: `Combat vs ${opponent.name}`,
      turnCount: state.turnCount + 1,
      vfxInstances: [
        ...state.vfxInstances,
        import_vfx_deterministic(
          "ice_intro",
          iceIntroPayload(opponent.name),
          durationForKind("ice_intro"),
        ),
      ],
    };
  }
  if (action.type === "select_program") {
    return {
      ...state,
      message: "Press ENTER (or SPACE) to engage combat — programs activate during combat",
    };
  }
  if (action.type === "jack_out") {
    return { ...state, phase: "exit" };
  }
  return state;
}

export function applyEndAction(state: GameState, action: GameAction): GameState {
  if (action.type === "confirm") {
    return { ...state, phase: "exit" };
  }
  return state;
}

/** Mission ids carry their faction as a whole token (`ta_heist`,
 *  `sense_net_tip`). A substring rule read `vegas_stakeout` as `ta` (the
 *  letters sit inside "stakeout") and `data_retrieval` / `first_contact` /
 *  `armitage_infiltration` as `ta` as well — 4 of 6 "ta" missions were false,
 *  which quietly discounted Info Market prices (2026-11-26 measurement). Exact
 *  tokens keep the rule honest; a mission with no token belongs to nobody. */
function getMissionFaction(missionId: string): FactionId | null {
  const tokens = missionId.split("_");
  if (tokens.includes("hosaka")) return "hosaka";
  if (tokens.includes("maas")) return "maas";
  if (tokens.includes("sense") || tokens.includes("net")) return "sense_net";
  if (tokens.includes("ta")) return "ta";
  return null;
}
