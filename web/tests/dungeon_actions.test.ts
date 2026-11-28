/** The crawler's combat seams: player damage, monster retaliation, and the
 *  trap table. Each case pins a number the game balance depends on, so a
 *  mutation that changes the constant must fail here. */
import { describe, expect, it } from "vitest";
import { attackEntity, triggerTrap } from "../src/core/dungeon/dungeon_crawler_actions";
import { initializeDungeonState } from "../src/core/dungeon/dungeon_crawler_generation";
import { EntityType, MonsterType } from "../src/core/dungeon/dungeon_crawler_types";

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
});
