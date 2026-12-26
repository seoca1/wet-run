/** Tests for Far Grid entry gate (ADR-0213 Phase 2).
 *
 * Covers:
 * - locked-by-default on fresh save
 * - unlocked-after-flag (helper write/read round-trip)
 * - persistence round-trip across reset
 * - farGridAvailable pure predicate
 * - the lock-status message constant (English, no emoji)
 *
 * Note: pure helper module under `src/core/far_grid_gate.ts`. The hook
 * wiring (`state_actions.ts:applyLootAction`, `main.ts:selectMenuOption`,
 * and the menu renderer) is covered by the existing `state_actions.test.ts`
 * + `menu.test.ts` regression tests added in this commit.
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  arcOneMissionIds,
  FAR_GRID_LOCKED_MESSAGE,
  evaluateFarGridUnlock,
  farGridAvailable,
  farGridUnlocked,
  getCompletedMissions,
  isArcOneCleared,
  isFarGridUnlocked,
  recordMissionComplete,
  resetCompletedMissions,
  resetFarGridUnlocked,
  setFarGridUnlocked,
} from "../src/core/dungeon/far_grid_gate";
import { memoryStorage, type MemoryStorage } from "./helpers/memory_storage";

const FLAG_STORAGE_KEY = "wetrun_far_grid_unlocked";
const COMPLETED_STORAGE_KEY = "wetrun_completed_missions";

// The gate reads through the core's storage port rather than naming
// `localStorage` (see `src/core/contract/storage.ts`), so each test owns a
// store. That also keeps the suite independent of the environment providing a
// DOM — and lets the test read back exactly what the gate wrote.
let store: MemoryStorage;

beforeEach(() => {
  store = memoryStorage();
});

describe("far_grid_gate: locked-by-default", () => {
  it("returns false when localStorage has no entry (fresh save)", () => {
    expect(isFarGridUnlocked(store)).toBe(false);
  });

  it("returns false when the stored value is anything other than '1'", () => {
    store.setItem(FLAG_STORAGE_KEY, "0");
    expect(isFarGridUnlocked(store)).toBe(false);
    store.setItem(FLAG_STORAGE_KEY, "true");
    expect(isFarGridUnlocked(store)).toBe(false);
    store.setItem(FLAG_STORAGE_KEY, "");
    expect(isFarGridUnlocked(store)).toBe(false);
    store.setItem(FLAG_STORAGE_KEY, "garbage");
    expect(isFarGridUnlocked(store)).toBe(false);
  });
});

describe("far_grid_gate: unlocked-after-flag", () => {
  it("setFarGridUnlocked flips the flag and isFarGridUnlocked reads true", () => {
    expect(isFarGridUnlocked(store)).toBe(false);
    setFarGridUnlocked(store);
    expect(isFarGridUnlocked(store)).toBe(true);
    expect(store.getItem(FLAG_STORAGE_KEY)).toBe("1");
  });

  it("setFarGridUnlocked is idempotent — returns false on re-call", () => {
    setFarGridUnlocked(store);
    expect(setFarGridUnlocked(store)).toBe(false);
    expect(isFarGridUnlocked(store)).toBe(true);
  });

  it("setFarGridUnlocked returns true only on the first flip", () => {
    expect(setFarGridUnlocked(store)).toBe(true);
    expect(setFarGridUnlocked(store)).toBe(false);
    expect(setFarGridUnlocked(store)).toBe(false);
  });

  it("resetFarGridUnlocked returns to the locked state", () => {
    setFarGridUnlocked(store);
    expect(isFarGridUnlocked(store)).toBe(true);
    resetFarGridUnlocked(store);
    expect(isFarGridUnlocked(store)).toBe(false);
    expect(store.getItem(FLAG_STORAGE_KEY)).toBeNull();
  });
});

describe("far_grid_gate: persistence round-trip", () => {
  it("survives a simulated reload — write, reset module, read still true", () => {
    setFarGridUnlocked(store);
    expect(store.getItem(FLAG_STORAGE_KEY)).toBe("1");
    // Simulate a fresh module import / page reload by re-reading only —
    // localStorage is the source of truth and the helper is stateless.
    expect(isFarGridUnlocked(store)).toBe(true);
    expect(isFarGridUnlocked(store)).toBe(true);
    // Cleanup
    resetFarGridUnlocked(store);
    expect(isFarGridUnlocked(store)).toBe(false);
  });

  it("survives reset+write sequence without leaking between tests", () => {
    // Pre-state: locked (from beforeEach)
    expect(isFarGridUnlocked(store)).toBe(false);
    setFarGridUnlocked(store);
    expect(isFarGridUnlocked(store)).toBe(true);
  });
});

describe("far_grid_gate: farGridAvailable pure predicate", () => {
  it("returns true when flag is true", () => {
    expect(farGridAvailable(true)).toBe(true);
  });

  it("returns false when flag is false", () => {
    expect(farGridAvailable(false)).toBe(false);
  });

  it("is referentially transparent — same input, same output", () => {
    expect(farGridAvailable(false)).toBe(farGridAvailable(false));
    expect(farGridAvailable(true)).toBe(farGridAvailable(true));
  });
});

describe("far_grid_gate: locked status message", () => {
  it("is the canonical locked-selection message (English, Gibson-detached)", () => {
    expect(FAR_GRID_LOCKED_MESSAGE).toBe(
      "Clear all Sprawl Arc 1 missions to unlock the Far Grid",
    );
  });

  it("contains no emoji (tone discipline)", () => {
    // No emoji code points allowed in status strings (per AGENTS.md §6 + ADR-0010).
    const emojiRegex =
      /[\u{1F300}-\u{1FAFF}\u{1F600}-\u{1F64F}\u{1F900}-\u{1F9FF}\u{2600}-\u{27BF}]/u;
    expect(emojiRegex.test(FAR_GRID_LOCKED_MESSAGE)).toBe(false);
  });
});

describe("far_grid_gate: dynamic Arc-1 derivation", () => {
  it("derives the required set from the mission catalog (no hardcoded ids)", () => {
    const ids = arcOneMissionIds();
    expect(ids.length).toBe(6);
    expect(ids).toContain("data_retrieval");
    expect(ids).toContain("delivery_to_finn");
    expect(ids).toContain("first_jack");
    expect(ids).toContain("ice_run");
    expect(ids).toContain("tutorial_maze");
    expect(ids).toContain("watchdog_patrol");
    // Far-Grid tagged Arc-1 missions must NOT be in the Sprawl set.
    expect(ids).not.toContain("far_grid_prelude");
    expect(ids).not.toContain("don_mac_audit");
  });

  it("returns a frozen array reference (cannot be mutated by callers)", () => {
    const ids = arcOneMissionIds();
    expect(Object.isFrozen(ids)).toBe(true);
  });

  it("excludes Arc-1 missions from non-sprawl source universes", () => {
    const ids = arcOneMissionIds();
    for (const id of ids) {
      expect(id).not.toMatch(/^(far_grid_prelude|don_mac_audit|deathspiders_news|warren_meadow|blue_silk_wall|maidens_first_run|pollack_after_dark|hetmans_meeting|maurice_princes|dodgers_office|tin_soldiers_end|moat_burned_blue|rogers_backyard|arkady_in_orange)$/);
    }
  });
});

describe("far_grid_gate: completion record", () => {
  it("starts empty on a fresh save", () => {
    expect(getCompletedMissions(store)).toEqual([]);
  });

  it("recordMissionComplete adds an id and persists", () => {
    expect(recordMissionComplete(store, "data_retrieval")).toBe(true);
    expect(getCompletedMissions(store)).toEqual(["data_retrieval"]);
    expect(
      JSON.parse(store.getItem(COMPLETED_STORAGE_KEY) as string),
    ).toEqual(["data_retrieval"]);
  });

  it("recordMissionComplete returns false on duplicate id (idempotent)", () => {
    expect(recordMissionComplete(store, "data_retrieval")).toBe(true);
    expect(recordMissionComplete(store, "data_retrieval")).toBe(false);
    expect(getCompletedMissions(store)).toEqual(["data_retrieval"]);
  });

  it("recordMissionComplete rejects empty / non-string ids", () => {
    expect(recordMissionComplete(store, "")).toBe(false);
    expect(getCompletedMissions(store)).toEqual([]);
  });

  it("getCompletedMissions is defensive against non-JSON payloads", () => {
    store.setItem(COMPLETED_STORAGE_KEY, "{not json");
    expect(getCompletedMissions(store)).toEqual([]);
  });

  it("getCompletedMissions is defensive against non-array payloads", () => {
    store.setItem(COMPLETED_STORAGE_KEY, JSON.stringify({ a: 1 }));
    expect(getCompletedMissions(store)).toEqual([]);
  });

  it("getCompletedMissions drops non-string entries", () => {
    store.setItem(
      COMPLETED_STORAGE_KEY,
      JSON.stringify(["data_retrieval", 42, null, "", "delivery_to_finn"]),
    );
    expect(getCompletedMissions(store)).toEqual([
      "data_retrieval",
      "delivery_to_finn",
    ]);
  });

  it("resetCompletedMissions clears the record but leaves the flag intact", () => {
    setFarGridUnlocked(store);
    recordMissionComplete(store, "data_retrieval");
    resetCompletedMissions(store);
    expect(getCompletedMissions(store)).toEqual([]);
    // Legacy flag survives — already-unlocked saves stay unlocked.
    expect(isFarGridUnlocked(store)).toBe(true);
  });
});

describe("far_grid_gate: full-clear predicate (isArcOneCleared)", () => {
  it("returns false on a fresh save (no completions recorded)", () => {
    expect(isArcOneCleared(store)).toBe(false);
  });

  it("returns false when 5 of 6 required ids are recorded", () => {
    const ids = arcOneMissionIds();
    expect(ids.length).toBe(6);
    for (let i = 0; i < 5; i++) {
      expect(recordMissionComplete(store, ids[i] as string)).toBe(true);
    }
    expect(isArcOneCleared(store)).toBe(false);
  });

  it("returns true when all 6 required ids are recorded", () => {
    for (const id of arcOneMissionIds()) {
      recordMissionComplete(store, id);
    }
    expect(isArcOneCleared(store)).toBe(true);
  });

  it("returns true vacuously when the required set is empty", () => {
    expect(isArcOneCleared(store, [])).toBe(true);
  });

  it("accepts an explicit required set (test isolation from catalog)", () => {
    expect(isArcOneCleared(store, ["a", "b", "c"])).toBe(false);
    recordMissionComplete(store, "a");
    recordMissionComplete(store, "b");
    expect(isArcOneCleared(store, ["a", "b", "c"])).toBe(false);
    recordMissionComplete(store, "c");
    expect(isArcOneCleared(store, ["a", "b", "c"])).toBe(true);
  });

  it("ignores completion of non-required ids (far-grid Arc-1 stays irrelevant)", () => {
    recordMissionComplete(store, "far_grid_prelude");
    recordMissionComplete(store, "don_mac_audit");
    expect(isArcOneCleared(store)).toBe(false);
  });

  it("is referentially transparent for a fixed completed set", () => {
    recordMissionComplete(store, "data_retrieval");
    recordMissionComplete(store, "delivery_to_finn");
    expect(isArcOneCleared(store)).toBe(isArcOneCleared(store));
  });
});

describe("far_grid_gate: evaluateFarGridUnlock auto-path", () => {
  it("returns false when no Arc-1 clear has happened yet", () => {
    expect(evaluateFarGridUnlock(store)).toBe(false);
    expect(isFarGridUnlocked(store)).toBe(false);
  });

  it("returns false with 5 of 6 completions (gate stays locked)", () => {
    const ids = arcOneMissionIds();
    for (let i = 0; i < 5; i++) {
      recordMissionComplete(store, ids[i] as string);
    }
    expect(evaluateFarGridUnlock(store)).toBe(false);
    expect(isFarGridUnlocked(store)).toBe(false);
  });

  it("returns true and flips the flag exactly when all 6 ids are recorded", () => {
    const ids = arcOneMissionIds();
    for (let i = 0; i < ids.length - 1; i++) {
      recordMissionComplete(store, ids[i] as string);
      expect(evaluateFarGridUnlock(store)).toBe(false);
    }
    recordMissionComplete(store, ids[ids.length - 1] as string);
    expect(evaluateFarGridUnlock(store)).toBe(true);
    expect(isFarGridUnlocked(store)).toBe(true);
  });

  it("is idempotent — re-evaluating an already-unlocked save is a no-op", () => {
    for (const id of arcOneMissionIds()) recordMissionComplete(store, id);
    expect(evaluateFarGridUnlock(store)).toBe(true);
    expect(evaluateFarGridUnlock(store)).toBe(false);
    expect(isFarGridUnlocked(store)).toBe(true);
  });

  it("does NOT re-lock a save that was unlocked under the legacy rule", () => {
    // Phase 2 rule: any Arc 1 clear flipped the flag.
    setFarGridUnlocked(store);
    // Phase 2 tightening: completed-mission record is empty (legacy save),
    // full-clear predicate is false — but the flag must stay "1".
    expect(isArcOneCleared(store)).toBe(false);
    expect(evaluateFarGridUnlock(store)).toBe(false);
    expect(isFarGridUnlocked(store)).toBe(true);
  });

  it("farGridUnlocked ORs the legacy flag and the full-clear predicate", () => {
    // Legacy-only branch
    setFarGridUnlocked(store);
    expect(farGridUnlocked(store)).toBe(true);
    resetFarGridUnlocked(store);
    expect(farGridUnlocked(store)).toBe(false);
    // Full-clear-only branch
    for (const id of arcOneMissionIds()) recordMissionComplete(store, id);
    expect(isFarGridUnlocked(store)).toBe(false);
    expect(isArcOneCleared(store)).toBe(true);
    expect(farGridUnlocked(store)).toBe(true);
  });
});