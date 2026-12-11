import type { GameState } from "../core/types";
import { renderMatrix } from "./matrix";
import { renderEndingScreen, renderLootScreen } from "./ending";
import { jockeyHandle } from "../core/state/jockey";
import type { ScreenView } from "./screen_view";
import type { Language } from "../core/i18n";
import { renderGrid } from "./combat_grid";
import { groupStatusByTarget } from "./status_hud";
import { buildHudLines } from "../core/state/state";
import { isTerminalNode } from "../core/state/run_end";
import { burnTarget } from "../core/state/state_actions_phases";
import type { GrowthReveal } from "./growth_reveal";
import { offeredCardIds, rewardProgram, uniqueChoicesFor } from "../core/state/card_reward";
import { formatRewardOption } from "../core/combat/program_affordance";
import { programEffectExplain } from "../core/combat/program_effects";
import { missionGradeOf } from "../core/combat/ice_scaling";
import { offeredEquipmentDrop } from "../core/state/equipment_drops";
import { carriedConsumable } from "../core/state/consumables";
import { materialOfferForGrade } from "../core/state/material_market";
import {
  BURN_COST,
  LOOT_BURN_SLOT,
  LOOT_BUY_SLOT,
  LOOT_GEAR_SLOT,
  LOOT_ITEM_SLOT,
  LOOT_INTEL_SLOT,
  LOOT_RECOVER_SLOT,
  LOOT_REPAIR_SLOT,
  LOOT_VENT_SLOT,
  RECOVER_COST,
  VENT_COST,
  canRecover,
  lootIntelPrice,
  lootRepairAmount,
  lootRepairPctForGrade,
  recoverHpAmount,
  ventHpPrice,
} from "../core/state/loot_choice";
import { ENDINGS } from "../core/combat/ending_resolver";
import { composeCombatVfx } from "./combat_vfx";
import { composeFloatingDamage, overlayShake } from "./combat_overlay";
import type { ShakeState } from "./screen_shake";
import { renderEncounterDecision } from "./encounter";
import type { DialogueBeat } from "../core/state/event_beats";
import type { MatrixTravelFrame } from "./matrix_travel";

/** The same full-grid dimensions used by matrix, loot, ending and combat views. */
export function runScreenLayout(cols: number, rows: number) {
  return { cols, rows } as const;
}

/**
 * The ending's arc number, for the narrow right-hand HUD.
 *
 * The HUD panel is 10 columns wide at the 40-column layout, so a line has
 * to stay short: the canvas squeezes an over-long line instead of
 * truncating it, and the glyphs overlap. The ending's own name is already
 * on the grid, so the arc number is the part the HUD adds.
 */
export function endingArcLabel(choice: string | null): string {
  const ending = choice ? ENDINGS.find((e) => e.id === choice) : undefined;
  return ending ? `ARC ${ending.arc}` : "ARC ?";
}

/** Display-only narrative a run screen speaks (ADR-0317 3b).
 *
 * Passed in rather than read from `GameState`: it depends on the profile (which
 * beats have been heard, the UI language), not on the run. Both fields are
 * optional and mutually exclusive in practice — the encounter screen and the
 * ending screen are different `runPhase`s.
 */
export interface RunNarrative {
  readonly iceVoice?: DialogueBeat | null;
  readonly signoff?: DialogueBeat | null;
}

/** Compose non-combat run phases, retaining message-derived loot and HUD text.
 * `matrixTravel` is the controller's current traversal frame (visual only). */
