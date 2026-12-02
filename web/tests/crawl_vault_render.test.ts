/** ADR-0359 — the vault's on-screen affordance.
 *
 * The dive prompt is the discoverability mechanism the ADR relies on, so it
 * must actually render: standing on a fresh vault tells the player ENTER dives,
 * and the prompt is gone once the vault is spent.
 */
import { describe, it, expect } from "vitest";
import { renderMatrix } from "../src/renderer/matrix";
import { generateProceduralMatrix } from "../src/core/dungeon/matrix";
import { isCrawlVaultNode } from "../src/core/state/crawl_vault";
import { gridText } from "./view_fixtures";

const matrix = generateProceduralMatrix(3, 42, "aleph_fragment");
const vaultIdx = matrix.nodes.findIndex((n) => isCrawlVaultNode(n));

function board(divedVaults: number[]): string {
  return gridText(
    renderMatrix(matrix, vaultIdx, [], 80, 50, null, null, [], false, null, [], [], divedVaults),
  );
}

describe("the vault dive prompt", () => {
  it("names the vault node on the card", () => {
    expect(vaultIdx).toBeGreaterThanOrEqual(0);
  });

  it("prompts the dive while the vault is fresh", () => {
    expect(board([])).toContain("DIVE THE VAULT");
  });

  it("drops the prompt once the vault is spent", () => {
    expect(board([vaultIdx])).not.toContain("DIVE THE VAULT");
  });
});
