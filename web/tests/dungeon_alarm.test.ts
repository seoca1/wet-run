/** Alarm is the crawler's pressure clock: it rises per accepted step and feeds
 *  the ICE encounter roll, so a mutation that stops it rising must fail here.
 *  These cases pin the movement contract that `dungeon_crawler_actions.ts`
 *  documents: a rejected move costs nothing, an accepted move costs 1 alarm,
 *  and the clock clamps at 100. */
import { describe, expect, it } from "vitest";
import { createDungeonCrawlerFromMission } from "../src/core/dungeon/dungeon_crawler";
import { TileType } from "../src/core/dungeon/dungeon_crawler_types";

const SEED = 42;
const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
];

describe("crawler alarm clock", () => {
  it("rises by one on an accepted move", () => {
    const crawler = createDungeonCrawlerFromMission(null, SEED);
    (crawler.state as { playerAlarm: number }).playerAlarm = 0;
    const moved = DIRECTIONS.some(([dx, dy]) => crawler.tryMovePlayer(dx, dy));
    expect(moved, "start tile must have at least one passable neighbour").toBe(true);
    expect(crawler.getPlayerStats().alarm).toBe(1);
  });

  it("clamps at 100 instead of overflowing", () => {
    const crawler = createDungeonCrawlerFromMission(null, SEED);
    (crawler.state as { playerAlarm: number }).playerAlarm = 100;
    const moved = DIRECTIONS.some(([dx, dy]) => crawler.tryMovePlayer(dx, dy));
    expect(moved).toBe(true);
    expect(crawler.getPlayerStats().alarm).toBe(100);
  });

  it("does not rise when the move is rejected by a wall", () => {
    const crawler = createDungeonCrawlerFromMission(null, SEED);
    const { x, y } = crawler.getPlayerPosition();
    const intoWall = DIRECTIONS.find(
      ([dx, dy]) => crawler.getTileType(x + dx, y + dy) === TileType.WALL,
    );
    expect(intoWall, "start tile must be walled in at least one direction").toBeDefined();
    const before = crawler.getPlayerStats().alarm;
    expect(crawler.tryMovePlayer(intoWall![0], intoWall![1])).toBe(false);
    expect(crawler.getPlayerStats().alarm).toBe(before);
  });
});
