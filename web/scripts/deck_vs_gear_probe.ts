/** Deck vs gear — which moves combat outcomes more? (owner meta-progression call)
 *
 * The owner is deciding whether to invest in the DECK or the GEAR as the meta
 * progression axis. This probe measures each axis's effect on the same missions
 * with the real reducer (`playRun`), holding the other axis fixed:
 *
 *   deck  — gear fixed bare, vary the deck (opening vs optimal vs N random)
 *   gear  — deck fixed opening, vary the gear (bare vs T6 vs N random)
 *
 * Read-only: it changes no game data. Deterministic per seed.
 *
 *   npx tsx scripts/deck_vs_gear_probe.ts [--seeds N]
 */
import { loadIceCatalog, loadMissionsCatalog, loadProgramsCatalog } from "../src/core/data_loaders";
import { missionGradeOf } from "../src/core/combat/ice_scaling";
import { programEffect } from "../src/core/combat/program_effects";
import { mulberry32, playRun } from "./play_policy";
import { deckForGrade } from "./balance_sim";
import { startingDeck } from "../src/core/state/starting_deck";
import { GEAR_SETS } from "./gear_sets";
import {
  EMPTY_LOADOUT,
  equipOn,
  makeLoadout,
  type EquipmentLoadout,
} from "../src/core/state/loadout";
import { DEFAULT_EQUIPMENT } from "../src/core/state/equipment_catalog";
import type { Ice, Mission, Program } from "../src/core/types";
import iceJson from "../src/data/ice_types.json" with { type: "json" };
import missionsJson from "../src/data/missions.json" with { type: "json" };
import programsJson from "../src/data/programs.json" with { type: "json" };

const seedsArg = process.argv.indexOf("--seeds");
const SEEDS = seedsArg >= 0 ? Number(process.argv[seedsArg + 1]) || 10 : 10;
const RANDOM_DECKS = 25;
const RANDOM_GEARS = 25;
const BASE_CLOCK = 1_700_000_000_000;
const RNG_SEED = 0x5eed;

const ice = loadIceCatalog(iceJson) as Readonly<Record<string, Ice>>;
const programs = loadProgramsCatalog(programsJson);
const missions = loadMissionsCatalog(missionsJson);
const ALL = Object.values(missions) as Mission[];
const SPRAWL = ALL.filter((m) => m.source_universe !== "far-grid");

// One mission per grade (1..6), so a grade's difficulty cannot dominate.
const byGrade = new Map<number, Mission>();
for (const m of SPRAWL) {
  const g = missionGradeOf(m);
  if (!byGrade.has(g)) byGrade.set(g, m);
}
const PICKED: Mission[] = [...byGrade.keys()].sort((a, b) => a - b).map((g) => byGrade.get(g)!);

interface Agg {
  n: number;
  surv: number;
  clear: number;
  hp: number;
}
const empty = (): Agg => ({ n: 0, surv: 0, clear: 0, hp: 0 });
const survRate = (a: Agg): number => (a.n === 0 ? 0 : a.surv / a.n);
const clearRate = (a: Agg): number => (a.n === 0 ? 0 : a.clear / a.n);

/** One run. `carry.deck` overrides the deck; `loadout` is what the runner wears. */
function runOnce(
  mission: Mission,
  deck: ReadonlyArray<Program>,
  loadout: EquipmentLoadout,
  runSeed: number,
): { survived: boolean; cleared: boolean; hp: number } {
  const clockRef = { now: BASE_CLOCK + runSeed * 100_000 };
  const original = Math.random;
  Math.random = mulberry32(runSeed);
  try {
    const final = playRun(
      mission,
      ice,
      programs,
      clockRef,
      "novice",
      "best",
      "opening",
      "long",
      "value",
      0,
      0,
      0,
      "stim",
      0,
      12,
      false,
      { deck },
      loadout,
    );
    if (!final) return { survived: false, cleared: false, hp: 0 };
    return {
      survived: final.runPhase !== "dead",
      cleared: final.runPhase === "ending",
      hp: final.player.hp,
    };
  } finally {
    Math.random = original;
  }
}

