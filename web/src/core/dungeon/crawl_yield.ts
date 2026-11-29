/** What a dungeon crawl yields (ADR-0358).
 *
 * The crawl was a dead end. The menu offered it as "side work" exactly when the
 * hoard was empty — and then descending, dying or jacking out moved nothing.
 * The design doc already assumed the crawl provides parts/data
 * (`docs/design/menu-interaction-2026-11-28.md` §4-b.3: "지금 크롤이 제공할 것
 * (부품/데이터)이 있을 때만"), but the code never banked it. This module is that
 * assumption, as a pure function.
 *
 * The yield is DEPTH, not kills: one `data_fragment` per floor below the entry
 * level. Depth is readable from the crawler state alone, cannot be farmed by
 * loitering on one floor, and mirrors ADR-0323's rule that a run keeps only what
 * it earned — entering and leaving immediately (level 0) mints nothing.
 */
import type { Inventory } from "../types";
import { addStacks } from "../state/wallet";

/** The material a crawl pulls. `data_fragment` is an existing mission material,
 *  so the crawl's yield feeds the same crafting recipes as a run's drops. */
export const CRAWL_YIELD_MATERIAL = "data_fragment";

/** The stacks a crawl at `level` yields. Level 0 (the entry floor) yields
 *  nothing — the player has to descend to earn. */
export function crawlYield(level: number): Readonly<Record<string, number>> {
  const floors = Math.floor(Number(level));
  if (!Number.isFinite(floors) || floors < 1) return {};
  return { [CRAWL_YIELD_MATERIAL]: floors };
}

/** The hoard after a crawl: what it held, plus what the crawl pulled. Returns
 *  the same object when the crawl yielded nothing, so callers can skip the
 *  write (the same "no change, no write" shape as `mergeDroppedEquipment`). */
export function bankCrawlYield(inventory: Inventory, level: number): Inventory {
  const yieldStacks = crawlYield(level);
  if (Object.keys(yieldStacks).length === 0) return inventory;
  return {
    ...inventory,
    materials: addStacks(inventory.materials, yieldStacks),
  };
}
