/** Policy-expression agreement (P3 spike, 2026-12-10). */
import { describe, it, expect } from "vitest";
import {
  gamerActionFor,
  measureAgreement,
  normalizeAction,
} from "../scripts/headless/agreement";
import { observeHeadless } from "../scripts/headless/observe";
import { ICE, MISSIONS, PROGRAMS } from "../scripts/headless/cases";
import { initialRunState } from "../scripts/play_policy";
import type { GameState } from "../src/core/types";

describe("policy-expression agreement (P3)", () => {
  it("normalizes use_program and select_program to the same slot token", () => {
    const state = { deck: [{ id: "a" }, { id: "b" }] } as unknown as GameState;
    expect(normalizeAction(state, { type: "select_program", handIndex: 2 })).toBe("program:2");
    expect(normalizeAction(state, { type: "use_program", programId: "b" })).toBe("program:2");
    expect(normalizeAction(state, { type: "confirm" })).toBe("confirm");
    expect(normalizeAction(state, { type: "move_south" })).toBe("move_south");
  });

  it("agrees highly on a small sweep, deterministically", () => {
    const cfg = {
      seeds: 3,
      seedBase: 20_261_206,
      grades: [1, 3],
      policies: { card: "first" as const, route: "long" as const, loot: "value" as const },
    };
    const a = measureAgreement(cfg);
    const b = measureAgreement(cfg);
    expect(a.steps).toBeGreaterThan(0);
    expect(a.rate).toBeGreaterThan(0.5);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("maps a gamer key to an action through the game's own key map", () => {
    const mission = MISSIONS[Object.keys(MISSIONS)[0]!]!;
    const state = initialRunState(mission, ICE, PROGRAMS, "novice", "opening") as GameState;
    const action = gamerActionFor(observeHeadless(state));
    // On the starting board the heuristic moves toward its target or confirms.
    expect(action === null || action.type === "confirm" || action.type.startsWith("move")).toBe(
      true,
    );
  });
});
