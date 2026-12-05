/** Crawl yield probe (ADR-0359) — how much does one dive pull?
 *
 * The Data Vault pays `data_fragment` × depth (one per floor descended) plus a
 * program card at depth >= 3. The balance harness never dives, so this is the
 * only measurement of the reward. It answers the Jev hesitation ("is the yield
 * tuned?") against the cheapest recipe's cost.
 *
 * Policy: a "descend" player — BFS toward the down-stairs each turn, letting
 * `tryMovePlayer` fight whatever blocks the path. Bounded per floor so a stuck
 * dungeon cannot hang the probe. Deterministic per seed.
 *
 *   npx tsx scripts/crawl_yield_probe.ts [--seeds N]
 *
 * Read-only: touches no source.
 */
import missionsData from "../src/data/missions.json";
import { createDungeonCrawlerFromMission } from "../src/core/dungeon/dungeon_crawler";
import type { DungeonCrawler } from "../src/core/dungeon/dungeon_crawler";
import { TileType, type DungeonState } from "../src/core/dungeon/dungeon_crawler_types";
import { crawlYield } from "../src/core/dungeon/crawl_yield";
import type { Mission } from "../src/core/types";

const seedsArg = process.argv.indexOf("--seeds");
const SEEDS = seedsArg >= 0 ? Number(process.argv[seedsArg + 1]) : 300;
const MAX_TURNS_PER_FLOOR = 400;
const CARD_DEPTH = 3; // CRAWL_CARD_DEPTH
const MIN_RECIPE_DATA = 3; // cheapest recipe's data_fragment requirement

const missions = Object.values(missionsData as unknown as Record<string, Mission>);
const mission = missions[0]!;

/** First step (dx,dy) of a BFS path from `from` to `to` over non-wall tiles. */
function firstStep(
  state: DungeonState,
  from: { x: number; y: number },
  to: { x: number; y: number },
): { dx: number; dy: number } | null {
  const key = (x: number, y: number): number => y * state.width + x;
  const prev = new Map<number, number>();
  const seen = new Set<number>([key(from.x, from.y)]);
  const queue: Array<{ x: number; y: number }> = [from];
  const target = { x: to.x, y: to.y };
  while (queue.length > 0) {
    const at = queue.shift()!;
    if (at.x === target.x && at.y === target.y) {
      let step = at;
      let back = prev.get(key(step.x, step.y));
      while (back !== undefined && back !== key(from.x, from.y)) {
        const sx = back % state.width;
        const sy = Math.floor(back / state.width);
        step = { x: sx, y: sy };
        back = prev.get(back);
      }
      return { dx: step.x - from.x, dy: step.y - from.y };
    }
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const nx = at.x + dx;
      const ny = at.y + dy;
      if (nx < 0 || nx >= state.width || ny < 0 || ny >= state.height) continue;
      if (state.tiles[ny][nx].type === TileType.WALL) continue;
      const k = key(nx, ny);
      if (seen.has(k)) continue;
      seen.add(k);
      prev.set(k, key(at.x, at.y));
      queue.push({ x: nx, y: ny });
    }
  }
  return null;
}

/** One dive: descend until death or no stairs, return the deepest level reached. */
function dive(seed: number): { depth: number; died: boolean } {
  const crawler: DungeonCrawler = createDungeonCrawlerFromMission(mission, seed);
  let deepest = 0;
  let turnsOnFloor = 0;
  while (turnsOnFloor < MAX_TURNS_PER_FLOOR * 40) {
    if (crawler.isGameOver()) return { depth: deepest, died: true };
    const level = crawler.getPlayerStats().level;
    deepest = Math.max(deepest, level);
    const down = crawler.getStairsDown();
    if (down.x === null || down.y === null) break;
    const here = crawler.getPlayerPosition();
    const before = { x: here.x, y: here.y };
    const step = firstStep(crawler.state, before, { x: down.x, y: down.y });
    if (step === null) break;
    if (step.dx === 0 && step.dy === 0) {
      // Already on the stairs; one more move triggers the descent.
      crawler.tryMovePlayer(0, 1);
    } else {
      crawler.tryMovePlayer(step.dx, step.dy);
    }
    crawler.processTurn();
    const now = crawler.getPlayerPosition();
    if (now.x === before.x && now.y === before.y) turnsOnFloor += 1;
    else turnsOnFloor = 0;
  }
  return { depth: deepest, died: crawler.isGameOver() };
}

const depths: number[] = [];
const deaths: number[] = [];
for (let seed = 0; seed < SEEDS; seed += 1) {
  const { depth, died } = dive(seed);
  depths.push(depth);
  deaths.push(died ? 1 : 0);
}
depths.sort((a, b) => a - b);
const n = depths.length;
const avg = depths.reduce((s, d) => s + d, 0) / n;
const pct = (p: number): number => depths[Math.min(n - 1, Math.floor(p * n))] ?? 0;
// The real yield: whatever `crawlYield` grants for the deepest level reached.
const yieldOf = (d: number): number => Object.values(crawlYield(d)).reduce((s, x) => s + x, 0);
const avgYield = depths.reduce((s, d) => s + yieldOf(d), 0) / n;
const withCard = depths.filter((d) => d >= CARD_DEPTH).length / n;
const deathRate = deaths.reduce((s, d) => s + d, 0) / n;

console.log(`crawl yield probe — mission=${mission.id} seeds=${n}`);
console.log(
  `  depth  avg=${avg.toFixed(2)}  p50=${pct(0.5)}  p90=${pct(0.9)}  p99=${pct(0.99)}  max=${depths[n - 1]}`,
);
console.log(`  died   ${(deathRate * 100).toFixed(1)}%`);
console.log(
  `  yield  data_fragment/crawl ≈ ${avgYield.toFixed(2)}  (min recipe needs ${MIN_RECIPE_DATA})`,
);
console.log(`  card   depth>=${CARD_DEPTH}: ${(withCard * 100).toFixed(1)}% of crawls`);
console.log(
  `  funds a min recipe: ${avgYield >= MIN_RECIPE_DATA ? "YES" : "NO"}  ` +
    `(avg/needed = ${(avgYield / MIN_RECIPE_DATA).toFixed(2)})`,
);