function acc(a: Agg, o: { survived: boolean; cleared: boolean; hp: number }): void {
  a.n += 1;
  a.surv += o.survived ? 1 : 0;
  a.clear += o.cleared ? 1 : 0;
  a.hp += o.hp;
}

/** Aggregate a deck variant across the mission set x seeds (gear fixed bare). */
function measureDeck(deckFor: (m: Mission) => ReadonlyArray<Program>, salt: number): Agg {
  const a = empty();
  PICKED.forEach((m, mi) => {
    for (let s = 0; s < SEEDS; s += 1) {
      const seed = RNG_SEED + mi * 101 + s * 13 + salt;
      acc(a, runOnce(m, deckFor(m), EMPTY_LOADOUT, seed));
    }
  });
  return a;
}

/** Aggregate a gear variant across the mission set x seeds (deck fixed opening). */
function measureGear(gearFor: (m: Mission) => EquipmentLoadout, salt: number): Agg {
  const a = empty();
  PICKED.forEach((m, mi) => {
    const deck = startingDeck(programs, "novice");
    for (let s = 0; s < SEEDS; s += 1) {
      const seed = RNG_SEED + mi * 101 + s * 13 + salt;
      acc(a, runOnce(m, deck, gearFor(m), seed));
    }
  });
  return a;
}

