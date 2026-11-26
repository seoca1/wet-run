#!/usr/bin/env python3
"""Mid-grade difficulty grid — 2026-11-26.

The open question after ADR-0339/0341: wearing T6 gear completes **100%** of
g3 and g4 missions, so the middle of the ladder is free. Encounter cap alone was
measured as a no-op there (raising it to 145 changed nothing), which means the
lever is not yet identified. This grid measures the two grade-scoped levers the
engine actually exposes, one cell at a time, and reports what each one buys.

Axes (both write to `src/core/combat/ice_scaling.ts`):

    encounter HP cap (g3, g4)      x      auto-attack damage bonus (g3, g4)
    {95/125 (current), 115/135, 135/135}   {-32/0 (current), -8/10, -20/20, 0/40}

`g5`/`g6` stay at their ADR-0339 caps (135) so the late-grade band the gear was
tuned against is held fixed; a cell that breaks that band is reported as such.

Pass criteria are fixed BEFORE the run (they are printed with the table):

    1. MID        T6 gear no longer saturates the middle: g3 <= 95 and g4 <= 90
    2. HELPS      T6 >= bare at every grade (gear must not become a penalty)
    3. MONOTONE   T6 >= T4 >= T2 >= T1 at g3/g4 (better gear still means more)
    4. LATE       T6 g5/g6 stay inside ADR-0328's 65/70 band (+-8pp)
    5. BARE       the bare mission row moves <= 3pp (ADR-0229 drift policy)
    6. ORDER      geared campaign g3 >= g4 (ADR-0229 monotonicity)

Convention follows `decision_grid.py` / `tune_curve.py`: production code carries
the values and the probe carries no override hook. The script edits the source
between cells, restores it in a `finally`, and refuses to start on a dirty file.

    python3 scripts/mid_grade_grid.py --dry-run
    python3 scripts/mid_grade_grid.py --csv ../docs/design/mid-grade-2026-11-26/grid.csv
"""
from __future__ import annotations

import argparse
import itertools
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCALING = ROOT / "src" / "core" / "combat" / "ice_scaling.ts"
GRADES = (1, 2, 3, 4, 5, 6)

HP_RE = re.compile(r"const ENCOUNTER_HP_BY_GRADE: ReadonlyArray<number> = \[([^\]]*)\];")
DMG_RE = re.compile(
    r"const ENCOUNTER_DMG_BONUS_PCT_BY_GRADE: ReadonlyArray<number> = \[([^\]]*)\];"
)

HP_PROFILES: tuple[tuple[str, tuple[int, int]], ...] = (
    ("H0 95/125", (95, 125)),
    ("H1 115/135", (115, 135)),
    ("H2 135/135", (135, 135)),
)
DMG_PROFILES: tuple[tuple[str, tuple[int, int]], ...] = (
    ("D0 -32/0", (-32, 0)),
    ("D1 -8/10", (-8, 10)),
    ("D2 -20/20", (-20, 20)),
    ("D3 0/40", (0, 40)),
)

# Thresholds fixed before the run (see module docstring).
MID_G3_MAX = 95.0
MID_G4_MAX = 90.0
LATE_BAND = (57.0, 78.0)  # ADR-0328: 65/70, +-8pp
BARE_DRIFT_MAX = 3.0


def read_array(regex: re.Pattern[str]) -> list[int]:
    text = SCALING.read_text()
    match = regex.search(text)
    if match is None:
        sys.exit(f"cannot find the constant in {SCALING}")
    return [int(x) for x in re.findall(r"-?\d+", match.group(1))]


def write_arrays(hp: list[int], dmg: list[int]) -> None:
    text = SCALING.read_text()
    text = HP_RE.sub(
        "const ENCOUNTER_HP_BY_GRADE: ReadonlyArray<number> = ["
        + ", ".join(str(x) for x in hp)
        + "];",
        text,
    )
    text = DMG_RE.sub(
        "const ENCOUNTER_DMG_BONUS_PCT_BY_GRADE: ReadonlyArray<number> = ["
        + ", ".join(str(x) for x in dmg)
        + "];",
        text,
    )
    SCALING.write_text(text)


def run(args: list[str]) -> str:
    result = subprocess.run(args, cwd=ROOT, capture_output=True, text=True, check=False)
    if result.returncode != 0:
        sys.stderr.write(result.stdout[-2000:])
        sys.stderr.write(result.stderr[-2000:])
        sys.exit(f"probe failed: {' '.join(args)}")
    return result.stdout


