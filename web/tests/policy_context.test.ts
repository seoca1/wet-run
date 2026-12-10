/** P3.1 — the shared policy context module (behaviour-unchanged extraction). */
import { describe, it, expect } from "vitest";
import {
  actionContext,
  DEFAULT_POLICY_OPTIONS,
  type PolicyOptions,
} from "../scripts/policy_context";
import { obsWith, preRun } from "./gamer_fixtures";

describe("policy_context (P3.1)", () => {
  it("is the shared home of actionContext", () => {
    expect(actionContext(preRun("graphic_novel"))).toBe("graphic_novel");
    expect(actionContext(obsWith({ runPhase: "loot", phase: "victory" }))).toBe("loot");
    expect(actionContext(obsWith({ runPhase: "matrix", phase: "approach" }))).toBe("board");
  });

  it("exports the shared PolicyOptions type and defaults", () => {
    const opts: PolicyOptions = { lootPolicy: "value", touch: false, noDive: true };
    expect(opts.lootPolicy).toBe("value");
    expect(DEFAULT_POLICY_OPTIONS.lootPolicy).toBe("value");
    expect(DEFAULT_POLICY_OPTIONS.touch).toBe(false);
    expect(DEFAULT_POLICY_OPTIONS.noDive).toBe(false);
  });
});