export function renderRunScreen(
  state: GameState,
  cols: number,
  rows: number,
  matrixEntryHint = false,
  matrixTravel: MatrixTravelFrame | null = null,
  growth: GrowthReveal | null = null,
  narrative: RunNarrative | null = null,
  /** UI language for in-run labels (2026-12-10 i18n slice). Default "en". */
  language: Language = "en",
): ScreenView | null {
  const layout = runScreenLayout(cols, rows);
  switch (state.runPhase) {
    case "matrix": {
      if (state.encounterDecision)
        return renderEncounterDecision(state, cols, rows, narrative?.iceVoice ?? null, language);
      const matrix = state.matrix;
      if (!matrix) return null;
      return {
        grid: renderMatrix(
          matrix,
          state.currentNodeIndex,
          state.visitedNodes,
          layout.cols,
          layout.rows,
          state.clearedEncounterNodes?.includes(state.currentNodeIndex)
            ? (state.iceRoster[state.activeIceIndex] ?? null)
            : null,
          state.selectedMatrixNodeIndex ?? null,
          state.clearedEncounterNodes ?? [],
          matrixEntryHint,
          matrixTravel,
          state.bypassedEncounterNodes ?? [],
          state.intelNodes ?? [],
          state.divedVaults ?? [],
          language,
        ),
        hud: [
          "MATRIX",
          "",
          `Node ${state.currentNodeIndex + 1}/${matrix.nodes.length}`,
          // ADR-0262: the arrival note — the board otherwise never shows the
          // growth, so the card is named while the runner is back in play.
          ...(growth?.arrivalLines ?? []),
        ],
      };
    }
    case "ending":
      return {
        grid: renderEndingScreen(
          state.endingChoice,
          layout.cols,
          layout.rows,
          {
            mission: state.mission.title,
            jockey: jockeyHandle(state.jockeyId),
            hp: state.player.hp,
            maxHp: state.player.maxHp,
            credits: state.player.credits,
            turns: state.turnCount,
          },
          narrative?.signoff ?? null,
        ),
        // The grid already shows the ending's name, so the HUD carries the
        // arc number. The raw id ("arc4_liberation_front", 23 chars) was
        // squeezed by the canvas HUD at the 40-column layout, where the
        // panel is 10 columns wide — the glyphs overlapped and the line
        // was unreadable (ADR-0251 rule 5: the screen must be readable
        // and must say what it means).
        hud: ["ENDING", "", endingArcLabel(state.endingChoice)],
      };
    case "dead":
      // ADR-0263 amendment (2026-12-06): a death shows the arc's SACRIFICE
      // ending (gate 3, hpPct <= 0), not a bare FLATLINE. Same screen as the
      // ending; ENTER/ESC returns to the title via `applyDeathAction`.
      return {
        grid: renderEndingScreen(
          state.endingChoice,
          layout.cols,
          layout.rows,
          {
            mission: state.mission.title,
            jockey: jockeyHandle(state.jockeyId),
            hp: state.player.hp,
            maxHp: state.player.maxHp,
            credits: state.player.credits,
            turns: state.turnCount,
          },
          narrative?.signoff ?? null,
        ),
        hud: ["SACRIFICE", "", endingArcLabel(state.endingChoice)],
      };
    case "loot": {
      const creditsMatch = state.message.match(/\+(\d[\d,]*)\s+credits/);
      const lootMatch = state.message.match(/Loot:\s*(.+)$/);
      const rewardCredits = creditsMatch
        ? parseInt((creditsMatch[1] ?? "").replace(/,/g, ""), 10)
        : 0;
      const lootText = lootMatch ? `Loot: ${lootMatch[1]}` : "";
      // ADR-0311: the unique does not spend the stop, so its confirmation must
      // not take the offer rows the way the loot-card commit panel does. It
      // goes on the message row instead, and the options stay visible.
      const acquired =
        lootText === "" && state.message.startsWith("Acquired ")
          ? (state.message.split(" — ")[0] ?? "")
          : "";
      const messageLine = lootText !== "" ? lootText : acquired;
      // A terminal node ends the run on confirm — no heal, no route.
      const terminal = isTerminalNode(state);
      // ADR-0311: the free unique pick renders first, in the same panel. It is
      // one row per answer, and ENTER skips it.
      const uniqueIds = terminal ? [] : uniqueChoicesFor(state);
      if (uniqueIds.length > 0) {
        const uniqueOffers: string[] = [];
        const detailRows: number[] = [];
        uniqueIds.forEach((id, i) => {
          const card = rewardProgram(id);
          if (!card) return;
          // The whole answer name matters here; the 40-column layout fits it.
          uniqueOffers.push(formatRewardOption(i + 1, card, false, 14));
          const explain = programEffectExplain(card, cols < 60);
          if (explain !== "") {
            detailRows.push(uniqueOffers.length);
            uniqueOffers.push(`   ${explain}`);
          }
        });
        const uniqueHint =
          cols < 40 ? `1-${uniqueIds.length}: pick` : `1-${uniqueIds.length}: unique · ENTER: skip`;
        return {
          grid: renderLootScreen(
            state.player.hp,
            state.player.maxHp,
            layout.cols,
            layout.rows,
            rewardCredits,
            messageLine,
            terminal,
            uniqueOffers,
            -1,
            growth?.lootCommit ?? null,
            uniqueHint,
            "unique",
            detailRows,
          ),
          hud: ["UNIQUE", "", uniqueHint],
        };
      }
      // ADR-0259: a non-terminal win offers cards; a terminal one ends the run.
      const takenId = state.cardRewardTaken ?? null;
      const ids = terminal ? [] : offeredCardIds(state);
      // ADR-0282: the loot screen is a spend — programs 1-3, repair 4,
      // credits 5. Built here so the renderer just prints the lines.
      const grade = missionGradeOf(state.mission);
      const offers = ids
        .map((id, i) => {
          const card = rewardProgram(id);
          return card ? formatRewardOption(i + 1, card, id === takenId) : "";
        })
        .filter((line) => line.length > 0);
      const takenIndex = takenId === null ? -1 : ids.indexOf(takenId);
      // ADR-0299: at 40 columns the full offer lines were clipped mid-word
      // ("name the rout", "+75 HP → 2"), which hides the price the player is
      // being asked to pay. Narrow layouts get short forms that still say the
      // number that matters.
      // 76 is the widest full line (intel, 72) plus the margin. Below it the
      // short form is used, so the offered numbers still fit on the panel.
      const narrow = cols < 76;
      // ADR-0329: a salvage offer, when this stop has one.
      const gearDrop = !terminal && takenId === null ? offeredEquipmentDrop(state) : null;
      // ADR-0330: a carried consumable, when the run has one.
      const useItem =
        !terminal && takenId === null ? carriedConsumable(state.inventory.materials) : null;
      // ADR-0331: the grade's material offer, bought with the run's credits.
      const buyOffer =
        !terminal && takenId === null ? materialOfferForGrade(missionGradeOf(state.mission)) : null;
      // ADR-0251 rule 5: do not promise a key that does nothing. The trace exits
      // only exist while there is a trace, and both of them stay open, so a deep
      // hole can be cleared in one stop (ADR-0297) — which is worth saying.
      const traceExits: string[] = [];
      if (!terminal && state.player.alarm > 0) {
        traceExits.push("6: vent");
        if (burnTarget(state)) traceExits.push("7: burn");
      }
      if (!terminal && canRecover(state)) {
        traceExits.push("8: syphon");
      }
      const lootHintFull =
        [
          "1-3: card",
          "4: repair",
          "5: intel",
          ...traceExits,
          ...(gearDrop !== null ? ["9: gear"] : []),
          ...(useItem !== null ? ["10: use"] : []),
          ...(buyOffer !== null ? ["11: buy"] : []),
        ].join(" · ") +
        (traceExits.includes("6: vent") && traceExits.includes("7: burn") ? " · 6+7 stack" : "");
      // ADR-0299: the 40-column panel has 36 usable columns, so the hint gets a
      // short form rather than being clipped mid-word.
      const offeredSlots = [
        5,
        ...traceExits.map((e) => Number(e.split(":")[0])),
        ...(gearDrop !== null ? [9] : []),
        ...(useItem !== null ? [10] : []),
        ...(buyOffer !== null ? [11] : []),
      ];
      const maxSlot = terminal ? 5 : Math.max(...offeredSlots);
      const lootHint =
        lootHintFull.length <= cols - 4 ? lootHintFull : `1-3 card · 4-${maxSlot} options`;
      if (!terminal && takenId === null) {
        const repair = lootRepairAmount(state.player.maxHp, grade);
        const repairPct = lootRepairPctForGrade(grade);
        const healed = Math.min(state.player.maxHp, state.player.hp + repair);
        offers.push(
          // ADR-0307: the percent matters more than the points. At g6 a 28% patch
          // looks like a big number and is not — the ICE hits for more than that
          // per turn — so the screen states the share, not just the HP.
          narrow
            ? `${LOOT_REPAIR_SLOT} REPAIR +${repairPct}% (${repair}HP) → ${healed}/${state.player.maxHp}`
            : `${LOOT_REPAIR_SLOT} REPAIR          +${repairPct}% (${repair} HP)  → ${healed}/${state.player.maxHp}`,
        );
        // ADR-0287: information, not power. Priced so it competes with a card
        // on a decision, not on a stat.
        const intelPrice = lootIntelPrice(grade);
        offers.push(
          narrow
            ? `${LOOT_INTEL_SLOT} INTEL ${intelPrice}cr`
            : `${LOOT_INTEL_SLOT} INTEL           ${intelPrice}cr — name the routes ahead (spends this stop)`,
        );
        // ADR-0329: a salvaged equipment drop, when this stop offers one.
        if (gearDrop !== null) {
          offers.push(
            narrow
              ? `${LOOT_GEAR_SLOT} GEAR ${gearDrop}`
              : `${LOOT_GEAR_SLOT} GEAR            ${gearDrop} — salvage (yours when the run ends)`,
          );
        }
        // ADR-0330: spend a carried consumable.
        if (useItem !== null) {
          const pool = Math.floor(state.player.maxHp * (useItem.shieldPct / 100));
          offers.push(
            narrow
              ? `${LOOT_ITEM_SLOT} USE ${useItem.name}`
              : `${LOOT_ITEM_SLOT} USE             ${useItem.name} — +${pool} shield for the next fight`,
          );
        }
        // ADR-0331: buy the grade's material offer with the run's credits.
        if (buyOffer !== null) {
          offers.push(
            narrow
              ? `${LOOT_BUY_SLOT} BUY ${buyOffer.name} x${buyOffer.quantity} ${buyOffer.price}cr`
              : `${LOOT_BUY_SLOT} BUY             ${buyOffer.name} x${buyOffer.quantity} — ${buyOffer.price}cr`,
          );
        }
        // ADR-0295: the only way back from the trace, priced above what a kill
        // pays so it buys capacity rather than farming it.
        if (state.player.alarm > 0) {
          const ventedNow = Math.min(VENT_COST, state.player.alarm);
          const ventHp = ventHpPrice(state.player.maxHp);
          offers.push(
            narrow
              ? `${LOOT_VENT_SLOT} VENT ${ventHp}HP → ${state.player.alarm - ventedNow}/100`
              : `${LOOT_VENT_SLOT} VENT            ${ventHp} HP — clear ${ventedNow} COST → ${state.player.alarm - ventedNow}/100`,
          );
          // ADR-0296: the same capacity bought with growth instead of body.
          const spare = burnTarget(state);
          if (spare) {
            offers.push(
              narrow
                ? `${LOOT_BURN_SLOT} BURN ${spare.id}(T${spare.tier}) → ${Math.min(BURN_COST, state.player.alarm)}`
                : `${LOOT_BURN_SLOT} BURN            ${spare.id} (T${spare.tier}) — clear ${Math.min(BURN_COST, state.player.alarm)} COST`,
            );
          }
          // ADR-0298: the same trade in the other direction — spare capacity
          // bought back into body.
          if (canRecover(state)) {
            const healed = recoverHpAmount(state.player.maxHp);
            offers.push(
              narrow
                ? `${LOOT_RECOVER_SLOT} SYPHON ${RECOVER_COST} → +${healed}HP`
                : `${LOOT_RECOVER_SLOT} SYPHON          ${RECOVER_COST} COST — +${healed} HP → ${Math.min(state.player.maxHp, state.player.hp + healed)}/${state.player.maxHp}`,
            );
          }
        }
      }
      return {
        grid: renderLootScreen(
          state.player.hp,
          state.player.maxHp,
          layout.cols,
          layout.rows,
          rewardCredits,
          messageLine,
          terminal,
          offers,
          takenIndex,
          growth?.lootCommit ?? null,
          lootHint,
        ),
        // Only ENTER does anything on the loot screen: `applyLootAction`
        // ignores cancel and the move keys, so promising "↑↓: navigate" or
        // "ESC: back" would be a false affordance (ADR-0251 rule 5). The
        // line is kept short for the HUD panel — the canvas squeezes an
        // over-long line instead of truncating it — and the grid footer
        // carries the full wording.
        hud: [
          "LOOT",
          "",
          terminal
            ? "ENTER: run ends"
            : takenIndex >= 0
              ? "ENTER: continue"
              : offers.length > 0
                ? lootHint
                : "ENTER: route",
        ],
      };
    }
    default:
      return null;
  }
}

