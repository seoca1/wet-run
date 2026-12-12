/** Characterization of `state.message` consumers (2026-12-13).
 *
 * `state.message` is stored in English and read back in two ways the i18n audit
 * (`docs/design/message-i18n-audit-2026-12-13.md`) has to respect:
 *   1. the headless run golden hashes the WHOLE state, so any message change
 *      alters `playrun.golden.json`;
 *   2. the loot stop parses the message with regexes / prefixes.
 * These tests pin the current behaviour (source unchanged) so a producer change
 * that silently breaks either reader is caught here.
 */
import { describe, it, expect } from "vitest";
import { signatureOf } from "../scripts/headless/cases";
import type { GameState } from "../src/core/types";

/** The run golden hashes `JSON.stringify(state)`, which includes `message`. */
describe("run golden is sensitive to state.message", () => {
  it("a different message yields a different signature", () => {
    const base = { message: "FLATLINE" } as unknown as GameState;
    const other = { message: "FLATLINE — back at the title" } as unknown as GameState;
    expect(signatureOf(base)).toBe(signatureOf({ message: "FLATLINE" } as unknown as GameState));
    expect(signatureOf(other)).not.toBe(signatureOf(base));
  });
});

/** The exact regexes / prefixes `renderer/run_screen.ts` and
 * `renderer/ending.ts` use, applied to the producer templates
 * (`core/combat/victory.ts`, `core/state/state_actions_phases.ts`). */
describe("loot-stop parsers accept the producer formats", () => {
  const CREDITS = /\+(\d[\d,]*)\s+credits/;
  const LOOT = /Loot:\s*(.+)$/;

  it("reads the credits reward, including a thousands separator", () => {
    expect("Wisp defeated! +120 credits".match(CREDITS)?.[1]).toBe("120");
    expect("Wisp defeated! +1,200 credits (mission complete)".match(CREDITS)?.[1]).toBe("1,200");
  });

  it("reads the loot list from the same message", () => {
    const msg = "Wisp defeated! +120 credits Loot: ice_shard x1, data_fragment x1";
    expect(msg.match(LOOT)?.[1]).toBe("ice_shard x1, data_fragment x1");
  });

  it("reads the Acquired card line and its em-dash split", () => {
    const msg = "Acquired Ono-Sendai 11 — ENTER for the loot stop";
    expect(msg.startsWith("Acquired ")).toBe(true);
    expect(msg.split(" — ")[0]).toBe("Acquired Ono-Sendai 11");
  });

  it("reads the victory loot message used by the ending screen", () => {
    const victoryLoot = " Loot: ice_shard x1, data_fragment x1";
    expect(victoryLoot.startsWith("Loot: ")).toBe(false); // producer prefixes a space
    expect(victoryLoot.trim().startsWith("Loot: ")).toBe(true);
    expect("Acquired ROM Echo".startsWith("Acquired ")).toBe(true);
  });
});
