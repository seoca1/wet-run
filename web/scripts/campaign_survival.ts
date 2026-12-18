/** Campaign survival — does a three-mission contract hold up (ADR-0318).
 *
 * The recorded curves are **per mission** (`npm run balance`, `npm run
 * survival`). ADR-0315 turned the run into a contract of three missions and
 * noted the hole itself: "the harness is mission-unit; without an N-mission
 * survival rate there is no way to check campaign balance" (open question d).
 * This is that metric.
 *
 * It plays what the game plays: the contract is built with the game's own
 * `contractFor`, and each leg carries what `startNextLeg` carries — credits,
 * the deck, the unique — and resets HP, COST and the board. `--fresh` turns the
 * carry off, which is the comparison ADR-0315 measured one mission at a time.
 *
 *   npm run campaign                      # 3 missions, 20 seeds x 33 starts
 *   npm run campaign -- --seeds 64
 *   npm run campaign -- --fresh           # no carry between legs
 *   npm run campaign -- --missions 2      # a shorter contract (the resolver's
 *                                         # liberation gate is 3, so 2 cannot
 *                                         # reach it — this is for probing)
 *   npm run campaign -- --gear T6         # the INTENDED runner (ADR-0341)
 *   npm run campaign -- --gear T6 --gate  # gate mode: exit 1 on a miss
 *                                         # (ADR-0379)
 */
import { loadIceCatalog, loadMissionsCatalog, loadProgramsCatalog } from "../src/core/data_loaders";
import { missionGradeOf } from "../src/core/combat/ice_scaling";
import { resolveEnding } from "../src/core/combat/ending_resolver";
import { contractFor } from "../src/core/state/campaign";
import { missionIce } from "../src/core/state/mission_ice";
import { mulberry32, playRun } from "./play_policy";
import { gearSetByPrefix } from "./gear_sets";
import type { Ice, Mission, Program } from "../src/core/types";
import iceJson from "../src/data/ice_types.json" with { type: "json" };
import missionsJson from "../src/data/missions.json" with { type: "json" };
import programsJson from "../src/data/programs.json" with { type: "json" };

const seedArg = process.argv.indexOf("--seeds");
const SEEDS = seedArg >= 0 ? Number(process.argv[seedArg + 1]) || 20 : 20;
const missionsArg = process.argv.indexOf("--missions");
const CONTRACT = missionsArg >= 0 ? Number(process.argv[missionsArg + 1]) || 3 : 3;
/** Off: every leg starts as the game's fresh run does. On (default): the game's
 * `startNextLeg` carry. The gap is what carrying is worth. */
const FRESH = process.argv.includes("--fresh");
const cardsIdx = process.argv.indexOf("--cards");
const CARD_POLICY = cardsIdx >= 0 && process.argv[cardsIdx + 1] === "first" ? "first" : "best";
const lootIdx = process.argv.indexOf("--loot");
const LOOT_POLICY =
  lootIdx >= 0 && process.argv[lootIdx + 1] === "card" ? "card" : "value";
/** The same base and the same per-cell formula `mission_survival` uses
 * (ADR-0310), with the mission's index in the FULL catalog. Leg 1 is a fresh
 * mission, so it must reproduce that harness's cell — which is how this one is
 * checked against the metric it extends. */
const BASE_SEED = 20261106;

/** The runner the contract is played by.
 *
 * ADR-0341 raised the late-grade ICE to the gear the crafting system hands out;
 * a harness that plays a bare runner then measures someone who no longer exists
 * in the late game (its g6 contracts go to 0%). `--gear T6` is that runner, and
 * bare stays the default so the recorded table is unchanged unless asked. */
const gearIdx = process.argv.indexOf("--gear");
const GEAR = gearSetByPrefix(gearIdx >= 0 ? (process.argv[gearIdx + 1] ?? "") : "");

/** Gate mode: exit non-zero when the curve misses its recorded target.
 *
 * The probe is a DIAGNOSTIC by default — it prints the table and the deltas and
 * always exits 0, because a human reading the curve wants the numbers, not a
 * red exit code. ADR-0379 makes it a GATE, and a gate that cannot fail is not a
 * gate (ADR-0334): `--gate` is what turns the miss into an exit code. The
 * routine runs `npm run campaign -- --gear T6 --gate`.
 *
 * Only the geared T6 runner is a gate. The bare row stays diagnostic: ADR-0341
 * made the bare runner a historical baseline (it measures a runner the game no
 * longer produces at the top), and a historical baseline is not a target. */