/** Build combat's base grid from HP deltas and target-specific status effects. */
export function renderCombatScreen(
  view: {
    readonly state: GameState;
    readonly iceDelta: number | null;
    readonly playerDelta: number | null;
    /** ADR-0251: the touch overlay's program buttons carry the hand (same
     * rows, same facts) and sit over the canvas hand band, so the canvas
     * leaves that band empty instead of drawing text under the buttons. */
    readonly handOnOverlay?: boolean;
  },
  cols: number,
  rows: number,
) {
  const statusGroups = groupStatusByTarget(view.state.statusEffects, view.state.activeIceIndex);
  const layout = runScreenLayout(cols, rows);
  return renderGrid(
    view.state,
    view.iceDelta,
    view.playerDelta,
    statusGroups,
    layout.cols,
    layout.rows,
    view.handOnOverlay === true,
  );
}

/** Layer VFX, then damage numbers, leaving the stored base grid unchanged. */
export function composeCombatScreen(
  state: GameState,
  reducedMotion: boolean,
): ScreenView & { readonly shake?: ShakeState } {
  const hud = buildHudLines(state);
  if (state.vfxInstances.length === 0) return { grid: state.grid, hud };
  const layout = runScreenLayout(state.grid.width, state.grid.height);
  const composed = composeCombatVfx(state.grid, state.vfxInstances, layout.cols, layout.rows);
  return {
    grid: composeFloatingDamage(composed, state.vfxInstances, layout.cols, layout.rows),
    hud,
    shake: overlayShake(state.vfxInstances, reducedMotion),
  };
}
