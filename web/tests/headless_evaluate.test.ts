/** Headless reducer evaluator (P1, 2026-12-10).
 *
 * Guards: the evaluator's run reproduces the P0 run-level golden, the headless
 * observation maps a `GameState` onto the gamer's `Observation`, and a sweep is
 * deterministic. It reuses the gamer's analyze, so the metrics are the gamer's.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CASES, ICE, MISSIONS, PROGRAMS, caseGrade, signatureOf } from "../scripts/headless/cases";
import { closestMission, runMission, sprawlMissions, sweep } from "../scripts/headless/evaluate";
import { actionLabel, observeHeadless } from "../scripts/headless/observe";
import { initialRunState } from "../scripts/play_policy";
import { missionGradeOf } from "../src/core/combat/ice_scaling";
import type { GameState } from "../src/core/types";

const WEB_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));
const GOLDEN = JSON.parse(
  readFileSync(resolve(WEB_ROOT, "scripts/headless/playrun.golden.json"), "utf8"),
) as Record<string, string>;

describe("headless evaluator (P1)", () => {
  it("the evaluator reproduces the P0 run-level golden (regression guard)", () => {
    for (const c of CASES) {
      const out = runMission(MISSIONS[c.missionId]!, c.seed, {
        card: c.card,
        route: c.route,
        loot: c.loot,
      });
      expect(out, c.id).not.toBeNull();
      expect(signatureOf(out!.final), c.id).toBe(GOLDEN[c.id]);
    }
  });

  it("maps the reducer state onto the gamer's observation schema", () => {
    const mission = MISSIONS[CASES[0]!.missionId]!;
    const state = initialRunState(mission, ICE, PROGRAMS, "novice", "opening") as GameState;
    const obs = observeHeadless(state);
    expect(obs.screen).toBe("run");
    expect(obs.dungeon).toBeNull();
    expect(obs.state).not.toBeNull();
    expect(obs.state!.runPhase).toBe("matrix");
    expect(obs.state!.missionId).toBe(mission.id);
    expect(obs.state!.grade).toBe(missionGradeOf(mission));
    expect(obs.state!.nodes.length).toBeGreaterThan(0);
  });

  it("labels reducer actions as the schema's keys", () => {
    expect(actionLabel({ type: "confirm" })).toBe("confirm");
    expect(actionLabel({ type: "move_south" })).toBe("move_south");
    expect(actionLabel({ type: "use_program", programId: "probe" })).toBe("use_program:probe");
    expect(actionLabel({ type: "select_program", handIndex: 4 })).toBe("select_program:4");
  });

  it("picks the mission closest to the requested grade (sprawl list)", () => {
    const missions = sprawlMissions();
    for (const g of [1, 3, 6]) {
      const m = closestMission(missions, g);
      expect(((m as { source_universe?: string }).source_universe ?? "sprawl")).toBe("sprawl");
      // The closest mission's grade is never further than any other's.
      for (const other of missions) {
        expect(Math.abs(missionGradeOf(m) - g)).toBeLessThanOrEqual(
          Math.abs(missionGradeOf(other) - g),
        );
      }
    }
  });

  it("a sweep is deterministic (same config → same rows)", () => {
    const cfg = {
      runsPerGrade: 3,
      seedBase: 20_261_206,
      grades: [1, 3],
      policies: { card: "first" as const, route: "long" as const, loot: "value" as const },
    };
    const a = sweep(cfg, resolve(WEB_ROOT, "test-results", "hl-det-a.jsonl"));
    const b = sweep(cfg, resolve(WEB_ROOT, "test-results", "hl-det-b.jsonl"));
    expect(JSON.stringify(a.rows)).toBe(JSON.stringify(b.rows));
    expect(a.runs).toBe(6);
    expect(caseGrade(CASES[0]!)).toBeGreaterThanOrEqual(1);
  });
});
