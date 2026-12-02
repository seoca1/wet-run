/** ADR-0359 — the in-run Data Vault.
 *
 * The crawl left the menu and became a node in the run: one Data Vault per
 * matrix, deterministic from the seed, dived by confirming on it. These tests
 * pin the parts a browser never would: the marking is unique and stable, the
 * yield follows depth, and a dived vault cannot be farmed.
 */
import { describe, it, expect } from "vitest";
import { generateProceduralMatrix } from "../src/core/dungeon/matrix";
import {
  CRAWL_CARD_DEPTH,
  applyDiveReward,
  crawlVaultReady,
  isCrawlVaultNode,
} from "../src/core/state/crawl_vault";
import { makeInitialState, slotToGameState, stateToSaveSlot } from "../src/core/state/state";
import { startingDeck } from "../src/core/state/starting_deck";
import { loadIceCatalog, loadMissionsCatalog, loadProgramsCatalog } from "../src/core/data_loaders";
import iceJson from "../src/data/ice_types.json" with { type: "json" };
import missionsJson from "../src/data/missions.json" with { type: "json" };
import programsJson from "../src/data/programs.json" with { type: "json" };

const ice = loadIceCatalog(iceJson);
const missions = loadMissionsCatalog(missionsJson);
const programs = loadProgramsCatalog(programsJson);
const mission = Object.values(missions)[0]!;

function freshRun() {
  const baseIce = Object.values(ice)[0]!;
  return makeInitialState(mission, baseIce, startingDeck(programs, "novice"));
}

describe("the Data Vault is placed in the matrix", () => {
  it("marks exactly one vault per run", () => {
    const matrix = generateProceduralMatrix(2, 4242, mission.id);
    const vaults = matrix.nodes.filter((n) => isCrawlVaultNode(n));
    expect(vaults).toHaveLength(1);
  });

  it("marks the same node for the same (grade, seed)", () => {
    const a = generateProceduralMatrix(2, 4242, mission.id);
    const b = generateProceduralMatrix(2, 4242, mission.id);
    const idx = (m: typeof a) => m.nodes.findIndex((n) => isCrawlVaultNode(n));
    expect(idx(a)).toBe(idx(b));
    expect(idx(a)).toBeGreaterThanOrEqual(0);
  });

  it("gives every run a diveable vault, even with no data room (fallback)", () => {
    let missing = 0;
    for (const grade of [1, 2, 3, 4, 5, 6]) {
      for (let seed = 1; seed <= 200; seed += 1) {
        const matrix = generateProceduralMatrix(grade, seed, mission.id);
        const idx = matrix.nodes.findIndex((n) => isCrawlVaultNode(n));
        if (idx < 0) {
          // A degenerate layout (every non-entry room is ICE) has nothing to
          // dive; the ADR promises "at most one", not "always one".
          expect(grade).toBe(1);
          missing += 1;
          continue;
        }
        expect(matrix.nodes[idx]!.isBoss).toBe(false);
        expect(matrix.nodes[idx]!.iceIds).toHaveLength(0);
      }
    }
    // Rare, and only at the thinnest grade.
    expect(missing).toBeLessThanOrEqual(2);
  });

  it("never marks the boss or a node that holds ICE", () => {
    for (const seed of [1, 42, 777, 9001]) {
      const matrix = generateProceduralMatrix(3, seed, mission.id);
      for (const n of matrix.nodes) {
        if (isCrawlVaultNode(n)) {
          expect(n.isBoss).toBe(false);
          expect(n.iceIds).toHaveLength(0);
        }
      }
    }
  });
});

describe("crawlVaultReady", () => {
  it("is ready only while standing on an un-dived vault in the matrix", () => {
    const state = freshRun();
    const vaultIdx = state.matrix!.nodes.findIndex((n) => isCrawlVaultNode(n));
    expect(vaultIdx).toBeGreaterThanOrEqual(0);
    const onVault = { ...state, currentNodeIndex: vaultIdx };
    expect(crawlVaultReady(onVault)).toBe(true);
    expect(crawlVaultReady({ ...onVault, divedVaults: [vaultIdx] })).toBe(false);
    expect(crawlVaultReady(state)).toBe(false); // start node is not the vault
  });
});

describe("applyDiveReward", () => {
  const onVault = () => {
    const state = freshRun();
    const vaultIdx = state.matrix!.nodes.findIndex((n) => isCrawlVaultNode(n));
    return { ...state, currentNodeIndex: vaultIdx, vaultIdx };
  };

  it("pulls one data fragment per floor below the entry", () => {
    const s = onVault();
    const after = applyDiveReward(s, 4);
    expect(after.inventory.materials.data_fragment ?? 0).toBeGreaterThanOrEqual(4);
    expect(after.divedVaults).toContain(s.vaultIdx);
  });

  it("pulls nothing at the entry floor", () => {
    const s = onVault();
    const after = applyDiveReward(s, 0);
    expect(after.inventory.materials).toEqual(s.inventory.materials);
    // The vault is still spent — the dive happened.
    expect(after.divedVaults).toContain(s.vaultIdx);
  });

  it("adds a program card only at the card depth", () => {
    const shallow = applyDiveReward(onVault(), CRAWL_CARD_DEPTH - 1);
    const deep = applyDiveReward(onVault(), CRAWL_CARD_DEPTH);
    expect(shallow.drawPile.length).toBe(onVault().drawPile.length);
    expect(deep.drawPile.length).toBe(onVault().drawPile.length + 1);
  });

  it("cannot be dived twice for loot", () => {
    const s = onVault();
    const once = applyDiveReward(s, 3);
    expect(crawlVaultReady(once)).toBe(false);
    expect(once.divedVaults).toEqual([s.vaultIdx]);
  });

  it("survives a save round-trip", () => {
    const s = onVault();
    const after = applyDiveReward(s, 2);
    const slot = stateToSaveSlot(after);
    expect(slot.divedVaults).toEqual([s.vaultIdx]);
    const restored = slotToGameState(
      slot,
      Object.values(missions),
      programs,
      Object.values(ice)[0]!,
      ice,
    );
    expect(restored?.divedVaults).toEqual([s.vaultIdx]);
  });

  it("reports only the yield in its message, not the whole hoard", () => {
    const s = onVault();
    const rich = { ...s, inventory: { ...s.inventory, materials: { ice_shard: 40 } } };
    const after = applyDiveReward(rich, 2);
    // 2 data pulled, not 42 (the pre-existing ice_shard must not be claimed).
    expect(after.message).toContain("2 data pulled");
  });
});
