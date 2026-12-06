/** ADR-0364 step 5 — the between-contract screen. */
import { describe, it, expect } from "vitest";
import { renderBetweenContract } from "../src/renderer/between_contract";
import { gridText } from "./view_fixtures";

describe("between-contract screen", () => {
  it("says what carries and what resets, with the gear and standing", () => {
    const text = gridText(
      renderBetweenContract(
        {
          gear: ["Zion Direct-Neural Link"],
          factions: [{ label: "MAAS", score: 20 }],
          contractsCompleted: 4,
        },
        80,
        50,
        "en",
      ),
    );
    expect(text).toContain("CONTRACT COMPLETE");
    expect(text).toContain("KEPT");
    expect(text).toContain("Zion Direct-Neural Link");
    expect(text).toContain("MAAS +20");
    expect(text).toContain("RESET");
    expect(text).toContain("contracts finished: 4");
    expect(text).toContain("[ENTER] next contract");
  });

  it("handles a bare profile (no gear)", () => {
    const text = gridText(
      renderBetweenContract({ gear: [], factions: [], contractsCompleted: 0 }, 80, 50, "en"),
    );
    expect(text).toContain("no gear equipped");
  });

  it("resolves the Korean copy", () => {
    const text = gridText(
      renderBetweenContract({ gear: [], factions: [], contractsCompleted: 0 }, 80, 50, "ko"),
    );
    expect(text).toContain("계약 완료");
  });
});
