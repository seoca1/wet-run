#!/usr/bin/env python3
"""Mid-grade gear lever sweep — 2026-11-26.

Two earlier measurements narrowed the question:

1. `mid_grade_grid.py` (12 cells + a 6-cell frontier) pushed the encounter axis
   (`ENCOUNTER_HP_BY_GRADE` x `ENCOUNTER_DMG_BONUS_PCT_BY_GRADE`). T6 stayed at
   100% until g3/g4 ICE auto-attack damage reached ~3-10x its shipped value, and
   by then the bare row read 0-4% — the bare gate dies long before T6 moves.
2. `--lever defense` here (5 cells) zeroed the gear's `defense` + `iceResistance`
   at g3/g4. T6 read 99.1% at g4 with **no mitigation at all**, so defense is not
   what keeps T6 at 100%: it is the run-start cushion (+10 max HP, +2 shield).

`--lever all` therefore scales every gear survival contribution at g3/g4 —
`defense`, `iceResistance`, `hpBonus`, `shieldBonus` — by one factor. The bare
runner has zeros in all four, so its row must not move; T6 at scale 0 becomes
exactly the bare runner, which is the endpoint of the curve.

Both levers patch production source, restore it in a `finally`, and refuse a
dirty file (same convention as `decision_grid.py` / `tune_curve.py`).

    python3 scripts/mid_grade_mitigation.py --lever all --dry-run
    python3 scripts/mid_grade_mitigation.py --lever defense \\
        --csv ../docs/design/mid-grade-2026-11-26/mitigation.csv
    python3 scripts/mid_grade_mitigation.py --lever all \\
        --csv ../docs/design/mid-grade-2026-11-26/gear_cap.csv
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MITIGATION = ROOT / "src" / "core" / "combat" / "player_mitigation.ts"
SURVIVAL = ROOT / "src" / "core" / "state" / "equipment_stats.ts"
GRADES = (1, 2, 3, 4, 5, 6)

# ---------------------------------------------------------------------------
# Patch 1 — live mitigation (defense + iceResistance)
# ---------------------------------------------------------------------------
MIT_IMPORT_OLD = 'import type { GameState, StatusEffectInstance } from "../types";'
MIT_IMPORT_NEW = (
    'import type { GameState, StatusEffectInstance } from "../types";\n'
    'import { missionGradeOf } from "./ice_scaling";'
)

MIT_OLD = """export function playerDefense(state: GameState): PlayerDefense {
  const stats = state.equipmentLoadout.totalStats();
  return {
    iceResistance: Math.max(0, Math.min(ICE_RESISTANCE_CAP_PCT, stats.iceResistance)),
    defense: Math.max(0, stats.defense),
  };
}"""

MIT_NEW = """export function playerDefense(state: GameState): PlayerDefense {
  const stats = state.equipmentLoadout.totalStats();
  // PROBE PATCH — gear lever scale at g3/g4 (restored by the sweep script).
  const scale = gearScaleAt(missionGradeOf(state.mission));
  return {
    iceResistance: Math.max(
      0,
      Math.min(ICE_RESISTANCE_CAP_PCT, Math.floor(stats.iceResistance * scale)),
    ),
    defense: Math.max(0, Math.floor(stats.defense * scale)),
  };
}"""

# ---------------------------------------------------------------------------
# Patch 2 — run-start cushion (hpBonus + shieldBonus)
# ---------------------------------------------------------------------------
SURV_IMPORT_OLD = 'import type { EquipmentLoadout } from "./loadout";'
SURV_IMPORT_NEW = (
    'import type { EquipmentLoadout } from "./loadout";\n'
    'import { missionGradeOf } from "../combat/ice_scaling";'
)

SURV_OLD = """  const stats = loadout.totalStats();
  let next = state;"""

SURV_NEW = """  const raw = loadout.totalStats();
  // PROBE PATCH — gear lever scale at g3/g4 (restored by the sweep script).
  const scale = gearScaleAt(missionGradeOf(state.mission));
  const stats = {
    ...raw,
    hpBonus: Math.floor(raw.hpBonus * scale),
    shieldBonus: Math.floor(raw.shieldBonus * scale),
  };
  let next = state;"""

HELPER = """
/** PROBE PATCH — one scale for the whole gear lever, applied at g3/g4 only. */
function gearScaleAt(grade: number): number {
  return grade === 3 || grade === 4 ? __SCALE__ : 1;
}
"""

# ---------------------------------------------------------------------------
# Patch 3 — the one revive MASTER_BODY carries (ADR-0332)
# ---------------------------------------------------------------------------
COMBAT = ROOT / "src" / "core" / "combat" / "state_actions_combat.ts"

REVIVE_OLD = """  if (loadoutHasEffect(state, "revive_once") && state.reviveUsed !== true) {"""

REVIVE_NEW = """  if (
    loadoutHasEffect(state, "revive_once") &&
    state.reviveUsed !== true &&
    // PROBE PATCH — the revive is withheld at g3/g4 (restored by the sweep).
    gearScaleAt(missionGradeOf(state.mission)) >= 0.5
  ) {"""

REVIVE_HELPER = """
/** PROBE PATCH — 0 withholds the revive at g3/g4, 1 keeps it. */
function gearScaleAt(grade: number): number {
  return grade === 3 || grade === 4 ? __SCALE__ : 1;
}
"""

SCALES = (1.0, 0.75, 0.5, 0.25, 0.0)


def run(args: list[str]) -> str:
    result = subprocess.run(args, cwd=ROOT, capture_output=True, text=True, check=False)
    if result.returncode != 0:
        sys.stderr.write(result.stdout[-1500:])
        sys.stderr.write(result.stderr[-1500:])
        sys.exit(f"probe failed: {' '.join(args)}")
    return result.stdout


def parse_survival(out: str) -> dict[int, float]:
    rates: dict[int, float] = {}
    for grade, rate in re.findall(r"^\s+(\d)\s+\d+\s+\d+\s+\d+\s+([\d.]+)%", out, re.MULTILINE):
        rates[int(grade)] = float(rate)
    if not rates:
        sys.exit("could not parse mission_survival output")
    return rates


def parse_campaign(out: str) -> dict[int, float]:
    block = out.split("by start grade (contract completion)")[-1]
    rates: dict[int, float] = {}
    for grade, rate in re.findall(r"^\s+(\d)\s+\d+\s+\d+\s+([\d.]+)%", block, re.MULTILINE):
        rates[int(grade)] = float(rate)
    if not rates:
        sys.exit("could not parse campaign_survival output")
    return rates


def gear_mission() -> dict[str, list[float]]:
    data = json.loads(run(["npx", "tsx", "scripts/gear_curve_probe.ts", "--json"]))
    return {cell["set"]: cell["completionPct"] for cell in data["mission"]}


def row(prefix: str, sets: dict[str, list[float]]) -> list[float]:
    for name, values in sets.items():
        if name.startswith(prefix):
            return values
    sys.exit(f"gear set not found: {prefix}")


def fmt(values: list[float]) -> str:
    return " ".join(f"{v:5.1f}" for v in values)


def patch_mitigation(text: str, scale: float) -> str:
    if MIT_IMPORT_OLD not in text or MIT_OLD not in text:
        sys.exit("player_mitigation.ts does not match the expected text — refusing to patch")
    text = text.replace(MIT_IMPORT_OLD, MIT_IMPORT_NEW).replace(MIT_OLD, MIT_NEW)
    return text + HELPER.replace("__SCALE__", str(scale))


def patch_survival(text: str, scale: float) -> str:
    if SURV_IMPORT_OLD not in text or SURV_OLD not in text:
        sys.exit("equipment_stats.ts does not match the expected text — refusing to patch")
    text = text.replace(SURV_IMPORT_OLD, SURV_IMPORT_NEW).replace(SURV_OLD, SURV_NEW)
    return text + HELPER.replace("__SCALE__", str(scale))


def patch_revive(text: str, scale: float) -> str:
    if REVIVE_OLD not in text:
        sys.exit("state_actions_combat.ts does not match the expected text — refusing to patch")
    text = text.replace(REVIVE_OLD, REVIVE_NEW)
    return text + REVIVE_HELPER.replace("__SCALE__", str(scale))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--survival-seeds", type=int, default=64)
    parser.add_argument("--campaign-seeds", type=int, default=20)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--csv", default="")
    parser.add_argument("--only", type=float, default=None, help="run a single scale")
    parser.add_argument(
        "--lever",
        choices=("defense", "all", "revive", "none"),
        default="defense",
        help=(
            "defense = mitigation only; all = mitigation + run-start HP/shield; "
            "revive = MASTER_BODY's ADR-0332 revive; none = all three at once "
            "(T6 should then reproduce the bare row exactly)"
        ),
    )
    args = parser.parse_args()

    # Which production files this lever patches.
    if args.lever == "defense":
        files = [MITIGATION]
    elif args.lever == "all":
        files = [MITIGATION, SURVIVAL]
    elif args.lever == "revive":
        files = [COMBAT]
    else:
        files = [MITIGATION, SURVIVAL, COMBAT]
    originals = {path: path.read_text() for path in files}

    for path in files:
        dirty = subprocess.run(
            ["git", "diff", "--quiet", "--", str(path)], cwd=ROOT, check=False
        )
        if dirty.returncode != 0:
            sys.exit(f"{path} has uncommitted edits — commit or stash before a sweep")

    default_scales: tuple[float, ...] = (
        (1.0, 0.0) if args.lever in ("revive", "none") else SCALES
    )
    scales: tuple[float, ...] = default_scales if args.only is None else (args.only,)

    print(f"mid-grade gear lever sweep — lever={args.lever}, scaled at g3/g4 only")
    print("the bare runner has zero gear stats, so its row must not move")
    if args.dry_run:
        for scale in scales:
            print(f"  scale {scale:4.2f} at g3/g4")
        return

    rows = []
    try:
        for scale in scales:
            if args.lever in ("defense", "all", "none"):
                MITIGATION.write_text(patch_mitigation(originals[MITIGATION], scale))
            if args.lever in ("all", "none"):
                SURVIVAL.write_text(patch_survival(originals[SURVIVAL], scale))
            if args.lever in ("revive", "none"):
                COMBAT.write_text(patch_revive(originals[COMBAT], scale))

            bare = parse_survival(
                run(
                    [
                        "npx",
                        "tsx",
                        "scripts/mission_survival.ts",
                        "--seeds",
                        str(args.survival_seeds),
                        "--cards",
                        "best",
                        "--loot",
                        "value",
                    ]
                )
            )
            gear = gear_mission()
            camp_gear = parse_campaign(
                run(
                    [
                        "npx",
                        "tsx",
                        "scripts/campaign_survival.ts",
                        "--seeds",
                        str(args.campaign_seeds),
                        "--gear",
                        "T6",
                    ]
                )
            )
            t1, t2, t4, t6 = (row(p, gear) for p in ("T1", "T2", "T4", "T6"))
            rows.append(
                {
                    "scale": scale,
                    "bare": [bare[g] for g in GRADES],
                    "t1": t1,
                    "t2": t2,
                    "t4": t4,
                    "t6": t6,
                    "camp_gear": [camp_gear[g] for g in GRADES],
                }
            )
            print(f"\nscale {scale:4.2f}")
            print(f"  bare  {fmt([bare[g] for g in GRADES])}")
            print(f"  T1    {fmt(t1)}")
            print(f"  T2    {fmt(t2)}")
            print(f"  T4    {fmt(t4)}")
            print(f"  T6    {fmt(t6)}")
            print(f"  campT6 {fmt([camp_gear[g] for g in GRADES])}", flush=True)
    finally:
        for path, original in originals.items():
            path.write_text(original)
        restored = all(path.read_text() == original for path, original in originals.items())
        print(f"\nsource restored: {'yes' if restored else 'NO — CHECK THE FILES'}")

    print("\n=== summary (mission T6 g3/g4, campaign T6 g3/g4) ===")
    for r in rows:
        print(
            f"  scale {r['scale']:4.2f}   g3 {r['t6'][2]:5.1f}  g4 {r['t6'][3]:5.1f}"
            f"   camp g3 {r['camp_gear'][2]:5.1f}  g4 {r['camp_gear'][3]:5.1f}"
            f"   bare g3 {r['bare'][2]:5.1f}  g4 {r['bare'][3]:5.1f}"
        )

    if args.csv:
        out = Path(args.csv)
        out.parent.mkdir(parents=True, exist_ok=True)
        with out.open("w") as fh:
            fh.write("scale," + ",".join(f"bare_g{g}" for g in GRADES) + ",")
            fh.write(",".join(f"t1_g{g}" for g in GRADES) + ",")
            fh.write(",".join(f"t2_g{g}" for g in GRADES) + ",")
            fh.write(",".join(f"t4_g{g}" for g in GRADES) + ",")
            fh.write(",".join(f"t6_g{g}" for g in GRADES) + ",")
            fh.write(",".join(f"campT6_g{g}" for g in GRADES) + "\n")
            for r in rows:
                fh.write(
                    f"{r['scale']},"
                    + ",".join(f"{v:.2f}" for v in r["bare"])
                    + ","
                    + ",".join(f"{v:.2f}" for v in r["t1"])
                    + ","
                    + ",".join(f"{v:.2f}" for v in r["t2"])
                    + ","
                    + ",".join(f"{v:.2f}" for v in r["t4"])
                    + ","
                    + ",".join(f"{v:.2f}" for v in r["t6"])
                    + ","
                    + ",".join(f"{v:.2f}" for v in r["camp_gear"])
                    + "\n"
                )
        print(f"csv: {out}")


if __name__ == "__main__":
    main()