def parse_survival(out: str) -> dict[int, float]:
    rates: dict[int, float] = {}
    row = re.compile(r"^\s+(\d)\s+\d+\s+\d+\s+\d+\s+([\d.]+)%", re.MULTILINE)
    for grade, rate in row.findall(out):
        rates[int(grade)] = float(rate)
    if not rates:
        sys.exit("could not parse mission_survival output")
    return rates


def parse_campaign(out: str) -> dict[int, float]:
    block = out.split("by start grade (contract completion)")[-1]
    rates: dict[int, float] = {}
    row = re.compile(r"^\s+(\d)\s+\d+\s+\d+\s+([\d.]+)%", re.MULTILINE)
    for grade, rate in row.findall(block):
        rates[int(grade)] = float(rate)
    if not rates:
        sys.exit("could not parse campaign_survival output")
    return rates


def gear_mission() -> dict[str, list[float]]:
    data = json.loads(run(["npx", "tsx", "scripts/gear_curve_probe.ts", "--json"]))
    return {cell["set"]: cell["completionPct"] for cell in data["mission"]}


def gear_row(prefix: str, sets: dict[str, list[float]]) -> list[float]:
    for name, row in sets.items():
        if name.startswith(prefix):
            return row
    sys.exit(f"gear set not found: {prefix}")