const GATE = process.argv.includes("--gate");
const GATE_GEAR = "T6";

/** Thresholds reported for ADR-0337's control gate. `CONTROL_WEALTH` lives in
 * `ending_resolver.ts`; this table only says what each threshold WOULD produce. */
const CONTROL_THRESHOLDS = [12000, 14000, 15000, 16000, 17000, 18000, 20000, 22000];

/** The recorded contract curve, by the START mission's grade (2026-11-17).
 *
 * These are **measured**, not chosen: the first run of this harness produced
 * them at 64 seeds with the carry on, and they are recorded so a change that
 * moves the campaign is caught. They are NOT a statement that the shape is
 * right — see the note in the output about g4/g5.
 *
 * ADR-0315's mission-unit targets (`GRADE_TARGETS`) read g1 100, g2 95, g3 80,
 * g4 50, g5 25, g6 30. A contract chains three missions, and the chain is what
 * used to collapse the top of the ladder. ADR-0318 (f) read that collapse as "a
 * grade is not a difficulty band": solo completion inside g4 spanned 1.6%
 * (`ta_heist`) to 100% (`mollys_razor`), because each mission's map is fixed by
 * its `matrix_seed`.
 *
 * ADR-0339/0341 (2026-11-22) moved the late encounter HP cap, so the table that
 * followed was the **bare** runner's record only. It was a reference, not a
 * gate: the routine did not run `campaign`. Pass `--gear T6` to measure the
 * runner the late grades are tuned against.
 *
 * ADR-0319 (a won fight heals the body to a floor) then split that finding in
 * two. Inside g4 the spread collapsed to 59%..100% — g4's difficulty was
 * ATTRITION, and a per-fight floor removes it (g4 contracts 2.5% -> 63.8%).
 * Inside g5 the spread did not move at all (1.6%..87.5%) — g5's difficulty is
 * the fight itself, and no between-fight recovery can reach it. The per-leg
 * table below is the measurement that shows which one a grade is.
 *
 * **ADR-0379 (2026-12-16) re-based this table on the GEARED T6 runner** and
 * made it a gate. The bare record is kept in `docs/design/
 * campaign-geared-baseline-2026-11-26.md`; what follows is the runner the game
 * actually produces at the top of the ladder (ADR-0341 raised the late ICE to
 * the gear the crafting hands out, so a bare runner no longer exists there).
 *
 * The old table was MEASURED, not chosen: the same discipline ADR-0318 set
 * ("treating a recorded number as intent would freeze the current state
 * forever"). So the new table is measured too: 20 seeds x 34 Sprawl starts =
 * 680 contracts, `--gear T6`, carry on, cards "best", loot "value". The
 * contract count is 680 because ADR-0365 added `maas_heist` (a g4 mission), so
 * g4 carries 160 contracts where it carried 140 before.
 *
 * These are a **regression baseline**, not an aspiration: the gate compares the
 * measured curve against them so a change that moves the campaign is caught.
 * They say nothing about whether the shape is right: that is still the owner's
 * call, and `CONTRACT_FLOORS` is what keeps the mid-grade question open. */
export const CONTRACT_TARGETS: Readonly<Record<number, number>> = {
  1: 1.0,
  2: 1.0,
  3: 1.0,
  4: 1.0,
  5: 0.339,
  6: 0.233,
};

/** Overall contract completion, recorded the same way.
 *
 * ADR-0379 re-recorded it on the geared T6 runner: 46.4% (bare, 2026-11-22)
 * -> **75.7%** (geared T6, 680 contracts, 2026-12-16). The bare curve before
 * it read: 30.3% (2026-11-17, 64 seeds) -> 47.4% (ADR-0319's per-fight
 * recovery) -> 46.4% (ADR-0321's `cloak` MISS roll moved the seeded stream).
 *
 * It is the same discipline in a different place: a recorded number, so a
 * change that moves the campaign is caught. */
export const CONTRACT_TARGET = 0.757;

