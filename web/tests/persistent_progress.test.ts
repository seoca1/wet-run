/** Meta progression between runs (owner-confirmed 2026-12-06). */
import { describe, it, expect } from "vitest";
import {
  DEFAULT_PERSISTENT_PROGRESS,
  PERSISTENT_PROGRESS_KEY,
  iceScalingBonus,
  noteContractCompleted,
  readPersistentProgress,
  writePersistentProgress,
  type ProgressStorage,
} from "../src/core/state/persistent_progress";

function storage(entries: Record<string, string> = {}) {
  const map = { ...entries };
  return {
    getItem: (k: string) => map[k] ?? null,
    setItem: (k: string, v: string) => {
      map[k] = v;
    },
    raw: () => map[PERSISTENT_PROGRESS_KEY] ?? null,
  } satisfies ProgressStorage & { raw(): string | null };
}

describe("readPersistentProgress", () => {
  it("returns a fresh profile when nothing is stored", () => {
    expect(readPersistentProgress(storage())).toEqual(DEFAULT_PERSISTENT_PROGRESS);
  });

  it("degrades to a fresh profile on corrupt JSON", () => {
    expect(readPersistentProgress(storage({ [PERSISTENT_PROGRESS_KEY]: "{oops" }))).toEqual(
      DEFAULT_PERSISTENT_PROGRESS,
    );
  });

  it("clamps scores and the count from stored data", () => {
    const p = readPersistentProgress(
      storage({
        [PERSISTENT_PROGRESS_KEY]: JSON.stringify({
          factionScores: { hosaka: 999, maas: -999, sense_net: 10 },
          contractsCompleted: -5,
        }),
      }),
    );
    expect(p.factionScores.hosaka).toBe(100);
    expect(p.factionScores.maas).toBe(-100);
    expect(p.factionScores.sense_net).toBe(10);
    expect(p.factionScores.ta).toBe(0);
    expect(p.contractsCompleted).toBe(0);
  });
});

describe("writePersistentProgress", () => {
  it("round-trips", () => {
    const s = storage();
    const p = { factionScores: { hosaka: 30, maas: 0, sense_net: 0, ta: 0 }, contractsCompleted: 4 };
    writePersistentProgress(s, p);
    expect(readPersistentProgress(s)).toEqual(p);
  });
});

describe("iceScalingBonus", () => {
  it("steps +1 per 3 completed runs, capped at +3", () => {
    const at = (n: number) => iceScalingBonus({ ...DEFAULT_PERSISTENT_PROGRESS, contractsCompleted: n });
    expect([at(0), at(2), at(3), at(5), at(6), at(9), at(30)]).toEqual([0, 0, 1, 1, 2, 3, 3]);
  });
});

describe("noteContractCompleted", () => {
  it("keeps the run's standing and advances the count", () => {
    const before = { ...DEFAULT_PERSISTENT_PROGRESS, contractsCompleted: 1 };
    const after = noteContractCompleted(before, { hosaka: 40, maas: 10, sense_net: 0, ta: -10 });
    expect(after.contractsCompleted).toBe(2);
    expect(after.factionScores).toEqual({ hosaka: 40, maas: 10, sense_net: 0, ta: -10 });
  });
});
