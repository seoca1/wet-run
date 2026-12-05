/** The crawler's combat seams: player damage, monster retaliation, and the
 *  trap table. Each case pins a number the game balance depends on, so a
 *  mutation that changes the constant must fail here. */
import { describe, expect, it } from "vitest";
import {
  attackEntity,
  changeLevel,
  openDoor,
  pickUpItem,
  teleportPlayerRandomly,
  triggerTrap,
  updateDoors,
} from "../src/core/dungeon/dungeon_crawler_actions";
import { createRng, initializeDungeonState } from "../src/core/dungeon/dungeon_crawler_generation";
import { ProceduralDungeonGenerator } from "../src/core/dungeon/dungeon";
import {
  EntityType,
  ItemType,
  MonsterType,
  TileType,
} from "../src/core/dungeon/dungeon_crawler_types";

const watchdog = (hp = 15) => ({
  id: "watchdog",
  x: 2,
  y: 1,
  type: EntityType.MONSTER,
  subtype: MonsterType.ICE_WATCHDOG,
  hp,
  hostile: true,
});

const trap = () => ({ id: "trap", x: 1, y: 1, type: EntityType.TRAP, hp: 0 });

describe("crawler combat actions", () => {
  it("deals 5 damage on a player attack at level 0", () => {
    const state = initializeDungeonState(null);
    const target = watchdog();
    attackEntity(state, () => 0.9, target);
    expect(target.hp).toBe(10);
  });

  it("retaliates below 0.5 but not at 0.5", () => {
    const hit = initializeDungeonState(null);
    hit.playerHp = 50;
    attackEntity(hit, () => 0.4, watchdog());
    expect(hit.playerHp).toBe(47); // 3 damage from ICE_WATCHDOG at level 0

    const miss = initializeDungeonState(null);
    miss.playerHp = 50;
    attackEntity(miss, () => 0.5, watchdog());
    expect(miss.playerHp).toBe(50);
  });

  it("takes 10 HP from a damage trap at level 0", () => {
    const state = initializeDungeonState(null);
    state.playerHp = 50;
    triggerTrap(
      state,
      () => 0,
      (min) => min,
      trap(),
    );
    expect(state.playerHp).toBe(40);
  });

  it("adds 20 alarm from an alarm trap", () => {
    const state = initializeDungeonState(null);
    state.playerAlarm = 30;
    triggerTrap(
      state,
      () => 0.4,
      (min) => min,
      trap(),
    );
    expect(state.playerAlarm).toBe(50);
  });

  it("drops an item on a kill when the roll is below the drop chance", () => {
    const state = initializeDungeonState(null);
    // hp 1 dies to the 5-damage hit; 0.2 is under the 0.3 drop chance.
    attackEntity(state, () => 0.2, watchdog(1));
    expect(state.entities).toHaveLength(1);
    expect(state.entities[0]?.type).toBe(EntityType.ITEM);
  });

  it("scales player attack damage with depth", () => {
    const state = initializeDungeonState(null);
    state.level = 2; // 5 + floor(2 * 0.5) = 6 damage
    const target = watchdog(20);
    attackEntity(state, () => 0.9, target);
    expect(target.hp).toBe(14);
  });

  it("an energy cell cools alarm by 15", () => {
    const state = initializeDungeonState(null);
    state.playerAlarm = 40;
    pickUpItem(state, {
      id: "cell",
      x: 1,
      y: 1,
      type: EntityType.ITEM,
      subtype: ItemType.ENERGY_CELL,
      hp: 0,
    });
    expect(state.playerAlarm).toBe(25);
  });

  it("opens a door by flipping it to the open glyph", () => {
    const door = { id: "d", x: 1, y: 1, type: EntityType.DOOR_CLOSED, hp: 0 };
    openDoor(door);
    expect(door.type).toBe(EntityType.DOOR_OPEN);
  });

  it("closes an open door only when the close roll fires", () => {
    const door = { id: "d", x: 1, y: 1, type: EntityType.DOOR_OPEN, hp: 0 };
    const state = initializeDungeonState(null);
    state.entities.push(door);
    updateDoors(state, () => 0.5); // 0.5 is not under 0.1 — stays open
    expect(door.type).toBe(EntityType.DOOR_OPEN);
    updateDoors(state, () => 0.05); // under 0.1 — closes
    expect(door.type).toBe(EntityType.DOOR_CLOSED);
  });

  it("descending a floor eases alarm by 10", () => {
    const state = initializeDungeonState(null);
    state.playerAlarm = 40;
    changeLevel(state, new ProceduralDungeonGenerator(), createRng(123, null), (min) => min, 1);
    expect(state.level).toBe(1);
    expect(state.playerAlarm).toBe(30);
  });

  it("teleports onto a floor tile, never a wall", () => {
    const state = initializeDungeonState(null);
    state.tiles[1][1].type = TileType.FLOOR;
    state.tiles[2][2].type = TileType.FLOOR;
    state.playerX = 5;
    state.playerY = 5;
    teleportPlayerRandomly(state, (min) => min);
    expect(state.tiles[state.playerY][state.playerX].type).toBe(TileType.FLOOR);
  });

  it("never teleports onto a hostile entity's tile", () => {
    const state = initializeDungeonState(null);
    state.tiles[1][1].type = TileType.FLOOR;
    state.tiles[1][2].type = TileType.FLOOR;
    state.entities.push({ id: "m", x: 1, y: 1, type: EntityType.MONSTER, hp: 10, hostile: true });
    state.playerX = 9;
    state.playerY = 9;
    teleportPlayerRandomly(state, (min) => min);
    const onHostile = state.entities.some(
      (e) => e.x === state.playerX && e.y === state.playerY && e.hostile === true,
    );
    expect(onHostile).toBe(false);
  });

  it("routes a mid trap roll to the teleport, not the summon", () => {
    const state = initializeDungeonState(null);
    state.tiles[1][1].type = TileType.FLOOR;
    state.tiles[3][3].type = TileType.FLOOR;
    state.playerX = 5;
    state.playerY = 5;
    triggerTrap(
      state,
      () => 0.75,
      (min) => min,
      trap(),
    );
    expect([state.playerX, state.playerY]).toEqual([1, 1]);
  });
});
