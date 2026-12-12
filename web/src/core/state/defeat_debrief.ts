/** Defeat debrief summary (2026-12-11, "C2 minimal slice").
 *
 * Pure: builds the facts a post-defeat screen shows — what the run LOST and what
 * `settleRun` KEPT — from the REAL run state and the REAL recipe table. No rule
 * change; display only. Pillar 3: facts only, no reward, no mitigation.
 */
import type { GameState, Inventory } from "../types";
import type { Recipe } from "./crafting_flow";
import { earnedMaterials } from "./wallet";

export type DefeatCause = "flatline" | "jackout" | "abandon" | "unknown";

/** One kept material, resolved to the SAME display name the crafting screen
 * uses (`MaterialDef.name`), so the two screens never disagree. */
export interface DefeatMaterial {
  readonly id: string;
  readonly name: string;
  readonly qty: number;
}

export interface DefeatDebrief {
  /** Why the run ended, so the screen can say it truthfully. */
  readonly cause: DefeatCause;
  /** The ICE that took the node, if the state names one. */
  readonly iceName: string | null;
  /** The node the runner died on, if any. */
  readonly node: number | null;
  /** What the run loses (settleRun RESET). */
  readonly lost: { readonly deck: number; readonly credits: number };
  /** What the run keeps (settleRun KEPT): the earned materials + salvaged gear. */
  readonly kept: {
    /** Ordered as earned; `name` is the crafting screen's display name. */
    readonly materials: readonly DefeatMaterial[];
    readonly gear: readonly string[];
  };
  /** What the kept materials can craft right now (real recipe table). */
  readonly craftable: { readonly count: number; readonly topTier: number };
}

export function buildDefeatDebrief(
  run: GameState | null,
  seed: Inventory | null,
  recipes: ReadonlyArray<Recipe>,
  gearNames: readonly string[] = [],
  cause: DefeatCause = "flatline",
  /** id → display name (from `materials.json`). Missing ids fall back to the id. */
  materialNames: Readonly<Record<string, string>> = {},
): DefeatDebrief {
  // The KEPT side is the run's yield over the seed — the same math settleRun
  // uses (mergeRunIntoWallet subtracts the seed).
  const keptMaterials = run?.inventory
    ? earnedMaterials(run.inventory.materials, seed?.materials ?? {})
    : {};
  const materialEntries: DefeatMaterial[] = Object.entries(keptMaterials).map(([id, qty]) => ({
    id,
    name: materialNames[id] ?? id,
    qty,
  }));
  const node = run?.currentNodeIndex ?? null;
  const iceName = node === null ? null : (run?.matrix?.nodes[node]?.iceIds?.[0] ?? null);

  let count = 0;
  let topTier = 0;
  for (const recipe of recipes) {
    const affordable = Object.entries(recipe.materials).every(
      ([material, qty]) => (keptMaterials[material] ?? 0) >= qty,
    );
    if (affordable) {
      count += 1;
      topTier = Math.max(topTier, recipe.tierLevel);
    }
  }

  return {
    cause,
    iceName,
    node,
    lost: { deck: run?.deck.length ?? 0, credits: run?.player.credits ?? 0 },
    kept: { materials: materialEntries, gear: [...gearNames] },
    craftable: { count, topTier },
  };
}
