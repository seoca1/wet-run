/** The reducer persists through the port it is given, not one it names.
 *
 * Most core rules take the store as an argument. Two rules are *reached from*
 * a reducer instead — the loot stop records a finished mission, and a victory
 * banks the prep stockpile — and they used to name `localStorage` themselves.
 *
 * Now the port rides on the state, under a symbol, and the reducer asks for
 * it. This test pins that wiring:
 *
 *  - `applyAction` hands the reducer the port it was given, and the port
 *    rides out on the next state;
 *  - a state with no port writes nowhere (a fresh profile, never an error);
 *  - the port is invisible to `JSON.stringify`, so the run golden is
 *    unaffected.
 *
 * The end-to-end wiring — the loot stop's mission record actually landing in
 * the store — is pinned by `far_grid_gate_signal.test.ts`.
 */
import { describe, expect, it } from "vitest";
import { applyAction } from "../src/core/state/state";
import { storageOf, withStorage } from "../src/core/contract/storage";
import { memoryStorage } from "./helpers/memory_storage";

/** A minimal state the reducer can act on. */
function bareState(): Record<string, unknown> {
  return { phase: "menu", runPhase: "matrix", message: "" };
}

describe("storage contract · the reducer writes through the port", () => {
  it("a state without a port reports 'no storage'", () => {
    // The default: a state built by a test or the headless runner carries no
    // port, and every rule treats that as a fresh profile.
    expect(storageOf(bareState())).toBeNull();
  });

  it("the port rides into the next state through the reducer", () => {
    const store = memoryStorage();
    // No port handed in, so none rides out.
    const next = applyAction(bareState() as never, { type: "idle_tick" } as never);
    expect(storageOf(next)).toBeNull();

    // A port handed in rides out on the next state.
    const withPort = applyAction(
      withStorage(bareState() as never, store) as never,
      { type: "idle_tick" } as never,
      store,
    );
    expect(storageOf(withPort)).toBe(store);
  });

  it("the port is invisible to JSON, so the golden cannot see it", () => {
    const store = memoryStorage();
    const state = withStorage(bareState() as never, store);
    expect(JSON.stringify(state)).toBe('{"phase":"menu","runPhase":"matrix","message":""}');
  });
});
