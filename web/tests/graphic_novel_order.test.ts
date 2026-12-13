/** Graphic-novel order (dispatch-26, 2026-12-13): the prologue's chapter order
 * and a character's scene order are FIXED, not shuffled per run/resume. */
import { describe, it, expect } from "vitest";
import {
  CHAR_TO_DIR,
  loadPrologueChain,
  loadSceneChain,
} from "../src/core/graphic_novel/graphic_novel_loaders";
import { createPlayer } from "../src/core/graphic_novel/graphic_novel_player";
import type { CharacterId } from "../src/core/graphic_novel/graphic_novel_types";

const KEYS = (chain: ReadonlyArray<{ character: string; order: number }>): string[] =>
  chain.map((s) => `${s.character}:${s.order}`);

describe("graphic novel order is fixed", () => {
  it("the prologue chain is identical across calls", () => {
    const a = KEYS(loadPrologueChain({ maxOrder: 8 }));
    for (let i = 0; i < 5; i += 1) {
      expect(KEYS(loadPrologueChain({ maxOrder: 8 }))).toEqual(a);
    }
  });

  it("the prologue follows the canonical character order", () => {
    const chain = loadPrologueChain({ maxOrder: 8 });
    const firstSeen: string[] = [];
    for (const s of chain) if (!firstSeen.includes(s.character)) firstSeen.push(s.character);
    const canonical = (Object.keys(CHAR_TO_DIR) as CharacterId[]).filter((c) =>
      firstSeen.includes(c),
    );
    expect(firstSeen).toEqual(canonical);
  });

  it("a character's scene chain is order-ascending", () => {
    const orders = loadSceneChain("novice", {}).map((s) => s.order);
    expect(orders).toEqual([...orders].sort((x, y) => x - y));
  });

  it("createPlayer's prologue is stable across constructions", () => {
    const a = KEYS(createPlayer({ mode: "prologue", maxOrder: 8 }).chain);
    const b = KEYS(createPlayer({ mode: "prologue", maxOrder: 8 }).chain);
    expect(b).toEqual(a);
  });
});