const stddev = (xs: number[]): number => {
  if (xs.length === 0) return 0;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((s, x) => s + (x - mean) ** 2, 0) / xs.length);
};
const pct = (x: number): string => `${(x * 100).toFixed(1)}%`;
const pp = (x: number): string => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}pp`;

const openingDeck = (): ReadonlyArray<Program> => startingDeck(programs, "novice");
const optimalDeck = (m: Mission): ReadonlyArray<Program> =>
  deckForGrade(programs, missionGradeOf(m));
const topGear = (): EquipmentLoadout => GEAR_SETS[GEAR_SETS.length - 1]!.loadout;

// Deterministic random samples.
const rng = mulberry32(RNG_SEED + 7);
const allPrograms = Object.values(programs) as Program[];
const randomDecks: Array<ReadonlyArray<Program>> = Array.from({ length: RANDOM_DECKS }, () => {
  const idx = new Set<number>();
  while (idx.size < 5) idx.add(Math.floor(rng() * allPrograms.length));
  return [...idx].map((i) => allPrograms[i]!);
});
const randomGears: EquipmentLoadout[] = Array.from({ length: RANDOM_GEARS }, () => {
  let l = makeLoadout();
  const count = 1 + Math.floor(rng() * 2);
  const picks = new Set<number>();
  while (picks.size < count) picks.add(Math.floor(rng() * DEFAULT_EQUIPMENT.length));
  for (const i of picks) l = equipOn(l, DEFAULT_EQUIPMENT[i]!).loadout;
  return l;
});

// --- deck axis (gear bare) ---
const dOpening = measureDeck(openingDeck, 0);
const dOptimal = measureDeck(optimalDeck, 1000);
const dRandoms = randomDecks.map((deck, i) => measureDeck(() => deck, 2000 + i * 37));
const dRandomMean = dRandoms.reduce((s, a) => s + survRate(a), 0) / dRandoms.length;
const dVariance = stddev(dRandoms.map(survRate));

// --- gear axis (deck opening) ---
const gBare = measureGear(() => EMPTY_LOADOUT, 0);
const gOptimal = measureGear(topGear, 1000);
const gRandoms = randomGears.map((loadout, i) => measureGear(() => loadout, 2000 + i * 37));
const gRandomMean = gRandoms.reduce((s, a) => s + survRate(a), 0) / gRandoms.length;
const gVariance = stddev(gRandoms.map(survRate));

const deckEffect = survRate(dOptimal) - dRandomMean;
const gearEffect = survRate(gOptimal) - survRate(gBare);
const winner = Math.abs(deckEffect) >= Math.abs(gearEffect) ? "덱" : "장비";
const ratio =
  Math.min(Math.abs(deckEffect), Math.abs(gearEffect)) === 0
    ? Infinity
    : Math.max(Math.abs(deckEffect), Math.abs(gearEffect)) /
      Math.min(Math.abs(deckEffect), Math.abs(gearEffect));

console.log("[덱 vs 장비 임팩트 비교]");
console.log("");
console.log(
  `미션: ${PICKED.map((m) => `g${missionGradeOf(m)}`).join("·")} (등급별 1개), 시드 ${SEEDS}개/미션`,
);
console.log(
  `정책: cards "best" · route "long" · loot "value" · jockey novice · 런 단위(계약 아님)`,
);
console.log("");
console.log("덱 영향 (장비 없음 고정):");
console.log(
  `  랜덤 덱 생존율:    ${pct(dRandomMean)}   (열등~우등 ${pct(Math.min(...dRandoms.map(survRate)))}~${pct(Math.max(...dRandoms.map(survRate)))})`,
);
console.log(`  기본 덱 생존율:    ${pct(survRate(dOpening))}`);
console.log(`  최적 덱 생존율:    ${pct(survRate(dOptimal))}`);
console.log(
  `  차이:             ${pp(deckEffect)}  (랜덤 덱 분산 σ=${(dVariance * 100).toFixed(1)}%p)`,
);
console.log(
  `  클리어율: 랜덤 ${pct(dRandoms.reduce((s, a) => s + clearRate(a), 0) / dRandoms.length)} · 최적 ${pct(clearRate(dOptimal))}`,
);
console.log("");
console.log("장비 영향 (기본 덱 고정):");
console.log(`  장비 없음 생존율:  ${pct(survRate(gBare))}`);
console.log(
  `  랜덤 장비 생존율:  ${pct(gRandomMean)}   (분산 σ=${(gVariance * 100).toFixed(1)}%p)`,
);
console.log(
  `  최적 장비 생존율:  ${pct(survRate(gOptimal))}   (${GEAR_SETS[GEAR_SETS.length - 1]!.name})`,
);
console.log(`  차이:             ${pp(gearEffect)}`);
console.log(`  클리어율: 없음 ${pct(clearRate(gBare))} · 최적 ${pct(clearRate(gOptimal))}`);
console.log("");
console.log(
  `판정: ${winner} 쪽이 결과 분산에 더 큰 영향 (${Number.isFinite(ratio) ? ratio.toFixed(2) : "∞"}배)`,
);
console.log("");

// --- role + growth report ---
const describe = (p: Program): string =>
  `${p.id}(T${p.tier}, ${programEffect(p).kind}, cost ${p.cost})`;
console.log("덱의 전투 역할:");
console.log(`  기본 덱: ${openingDeck().map(describe).join(", ")}`);
console.log(`  최적 덱(g3): ${deckForGrade(programs, 3).map(describe).join(", ")}`);
console.log(
  `  카탈로그: 33 프로그램 (T1-6) · 손패 크기는 고정 5 → 덱 성장은 '교체'이지 '확장'이 아님`,
);
console.log("");
console.log("장비의 전투 역할:");
const t6 = GEAR_SETS[GEAR_SETS.length - 1]!.loadout;
const t6names = Object.values(t6.equipment).map((e) => e.name);
const ts = t6.totalStats();
console.log(`  최적 세트 (T6): ${t6names.join(" + ")}`);
console.log(
  `  합산 스탯: defense ${ts.defense} · hpBonus ${ts.hpBonus} · shieldBonus ${ts.shieldBonus} · iceResistance ${ts.iceResistance} · apBonus ${ts.apBonus}`,
);
console.log(
  `  카탈로그: ${DEFAULT_EQUIPMENT.length} 아이템 (T0-6, 6 슬롯) · 방어/저항/hp/shield/AP를 직접 부여`,
);
console.log("");
console.log("성장 여지:");
console.log(
  "  덱 — 파이트 보상 카드로 교체(상점 없음). 손패 5 고정 → **교체 축**(질), 폭은 33개로 유한.",
);
console.log(
  "  장비 — 크래프팅/드랍으로 T0→T6. 스탯을 곱/가산하므로 **누적 축**(양+질). 위 데이터의 스윙은 장비 쪽.",
);
