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
import { DEFAULT_EQUIPMENT } from "../state/equipment_catalog";

/** The material a crawl pulls. `data_fragment` is an existing mission material,
 *  so the crawl's yield feeds the same crafting recipes as a run's drops. */
export const CRAWL_YIELD_MATERIAL = "data_fragment";

/** Material pulled per floor descended.
 *
 * Retuned 2026-12-06 from 1 to 2 after `scripts/crawl_yield_probe.ts` measured
 * the average dive at ~2.05 floors: at 1/floor a crawl yielded ~2.05
 * `data_fragment`, only 0.68 of the cheapest recipe (3), so the "restock" side
 * job could not fund a single recipe. At 2/floor the average is ~4.1 — one
 * budget recipe with margin. (Owner-set parameter; see ADR-0360.) */
export const CRAWL_YIELD_PER_FLOOR = 2;

/** The stacks a crawl at `level` yields. Level 0 (the entry floor) yields
 *  nothing — the player has to descend to earn. */
export function crawlYield(level: number): Readonly<Record<string, number>> {
  const floors = Math.floor(Number(level));
  if (!Number.isFinite(floors) || floors < 1) return {};
  return { [CRAWL_YIELD_MATERIAL]: floors * CRAWL_YIELD_PER_FLOOR };
}

/** Chance a qualifying dive also drops one piece of gear (ADR-0366). */
export const CRAWL_DROP_CHANCE = 0.25;

/** A gear id a dive at `level` drops, or null. Pure — the caller supplies the
 *  roll — so the reward stays deterministic under a seeded RNG.
 *
 *  Floors 1-2 pay materials only; floors 3-4 can drop T1-T2 gear; floors 5+ can
 *  drop T2-T3. One `roll` decides both whether and which: under
 *  `CRAWL_DROP_CHANCE` it drops, and the fraction picks from the tier band. */
export function crawlEquipmentDrop(level: number, roll: number): string | null {
  const floors = Math.floor(Number(level));
  if (!Number.isFinite(floors) || floors < 3) return null;
  const r = Number(roll);
  if (!Number.isFinite(r) || r < 0 || r >= CRAWL_DROP_CHANCE) return null;
  const tiers: ReadonlyArray<string> = floors >= 5 ? ["T2", "T3"] : ["T1", "T2"];
  const pool = DEFAULT_EQUIPMENT.filter((e) => tiers.includes(e.tier))
    .map((e) => e.id)
    .sort();
  if (pool.length === 0) return null;
  const idx = Math.min(pool.length - 1, Math.floor((r / CRAWL_DROP_CHANCE) * pool.length));
  return pool[idx] ?? null;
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
