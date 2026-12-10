/** P3.2 disagreement decomposition probe (2026-12-10). */
import { describe, it, expect } from "vitest";
import { measureDisagreement } from "../scripts/headless/disagreement_probe";

describe("P3.2 disagreement probe", () => {
  const run = measureDisagreement({ seeds: 20, seedBase: 20_261_206, grades: [1, 3, 4] });

  it("the board disagreement is same-target (movement only, not target choice)", () => {
    expect(run.boardDisagree).toBeGreaterThan(0);
    expect(run.boardSameTarget + run.boardDiffTarget).toBe(run.boardDisagree);
    expect(run.boardDiffTarget).toBe(0);
  });

  it("the gamer's loot slot press changes state (not a no-op), even at terminal nodes", () => {
    expect(run.lootGamerSlots).toBeGreaterThan(0);
    expect(run.lootTerminal.total).toBeGreaterThan(0);
    expect(run.lootTerminal.changed).toBe(run.lootTerminal.total);
    expect(run.lootNonTerminal.changed).toBe(run.lootNonTerminal.total);
  });

  it("is deterministic", () => {
    const a = measureDisagreement({ seeds: 3, seedBase: 20_261_206, grades: [1] });
    const b = measureDisagreement({ seeds: 3, seedBase: 20_261_206, grades: [1] });
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