/** One-sided floors: the mid-grade must not become a free ride.
 *
 * A target with a symmetric tolerance band cannot say "this grade is too
 * EASY" — it only says "this grade moved". The geared T6 curve reads g3 and g4
 * at 100.0%, which is the signal ADR-0319/0339/0341 left OPEN: the mid-grade
 * carries no difficulty for the runner the late grades are tuned against
 * (ADR-0341's own note: "the bare opening curve drops hard at the top ... the
 * reference runner for the late grades is the one `npm run gear` measures").
 *
 * So g3 and g4 carry a floor — the MISSION-UNIT design targets (ADR-0315's
 * `GRADE_TARGETS`: g3 80, g4 50), which is what the grade is supposed to
 * cost. The measured geared values (100.0 / 100.0) sit far above them, and
 * that overshoot is reported, not hidden: g4 reads +50pp over its floor,
 * which is the mid-grade question stated as a number.
 *
 * A floor is one-sided and separate from the tolerance band: the band catches
 * regression from the recorded baseline, the floor catches the mid-grade
 * collapsing. Only g3 and g4 have one — g5/g6 difficulty is the fight itself
 * (ADR-0319) and is already the open question, not a floor this table should
 * pretend to settle. */
export const CONTRACT_FLOORS: Readonly<Record<number, number>> = {
  3: 0.8,
  4: 0.5,
};

/** Tolerance before a sweep reports a miss, in percentage points. */
const TOLERANCE_PP = 8;

const ice = loadIceCatalog(iceJson) as Readonly<Record<string, Ice>>;
const programs = loadProgramsCatalog(programsJson);
const missions = loadMissionsCatalog(missionsJson);
const ALL = Object.values(missions) as Mission[];
const SPRAWL = ALL.filter((m) => m.source_universe !== "far-grid");
const iceFor = (m: Mission): Ice => missionIce(m, ice);

/** One contract's outcome. */
interface LegStat {
  reached: number;
  completed: number;
}
interface Result {
  readonly legs: LegStat[];
  readonly contracts: number;
  readonly finished: number;
  /** Finished contracts that would have read as `control` under the order
   * ADR-0318 replaced — the number that says whether the reorder mattered. */
  readonly wouldBeControl: number;
  readonly creditsAtEnd: number[];
  /** Ending category the CURRENT resolver returns at each mission completion
   * (the game resolves at every leg, with missionsCompleted = completed + 1). */
  readonly endings: Record<string, number>;
}

function playContract(start: Mission, sweepSeed: number, index: number): Result {
  const legs: LegStat[] = Array.from({ length: CONTRACT }, () => ({
    reached: 0,
    completed: 0,
  }));
  const contract = contractFor(start, missions, iceFor);
  const clockRef = { now: 1_700_000_000_000 + sweepSeed * 100_000 };
  let carry: {
    deck?: ReadonlyArray<Program>;
    credits?: number;
    uniquePickDone?: boolean;
  } = {};
  let finished = 0;
  let wouldBeControl = 0;
  const creditsAtEnd: number[] = [];
  const endings: Record<string, number> = {};

  for (let leg = 0; leg < contract.legs.length && leg < CONTRACT; leg += 1) {
    const mission = contract.legs[leg]?.mission;
    if (!mission) break;
    legs[leg]!.reached += 1;
    // A leg owns its dice and its clock, so a cell is reproducible on its own.
    Math.random = mulberry32(BASE_SEED + sweepSeed * 7919 + index * 31 + leg * 13);
    // `index` is the mission's position in the FULL catalog, so a leg-1 cell is
    // the cell `mission_survival` measures for the same mission and seed.
    clockRef.now += 60_000;
    const final = playRun(
      mission,
      ice,
      programs,
      clockRef,
      "novice",
      CARD_POLICY,
      "opening",
      "long",
      LOOT_POLICY,
      0,
      0,
      0,
      "stim",
      0,
      12,
      false,
      FRESH
        ? undefined
        : {
            ...(carry.deck ? { deck: carry.deck } : {}),
            ...(carry.credits !== undefined ? { credits: carry.credits } : {}),
            ...(carry.uniquePickDone ? { uniquePickDone: true } : {}),
          },
      GEAR.loadout,
    );
    if (!final || final.runPhase !== "ending") {
      // Died mid-contract — the shown ending is `sacrifice`.
      endings["sacrifice"] = (endings["sacrifice"] ?? 0) + 1;
      break;
    }
    legs[leg]!.completed += 1;
    const credits = final.player.credits;
    creditsAtEnd.push(credits);
    // Only the FINAL leg's resolution is SHOWN. `state.ts:200` replaces an
    // intermediate leg's ending with the next leg (`startNextLeg`), so leg1/leg2
    // resolutions are swallowed and never reach the player. Tally the shown one.
    if (leg === contract.legs.length - 1) {
      finished += 1;
      const ending = resolveEnding({
        arc: (mission.arc as 1) || 1,
        hp: final.player.hp,
        maxHp: final.player.maxHp,
        credits,
        missionsCompleted: leg + 1,
        totalDeaths: 0,
        factionScores: {},
        choices: [],
      });
      endings[ending.category] = (endings[ending.category] ?? 0) + 1;
      // Under the order ADR-0318 replaced, `credits > 5000` came first.
      if (credits > 5000 && final.player.hp > 0) wouldBeControl += 1;
    }
    carry = {
      deck: [...final.deck, ...final.drawPile, ...final.discardPile],
      credits,
      uniquePickDone: final.uniquePickDone === true,
    };
  }
  return {
    legs,
    contracts: 1,
    finished,
    wouldBeControl,
    creditsAtEnd,
    endings,
  };
}

