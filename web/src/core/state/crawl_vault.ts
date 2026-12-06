/** The in-run Data Vault (ADR-0359).
 *
 * The crawl used to be a menu row. The owner's direction: it should be part of
 * the run, "an extra mission for items". So the matrix now carries one Data
 * Vault — a node with no ICE — and confirming on it (with no route picked)
 * dives into the old server. What the dive pulls is banked into the run.
 *
 * The vault is marked deterministically in `dungeonToMatrix`, so it survives a
 * save/reload exactly. `divedVaults` remembers which ones are spent, so one
 * vault cannot be farmed for infinite loot.
 *
 * The rules are pure and here, not in the controller, so they are testable
 * without a browser or a screen.
 */
import type { GameState, MatrixNode } from "../types";
import { addStacks } from "./wallet";
import { crawlEquipmentDrop, crawlYield } from "../dungeon/crawl_yield";
import { offeredCardIds, rewardProgram } from "./card_reward";

/** Depth at which a dive also pulls a program card, not just data. */
export const CRAWL_CARD_DEPTH = 3;

/** Is this matrix node a Data Vault? */
export function isCrawlVaultNode(node: MatrixNode | undefined): boolean {
  return node?.isCrawlVault === true;
}

/** Does the run stand on a Data Vault it has not dived yet? */
export function crawlVaultReady(state: GameState): boolean {
  if (state.runPhase !== "matrix" || state.matrix === null) return false;
  const node = state.matrix.nodes[state.currentNodeIndex];
  if (!isCrawlVaultNode(node)) return false;
  return !(state.divedVaults ?? []).includes(state.currentNodeIndex);
}

/** The run after a dive of `depth` floors: materials by depth, a program card
 *  at `CRAWL_CARD_DEPTH`, and the vault marked dived. Pure — the same inputs
 *  always give the same run, and nothing reads a clock. */
export function applyDiveReward(state: GameState, depth: number, roll = 1): GameState {
  const yieldStacks = crawlYield(depth);
  const materials = addStacks(state.inventory.materials, yieldStacks);
  let drawPile = state.drawPile;
  let gotCard = false;
  if (depth >= CRAWL_CARD_DEPTH) {
    const id = offeredCardIds(state)[0];
    const card = id ? rewardProgram(id) : undefined;
    if (card) {
      drawPile = [...state.drawPile, card];
      gotCard = true;
    }
  }
  // ADR-0366: a deep enough dive can also drop gear. It joins the run's
  // salvaged set, which becomes owned at run end (ADR-0329). `roll` is the
  // caller's RNG draw; the default (1) never drops, keeping pure tests stable.
  const drop = crawlEquipmentDrop(depth, roll);
  const droppedEquipment = drop
    ? [...(state.droppedEquipment ?? []), drop]
    : state.droppedEquipment;
  // The yield's own total, not the merged stack — the message must not claim
  // every material the run already held.
  const pulled = Object.values(yieldStacks).reduce((sum, n) => sum + n, 0);
  const dived = [...new Set([...(state.divedVaults ?? []), state.currentNodeIndex])].sort(
    (a, b) => a - b,
  );
  const floors = `${depth} floor${depth === 1 ? "" : "s"}`;
  return {
    ...state,
    inventory: { ...state.inventory, materials },
    drawPile,
    droppedEquipment,
    divedVaults: dived,
    message: `Vault dived — ${floors}, ${pulled} data pulled${gotCard ? " + 1 program" : ""}${drop ? ` + gear ${drop}` : ""}.`,
  };
}
