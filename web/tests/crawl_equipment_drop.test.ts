/** ADR-0366 — a deep enough dive can drop gear. */
import { describe, it, expect } from "vitest";
import { CRAWL_DROP_CHANCE, crawlEquipmentDrop } from "../src/core/dungeon/crawl_yield";
import { DEFAULT_EQUIPMENT } from "../src/core/state/equipment_catalog";

const tierOf = (id: string): string | undefined => DEFAULT_EQUIPMENT.find((e) => e.id === id)?.tier;

describe("crawlEquipmentDrop", () => {
  it("pays no gear below floor 3", () => {
    expect(crawlEquipmentDrop(0, 0)).toBeNull();
    expect(crawlEquipmentDrop(2, 0)).toBeNull();
  });

  it("drops only strictly under the drop chance", () => {
    expect(crawlEquipmentDrop(3, CRAWL_DROP_CHANCE)).toBeNull();
    expect(crawlEquipmentDrop(3, 0)).not.toBeNull();
  });

  it("floors 3-4 drop T1-T2 gear", () => {
    for (const roll of [0, 0.1, 0.24]) {
      const id = crawlEquipmentDrop(4, roll);
      expect(id).not.toBeNull();
      expect(["T1", "T2"]).toContain(tierOf(id!));
    }
  });

  it("floors 5+ drop T2-T3 gear", () => {
    for (const roll of [0, 0.1, 0.24]) {
      const id = crawlEquipmentDrop(5, roll);
      expect(id).not.toBeNull();
      expect(["T2", "T3"]).toContain(tierOf(id!));
    }
  });
});