function main(): void {
  // A mutable accumulator; `Result` describes one contract, not the sweep.
  const totals = {
    legs: Array.from({ length: CONTRACT }, () => ({ reached: 0, completed: 0 })),
    contracts: 0,
    finished: 0,
    wouldBeControl: 0,
    creditsAtEnd: [] as number[],
    endings: {} as Record<string, number>,
  };
  const byGrade = new Map<number, { contracts: number; finished: number }>();
  const finals: number[] = [];
  // The per-leg rates by START grade. The aggregate leg table above mixes every
  // grade together; this is the one that shows a contract's legs are not equal,
  // which is what rules out the "coin flip three times" reading of (e).
  const legByGrade = new Map<number, { reached: number; completed: number }[]>();
  const originalRandom = Math.random;

  try {
    for (let s = 0; s < SEEDS; s += 1) {
      SPRAWL.forEach((start) => {
        const result = playContract(start, s, ALL.indexOf(start));
        totals.contracts += result.contracts;
        totals.finished += result.finished;
        totals.wouldBeControl += result.wouldBeControl;
        totals.creditsAtEnd.push(...result.creditsAtEnd);
        for (const [cat, n] of Object.entries(result.endings)) {
          totals.endings[cat] = (totals.endings[cat] ?? 0) + n;
        }
        if (result.finished === 1 && result.creditsAtEnd.length > 0) {
          finals.push(result.creditsAtEnd[result.creditsAtEnd.length - 1] ?? 0);
        }
        result.legs.forEach((leg, i) => {
          totals.legs[i]!.reached += leg.reached;
          totals.legs[i]!.completed += leg.completed;
        });
        const grade = missionGradeOf(start);
        const legCell =
          legByGrade.get(grade) ??
          Array.from({ length: CONTRACT }, () => ({ reached: 0, completed: 0 }));
        result.legs.forEach((leg, i) => {
          legCell[i]!.reached += leg.reached;
          legCell[i]!.completed += leg.completed;
        });
        legByGrade.set(grade, legCell);
        const g = byGrade.get(grade) ?? { contracts: 0, finished: 0 };
        g.contracts += result.contracts;
        g.finished += result.finished;
        byGrade.set(grade, g);
      });
    }
  } finally {
    Math.random = originalRandom;
  }

  const pct = (n: number, d: number): string =>
    d === 0 ? "  n/a" : `${((n / d) * 100).toFixed(1)}%`.padStart(6);
  const mean = (xs: number[]): number =>
    xs.length === 0 ? 0 : xs.reduce((a, b) => a + b, 0) / xs.length;
  const quantile = (xs: number[], q: number): number => {
    if (xs.length === 0) return 0;
    const sorted = [...xs].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))));
    return sorted[idx] ?? 0;
  };

  console.log(
    `campaign survival — ${CONTRACT}-mission contracts, ${SEEDS} seeds x ${SPRAWL.length} start missions, ` +
      `carry ${FRESH ? "OFF (--fresh)" : "on"}, cards "${CARD_POLICY}", loot "${LOOT_POLICY}", ` +
      `gear "${GEAR.name}"`,
  );
  console.log("");
  console.log("leg   reached   completed    of those reached");
  totals.legs.forEach((leg, i) => {
    console.log(
      `  ${i + 1}   ${String(leg.reached).padStart(7)}   ${String(leg.completed).padStart(9)}   ${pct(leg.completed, leg.reached)}`,
    );
  });
  console.log("");
  // The per-leg rate is CONDITIONAL on reaching that leg, so a later leg reads
  // higher than an earlier one: its population is the contracts that survived
  // the earlier legs, which are the easier ones. The unconditional number is
  // the contract completion below.
  console.log("(per-leg rate is conditional on reaching that leg — later legs look");
  console.log(" easier because their population is the survivors, not the whole set)");
  console.log(
    `contract finished (${CONTRACT}/${CONTRACT}): ${totals.finished}/${totals.contracts} = ${pct(totals.finished, totals.contracts)}`,
  );
  console.log(
    `mean credits at the end of a finished contract: ${Math.round(mean(totals.creditsAtEnd))}`,
  );
  // The control gate is read off the credits at the FINAL resolution, so the
  // distribution that matters is the finished contract's last-leg wallet.
  console.log(
    `credits at a finished contract's end — p50 ${quantile(finals, 0.5)} · p75 ${quantile(finals, 0.75)} · ` +
      `p90 ${quantile(finals, 0.9)} · p95 ${quantile(finals, 0.95)} · max ${finals.length ? Math.max(...finals) : 0}`,
  );
  // ADR-0337's control gate is a credit threshold, so the decision needs the whole
  // curve (threshold -> shown rate), not just p90. The denominator is every
  // displayed ending (= contracts), so these numbers are comparable with the
  // ending table below; control also requires finishing the contract.
  console.log("");
  console.log("control threshold sweep (ADR-0337) — shown control rate by CONTROL_WEALTH");
  for (const threshold of CONTROL_THRESHOLDS) {
    const n = finals.filter((c) => c > threshold).length;
    console.log(
      `  ${String(threshold).padStart(6)}   ${pct(n, totals.contracts)}   (${n}/${totals.contracts} displayed endings)`,
    );
  }
  // ADR-0318 moved the campaign's ending ahead of wealth. This is how many
  // finished contracts the old order would have read as "you got rich".
  console.log(
    `finished contracts the OLD order would have called control: ${totals.wouldBeControl}/${totals.finished} = ${pct(totals.wouldBeControl, totals.finished)}`,
  );
  const totalEndings = Object.values(totals.endings).reduce((a, b) => a + b, 0);
  console.log("");
  console.log(`endings resolved under the CURRENT order (every leg, ${totalEndings} resolutions):`);
  for (const [cat, n] of Object.entries(totals.endings).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${cat.padEnd(14)} ${String(n).padStart(5)}   ${pct(n, totalEndings)}`);
  }
  console.log("");
  console.log("leg completion by START grade (conditional on reaching that leg)");
  for (const grade of [...legByGrade.keys()].sort((a, b) => a - b)) {
    const cells = legByGrade.get(grade)!;
    console.log(
      `  g${grade}   ` +
        cells
          .map((c, i) => `leg${i + 1} ${pct(c.completed, c.reached)}`)
          .join("   "),
    );
  }
  console.log("(legs within a grade are equal when the grade's difficulty is attrition");
  console.log(" (g4), and unequal when it is the fight itself (g5) — ADR-0319)");
  console.log("");
  console.log("by start grade (contract completion)");
  console.log("grade  contracts  finished  rate   target  delta   floor");
  let worst = 0;
  // The floors are read here as well as judged: the mid-grade overshoot is the
  // open question, and a number that only appears when it FAILS is a number
  // nobody looks at.
  const floorMisses: string[] = [];
  for (const grade of [...byGrade.keys()].sort((a, b) => a - b)) {
    const g = byGrade.get(grade)!;
    const rate = (g.finished / g.contracts) * 100;
    const target = (CONTRACT_TARGETS[grade] ?? 0) * 100;
    const delta = rate - target;
    if (Math.abs(delta) > Math.abs(worst)) worst = delta;
    const floor = CONTRACT_FLOORS[grade];
    let floorText = "";
    if (floor !== undefined) {
      const floorPct = floor * 100;
      const over = rate - floorPct;
      floorText = `  ${floorPct.toFixed(1).padStart(5)}%  ${over >= 0 ? "+" : ""}${over.toFixed(1)}`;
      if (rate < floorPct) {
        floorMisses.push(`g${grade} ${rate.toFixed(1)}% below floor ${floorPct.toFixed(1)}%`);
      }
    }
    console.log(
      `  ${grade}      ${String(g.contracts).padStart(7)}  ${String(g.finished).padStart(8)}  ${pct(g.finished, g.contracts)}   ${target.toFixed(1).padStart(5)}%  ${delta >= 0 ? "+" : ""}${delta.toFixed(1)}${floorText}`,
    );
  }
  const overall = (totals.finished / totals.contracts) * 100;
  const overallDelta = overall - CONTRACT_TARGET * 100;
  console.log("");
  console.log(
    `overall vs recorded target: ${overall.toFixed(1)}% vs ${(CONTRACT_TARGET * 100).toFixed(1)}% ` +
      `(${overallDelta >= 0 ? "+" : ""}${overallDelta.toFixed(1)}pp, tolerance ${TOLERANCE_PP}pp)`,
  );
  const misses = Math.abs(worst) > TOLERANCE_PP ? ` — worst grade misses by ${worst.toFixed(1)}pp` : "";
  console.log(`worst grade delta: ${worst >= 0 ? "+" : ""}${worst.toFixed(1)}pp${misses}`);
  console.log("");
  // Recorded, not endorsed. ADR-0318 chose the contract's shape; this is what
  // that shape does at the top of the ladder, and it is the owner's call.
  // Cite the LIVE numbers, not literals: this note went stale the moment a
  // balance change moved the curve (ADR-0321 did), and a note that disagrees
  // with the table above it is worse than no note.
  const rateOf = (g: number): string =>
    byGrade.get(g) === undefined
      ? "n/a"
      : pct(byGrade.get(g)!.finished, byGrade.get(g)!.contracts).trim();
  console.log(`NOTE (see ADR-0318 (e)/(f), ADR-0319, ADR-0339/0341): g4 contracts complete ${rateOf(4)}`);
  console.log(` and g5 ${rateOf(5)}, while g3 completes ${rateOf(3)}.`);
  // The verdict is read, not asserted: ADR-0339 raised g4's ICE to put the grade
  // back under g3, so the old hard-coded "g4 reads easier" line would lie.
  const g4UnderG3 =
    (byGrade.get(4)?.finished ?? 0) / Math.max(1, byGrade.get(4)?.contracts ?? 1) <=
    (byGrade.get(3)?.finished ?? 0) / Math.max(1, byGrade.get(3)?.contracts ?? 1);
  if (GEAR.name.startsWith("bare")) {
    console.log(
      g4UnderG3
        ? " g4 now sits under g3, but the top still collapses (g5/g6): the bare runner is no"
        : " g4 still reads easier than g3: the encounter cap did not bite at that grade.",
    );
    console.log(" longer the reference at the top — run with `--gear T6` for the intended runner.");
  } else {
    console.log(" This row wears gear, so it is the runner ADR-0341 tuned against; the bare row is");
    console.log(" the historical baseline and reads worse at the top by design.");
  }

  // The gate verdict (ADR-0379). A gate that cannot fail is not a gate
  // (ADR-0334), so the miss has to reach the exit code — but only in gate mode,
  // and only for the runner the gate is written against. Everything else stays
  // a diagnostic that prints the numbers and exits 0.
  if (!GATE) return;
  if (!GEAR.name.startsWith(GATE_GEAR)) {
    console.log("");
    console.error(
      `GATE REFUSED: --gate is written against the ${GATE_GEAR} runner, but this run measured ` +
        `"${GEAR.name}". Run: npm run campaign -- --gear ${GATE_GEAR} --gate`,
    );
    process.exit(2);
  }
  const overallMiss = Math.abs(overallDelta) > TOLERANCE_PP;
  const worstMiss = Math.abs(worst) > TOLERANCE_PP;
  if (!overallMiss && !worstMiss && floorMisses.length === 0) {
    console.log("");
    console.log(`GATE PASS: overall ${overall.toFixed(1)}% (target ${(CONTRACT_TARGET * 100).toFixed(1)}%), worst grade delta ${worst.toFixed(1)}pp, tolerance ${TOLERANCE_PP}pp.`);
    return;
  }
  console.log("");
  const reasons: string[] = [];
  if (overallMiss) {
    reasons.push(
      `overall ${overall.toFixed(1)}% vs target ${(CONTRACT_TARGET * 100).toFixed(1)}% ` +
        `(${overallDelta >= 0 ? "+" : ""}${overallDelta.toFixed(1)}pp, tolerance ${TOLERANCE_PP}pp)`,
    );
  }
  if (worstMiss) {
    reasons.push(`worst grade delta ${worst >= 0 ? "+" : ""}${worst.toFixed(1)}pp (tolerance ${TOLERANCE_PP}pp)`);
  }
  if (floorMisses.length > 0) {
    reasons.push(`floor: ${floorMisses.join(", ")}`);
  }
  console.error(`GATE FAIL: ${reasons.join(" · ")}.`);
  console.error(
    "If the move is intended, re-record the target with the owner: this table is a recorded " +
      "baseline, not an aspiration (ADR-0318).",
  );
  process.exit(1);
}

main();