def fmt(values: list[float]) -> str:
    return " ".join(f"{v:5.1f}" for v in values)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--survival-seeds", type=int, default=64)
    parser.add_argument("--campaign-seeds", type=int, default=20)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--csv", default="")
    parser.add_argument("--only", default="", help="run cells whose label contains this")
    parser.add_argument(
        "--frontier",
        action="store_true",
        help="damage-only sweep: hold HP at the current caps and push g3/g4 ICE "
        "auto-attack damage far past the 12-cell grid, to find where T6 finally breaks",
    )
    args = parser.parse_args()

    original = SCALING.read_text()
    base_hp = read_array(HP_RE)
    base_dmg = read_array(DMG_RE)
    if len(base_hp) != 6 or len(base_dmg) != 6:
        sys.exit(f"expected 6 grades, got hp={base_hp} dmg={base_dmg}")

    dirty = subprocess.run(["git", "diff", "--quiet", "--", str(SCALING)], cwd=ROOT, check=False)
    if dirty.returncode != 0:
        sys.exit(f"{SCALING} has uncommitted edits — commit or stash before a sweep")

    cells = list(itertools.product(HP_PROFILES, DMG_PROFILES))
    if args.frontier:
        # Hold HP at the shipped caps (the first profile is the current row) and
        # push damage only. The 12-cell grid topped out at g4 +40%, which moved
        # the bare row 29pp but T6 by 0.16pp, so the useful question is how much
        # further the knob has to travel before gear stops absorbing it.
        frontier = (
            ("D0 -32/0 (current)", (-32, 0)),
            ("D1 0/100", (0, 100)),
            ("D2 100/300", (100, 300)),
            ("D3 300/600", (300, 600)),
            ("D4 600/1000", (600, 1000)),
            ("D5 1000/1500", (1000, 1500)),
        )
        cells = [(HP_PROFILES[0], d) for d in frontier]
    if args.only:
        cells = [c for c in cells if args.only in c[0][0] or args.only in c[1][0]]
        if not cells:
            sys.exit(f"no cell matching {args.only!r}")

    print("mid-grade grid — T6 on g3/g4; g5/g6 caps held at their ADR-0339 values")
    print(f"base hp={base_hp} dmg={base_dmg}")
    print(
        "criteria: MID T6g3<={:.0f} & T6g4<={:.0f} | HELPS T6>=bare | MONOTONE T6>=T4>=T2>=T1 | "
        "LATE T6 g5/g6 in {:g}-{:g} | BARE drift<={:.0f}pp | ORDER campT6 g3>=g4".format(
            MID_G3_MAX, MID_G4_MAX, *LATE_BAND, BARE_DRIFT_MAX
        )
    )
    if args.dry_run:
        for (hlabel, (c3, c4)), (dlabel, (d3, d4)) in cells:
            hp = [*base_hp[:2], c3, c4, base_hp[4], base_hp[5]]
            dmg = [*base_dmg[:2], d3, d4, base_dmg[4], base_dmg[5]]
            print(f"  {hlabel:11s} x {dlabel:9s} -> hp={hp} dmg={dmg}")
        return

    bare_baseline = {1: 100.0, 2: 100.0, 3: 83.38, 4: 76.25, 5: 10.42, 6: 18.75}
    rows: list[dict[str, object]] = []
    try:
        for (hlabel, (c3, c4)), (dlabel, (d3, d4)) in cells:
            hp = [*base_hp[:2], c3, c4, base_hp[4], base_hp[5]]
            dmg = [*base_dmg[:2], d3, d4, base_dmg[4], base_dmg[5]]
            write_arrays(hp, dmg)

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
            camp_bare = parse_campaign(
                run(["npx", "tsx", "scripts/campaign_survival.ts", "--seeds", str(args.campaign_seeds)])
            )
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

            t1, t2, t4, t6 = (gear_row(p, gear) for p in ("T1", "T2", "T4", "T6"))
            drift = max(abs(bare[g] - bare_baseline[g]) for g in GRADES)
            checks = {
                "MID": t6[2] <= MID_G3_MAX and t6[3] <= MID_G4_MAX,
                "HELPS": all(t6[i] >= bare[i + 1] - 1.0 for i in range(6)),
                "MONOTONE": all(
                    t6[i] >= t4[i] - 0.5 and t4[i] >= t2[i] - 0.5 and t2[i] >= t1[i] - 0.5
                    for i in (2, 3)
                ),
                "LATE": LATE_BAND[0] <= t6[4] <= LATE_BAND[1] and LATE_BAND[0] <= t6[5] <= LATE_BAND[1],
                "BARE": drift <= BARE_DRIFT_MAX,
                "ORDER": camp_gear[3] >= camp_gear[4],
            }
            rows.append(
                {
                    "cell": f"{hlabel} x {dlabel}",
                    "hp": hp,
                    "dmg": dmg,
                    "bare": [bare[g] for g in GRADES],
                    "t2": t2,
                    "t4": t4,
                    "t6": t6,
                    "camp_bare": [camp_bare[g] for g in GRADES],
                    "camp_gear": [camp_gear[g] for g in GRADES],
                    "checks": checks,
                }
            )
            flags = " ".join(k if v else f"!{k}" for k, v in checks.items())
            print(f"\n{hlabel} x {dlabel}")
            print(f"  bare  {fmt([bare[g] for g in GRADES])}   (drift {drift:.1f}pp)")
            print(f"  T2    {fmt(t2)}")
            print(f"  T4    {fmt(t4)}")
            print(f"  T6    {fmt(t6)}")
            print(f"  camp  bare {fmt([camp_bare[g] for g in GRADES])} | T6 {fmt([camp_gear[g] for g in GRADES])}")
            print(f"  {flags}", flush=True)
    finally:
        SCALING.write_text(original)
        print(f"\nsource restored: {'yes' if SCALING.read_text() == original else 'NO — CHECK THE FILE'}")

    # Summary: which cells pass every criterion.
    allpass = [r for r in rows if all(r["checks"].values())]  # type: ignore[union-attr]
    print("\n=== summary ===")
    for r in rows:
        checks = r["checks"]  # type: ignore[assignment]
        failed = [k for k, v in checks.items() if not v]  # type: ignore[union-attr]
        mark = "PASS" if not failed else "fail: " + ",".join(failed)
        print(f"  {r['cell']:24s} T6 g3/g4 = {r['t6'][2]:5.1f}/{r['t6'][3]:5.1f}   {mark}")
    print(f"\nall-criteria cells: {len(allpass)}/{len(rows)}")

    if args.csv:
        out = Path(args.csv)
        out.parent.mkdir(parents=True, exist_ok=True)
        with out.open("w") as fh:
            fh.write("cell,hp_g3,hp_g4,dmg_g3,dmg_g4,")
            fh.write(",".join(f"bare_g{g}" for g in GRADES) + ",")
            fh.write(",".join(f"t6_g{g}" for g in GRADES) + ",")
            fh.write(",".join(f"campT6_g{g}" for g in GRADES) + ",")
            fh.write(",".join(f"{k.lower()}_ok" for k in rows[0]["checks"]) + "\n")  # type: ignore[union-attr]
            for r in rows:
                checks = r["checks"]  # type: ignore[assignment]
                fh.write(
                    f'"{r["cell"]}",{r["hp"][2]},{r["hp"][3]},{r["dmg"][2]},{r["dmg"][3]},'
                    + ",".join(f"{v:.2f}" for v in r["bare"])  # type: ignore[union-attr]
                    + ","
                    + ",".join(f"{v:.2f}" for v in r["t6"])  # type: ignore[union-attr]
                    + ","
                    + ",".join(f"{v:.2f}" for v in r["camp_gear"])  # type: ignore[union-attr]
                    + ","
                    + ",".join("1" if v else "0" for v in checks.values())  # type: ignore[union-attr]
                    + "\n"
                )
        print(f"csv: {out}")


if __name__ == "__main__":
    main()
