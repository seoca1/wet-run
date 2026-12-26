/** The storage port — the seam between a rule and the place it persists.
 *
 * Three properties are pinned here, and each one has bitten before:
 *
 *  1. **Storage is a convenience, never a requirement.** A blocked or
 *     quota-exceeded store must not break a boot. Every read degrades to a
 *     default and every write is allowed to fail silently.
 *  2. **`null` means "no storage at all".** A headless caller says so
 *     explicitly, and every rule treats it as a fresh profile.
 *  3. **The port rides on the state under a symbol.** Reducers compose, so
 *     the port has to survive a spread; and the state's JSON *is* the game's
 *     identity, so the port has to stay invisible to `JSON.stringify` (the
 *     run golden) and to the save slot's allowlist.
 */
import { describe, expect, it } from "vitest";
import {
  safeGet,
  safeGetJson,
  safeRemove,
  safeSet,
  safeSetJson,
  storageOf,
  withStorage,
  type CoreStorage,
} from "../src/core/contract/storage";
import { failingStorage, memoryStorage } from "./helpers/memory_storage";

describe("storage contract · the safe helpers", () => {
  it("reads and writes through the port", () => {
    const store = memoryStorage();
    safeSet(store, "k", "v");
    expect(safeGet(store, "k")).toBe("v");
    expect(safeGet(store, "absent")).toBeNull();
  });

  it("treats a null store as an empty one, not an error", () => {
    expect(safeGet(null, "k")).toBeNull();
    expect(() => safeSet(null, "k", "v")).not.toThrow();
    expect(() => safeRemove(null, "k")).not.toThrow();
  });

  it("survives a store that throws on every access", () => {
    // A blocked or quota-exceeded store must never break the boot.
    const broken = failingStorage();
    expect(safeGet(broken, "k")).toBeNull();
    expect(() => safeSet(broken, "k", "v")).not.toThrow();
    expect(() => safeRemove(broken, "k")).not.toThrow();
  });

  it("parses JSON defensively", () => {
    const store = memoryStorage();
    expect(safeGetJson(store, "k")).toBeUndefined();
    store.setItem("k", "{not json");
    expect(safeGetJson(store, "k")).toBeUndefined();
    store.setItem("k", '{"a":1}');
    expect(safeGetJson(store, "k")).toEqual({ a: 1 });
  });

  it("writes JSON and ignores a store that cannot take it", () => {
    const store = memoryStorage();
    safeSetJson(store, "k", { a: 1 });
    expect(store.getItem("k")).toBe('{"a":1}');
    expect(() => safeSetJson(failingStorage(), "k", { a: 1 })).not.toThrow();
  });

  it("removes a key, and tolerates a store with no remove", () => {
    const store = memoryStorage({ k: "v" });
    safeRemove(store, "k");
    expect(store.getItem("k")).toBeNull();
    // A read-only store is still a legitimate store.
    const readOnly: CoreStorage = {
      getItem: () => null,
      setItem: () => undefined,
    };
    expect(() => safeRemove(readOnly, "k")).not.toThrow();
  });
});

describe("storage contract · the port rides on the state", () => {
  it("a state carries the port, and `storageOf` reads it back", () => {
    const store = memoryStorage();
    const state = withStorage({ runPhase: "matrix" }, store);
    expect(storageOf(state)).toBe(store);
  });

  it("a state without a port reads as 'no storage'", () => {
    expect(storageOf({ runPhase: "matrix" })).toBeNull();
    expect(storageOf(null)).toBeNull();
    expect(storageOf(undefined)).toBeNull();
  });

  it("the port survives a reducer's spread", () => {
    // Reducers compose: the output is usually `{ ...input, ...changes }`.
    // A port dropped here would turn every later write into a silent no-op.
    const store = memoryStorage();
    const input = withStorage({ runPhase: "matrix" }, store);
    const output = { ...input, runPhase: "loot" as const };
    expect(storageOf(output)).toBe(store);
  });

  it("the port is invisible to JSON, so the run golden cannot see it", () => {
    // `scripts/headless/cases.ts` hashes `JSON.stringify(state)` into the
    // golden. A named field would rewrite every recorded signature.
    const store = memoryStorage();
    const state = withStorage({ runPhase: "matrix", turnCount: 3 }, store);
    expect(JSON.stringify(state)).toBe('{"runPhase":"matrix","turnCount":3}');
  });

  it("the port is invisible to the save slot's allowlist", () => {
    // `save/slot_schema.ts` lists the named fields a slot may hold. A symbol
    // key is not one of them, so the port never reaches a save.
    const store = memoryStorage();
    const state = withStorage({ missionId: "m1" }, store);
    expect(Object.keys(state)).toEqual(["missionId"]);
    expect(Object.getOwnPropertySymbols(state)).toHaveLength(1);
  });
});
