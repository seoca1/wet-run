/** The external gamer entry point (ADR-0371) — `npm run gamer`.
 *
 * Scenario "new run → first dungeon → contract end": for N seeds it boots a
 * fresh profile, plays it with real input (the adaptive brain), logs every step
 * as JSONL, then analyzes the session. Everything lands under
 * `web/test-results/gamer/` (gitignored). Port 5197, always torn down.
 *
 * `--input touch` drives the on-screen controls on a portrait viewport
 * (ADR-0373); `--equivalence` runs the desktop/keyboard and portrait/touch
 * sessions and reports where the two input paths disagree.
 *
 * Not a gate: it never runs inside `wet_run_verify.py`. It is a measuring stick.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { GAMER_BASE_URL, GamerBridge, startPreview, stopPreview } from "./bridge";
import { DESKTOP, PORTRAIT, parseArgs, type GamerArgs, type GradeSpec } from "./args";
import { Brain, STALL_THRESHOLD, type PlayBrain, type PolicyState } from "./brain";
import {
  LlmBrain,
  openRouterAsk,
  replayFrom,
  type LlmCallLogEntry,
} from "./llm_brain";
import { createFileLogger, type InputKind, type RunResult } from "./log";
import { changed } from "./stall";
import { contextKey, type Observation, type ViewportSpec } from "./projection";
import { viewerText } from "./viewer";
import {
  analyzeFile,
  baselineDoc,
  compareBaseline,
  compareSessions,
  gradeMatrix,
  gradeMatrixCsv,
  renderComparison,
  renderCsvs,
  renderEquivalence,
  renderGradeMatrix,
  renderMarkdown,
  type BaselineDoc,
} from "./analyze";

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Where a run ended, from the last frame it produced. */
function runResult(obs: Observation, finalStallStreak: number): RunResult {
  const st = obs.state;
  if (st?.runPhase === "dead") return "death";
  // The ending screen hands off to `between_contract` on the next key; the run
  // is over once that screen is shown (a full contract finished).
  if (obs.screen === "between_contract") return "clear";
  if (st?.runPhase === "ending") return "clear";
  // A live run whose keys stopped moving anything is a soft-lock (e.g. the
  // title showing while a run is still loaded and ignoring input).
  if (finalStallStreak >= STALL_THRESHOLD) return st !== null ? "softlock" : "stall";
  return "timeout";
}

function loadPolicyState(file: string): PolicyState | undefined {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as PolicyState;
  } catch {
    return undefined;
  }
}

/** The recorded LLM call log as replay entries (`--llm-replay`). */
function readLlmCallLog(file: string): LlmCallLogEntry[] {
  try {
    return readFileSync(file, "utf8")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l !== "")
      .map((l) => JSON.parse(l) as LlmCallLogEntry);
  } catch {
    return [];
  }
}

/** The brain for one run (ADR-0376). Defaults to the heuristic; `llm` needs a key
 *  (checked once at startup) and may replay a recorded call log. */
function makeBrain(
  args: GamerArgs,
  policyPath: string,
  run: SessionRun,
  repoRoot: string,
): PlayBrain {
  const gradeOpt = run.grade === null ? undefined : { targetGrade: run.grade };
  if (args.brain !== "llm") {
    return new Brain(loadPolicyState(policyPath), {
      ...gradeOpt,
      lootPolicy: args.lootPolicy,
      touch: args.inputKind === "touch",
      noDive: args.noDive,
      noCrawl: args.noCrawl,
    });
  }
  const key = process.env.OPENROUTER_API_KEY ?? "";
  const replay =
    args.llmReplay !== undefined
      ? replayFrom(readLlmCallLog(resolve(repoRoot, args.llmReplay)))
      : undefined;
  return new LlmBrain({
    model: args.llmModel,
    maxCalls: args.llmMaxCalls,
    promptVariant: args.llmPrompt,
    // `--llm-fake` is a test-only client: no network, no key use. The reply is
    // `WETRUN_LLM_FAKE` (default "Enter") so the invalid-response path can be
    // exercised too (set it to a non-key). 2026-12-11 free verification.
    ask: args.llmFake
      ? () => Promise.resolve(process.env.WETRUN_LLM_FAKE ?? "Enter")
      : (prompt) => openRouterAsk(args.llmModel, key, prompt),
    replay,
  });
}

/** One run in a session: a seed, and the grade the brain is pinned to (ADR-0374)
 *  or null for the default (lowest). */
interface SessionRun {
  readonly id: string;
  readonly seed: number;
  readonly grade: number | null;
}

interface SessionOptions {
  readonly viewport: ViewportSpec;
  readonly kind: InputKind;
  readonly logPath: string;
  readonly policyPath: string;
  readonly runs: readonly SessionRun[];
  readonly repoRoot: string;
}

/** Totals an `--brain llm` session produced, for the report + the replay log. */
interface LlmTotals {
  calls: number;
  fallbacks: number;
  transcript: LlmCallLogEntry[];
}

/** The distinct mission grades in the sprawl catalog (ADR-0374). */
function sprawlGrades(webRoot: string): number[] {
  try {
    const raw = JSON.parse(readFileSync(resolve(webRoot, "src/data/missions.json"), "utf8")) as
      | Array<Record<string, unknown>>
      | Record<string, unknown>;
    // The catalog is a `id -> mission` map; older fixtures used an array.
    const list: Array<Record<string, unknown>> = Array.isArray(raw)
      ? raw
      : Object.values(raw).filter((v): v is Record<string, unknown> => typeof v === "object" && v !== null);
    const set = new Set<number>();
    for (const m of list) {
      if ((m.source_universe ?? "sprawl") !== "sprawl") continue;
      const g = (m.grade_max ?? m.grade) as unknown;
      if (typeof g === "number" && Number.isFinite(g)) set.add(g);
    }
    return [...set].sort((a, b) => a - b);
  } catch {
    return [1, 2, 3, 4, 5];
  }
}

/** Resolve `low|mid|high|N` against the available grades. The brain picks the
 *  closest row, so an out-of-band N is fine. */
function resolveGradeSpec(spec: GradeSpec, grades: readonly number[]): number {
  if (typeof spec === "number") return spec;
  if (grades.length === 0) return 1;
  if (spec === "low") return grades[0] as number;
  if (spec === "high") return grades[grades.length - 1] as number;
  return grades[Math.floor((grades.length - 1) / 2)] as number;
}

/** One session: each run in `runs`, on a given viewport + input path. */
async function runSession(
  bridge: GamerBridge,
  args: GamerArgs,
  opts: SessionOptions,
): Promise<LlmTotals> {
  const llm: LlmTotals = { calls: 0, fallbacks: 0, transcript: [] };
  const logger = createFileLogger(opts.logPath);
  try {
    for (const run of opts.runs) {
      const { seed, id: runId } = run;
      const brain = makeBrain(args, opts.policyPath, run, opts.repoRoot);
      logger.start({
        run_id: runId,
        seed,
        viewport: opts.viewport,
        scenario: "new_run_to_first_dungeon",
        started_at: new Date().toISOString(),
        grade: run.grade ?? undefined,
      });
      const t0 = Date.now();

      let obs = await bridge.reset(seed);
      const milestones: Record<string, number> = {};
      const note = (o: Observation, step: number): void => {
        if (!(o.screen in milestones)) milestones[o.screen] = step;
        if (o.state && !(o.state.runPhase in milestones)) milestones[o.state.runPhase] = step;
      };
      note(obs, 0);

      // `--headed` observer overlay (ADR-0371): a DOM layer on top of the canvas.
      const showViewer = async (
        o: Observation,
        shownStep: number,
        keys: readonly string[],
        stall: number,
        reason: string,
      ): Promise<void> => {
        if (args.headless) return;
        await bridge.setViewer(
          viewerText({
            seed,
            step: shownStep,
            keys,
            screen: o.screen,
            phase:
              o.screen === "dungeon" || o.state === null
                ? null
                : `${o.state.runPhase}/${o.state.phase}`,
            stall,
            reason,
          }),
        );
      };
      await showViewer(obs, 0, [], 0, "boot");

      let stallStreak = 0;
      let step = 0;
      for (; step < args.maxSteps; step += 1) {
        const decision = await brain.choose(obs, stallStreak);
        const { after, latencyMs } = await bridge.step(decision.keys, opts.kind);
        const didChange = changed(obs, after);
        const anomalies: string[] = [];
        if (!didChange) anomalies.push("no_change");
        if (latencyMs > 500) anomalies.push("slow_step");
        logger.step({
          run_id: runId,
          seed,
          step,
          viewport: opts.viewport,
          input: { keys: decision.keys, kind: opts.kind },
          before: obs,
          after,
          choice: { reason: decision.reason, source: decision.source },
          semantic_change: didChange,
          latency_ms: latencyMs,
          anomalies,
        });
        brain.record(obs, decision.keys, didChange);
        stallStreak = didChange ? 0 : stallStreak + 1;
        obs = after;
        note(obs, step + 1);
        await showViewer(obs, step + 1, decision.keys, stallStreak, decision.reason);
        if (args.delayMs > 0) await sleep(args.delayMs);
        const st = obs.state;
        if (st?.runPhase === "dead") break;
        // The ending screen does not end the run by itself: one more key shows
        // `between_contract`. Walk it, then stop — the run really is over.
        if (obs.screen === "between_contract") break;
        // Back at the title mid-loop means the run is over (death → menu, etc.).
        if (obs.state === null && obs.screen === "menu" && step > 2) break;
        // Do not burn the whole budget on a frozen screen: the brain tried to
        // escape for a full stall window already.
        if (stallStreak >= STALL_THRESHOLD * 2) break;
      }

      const result = runResult(obs, stallStreak);
      logger.summary({
        run_id: runId,
        seed,
        viewport: opts.viewport,
        result,
        steps: step + 1,
        duration_ms: Date.now() - t0,
        final_screen: obs.screen,
        final_context: contextKey(obs),
        milestones,
      });
      if (brain instanceof Brain) {
        writeFileSync(opts.policyPath, JSON.stringify(brain.toState(), null, 2), "utf8");
      } else if (brain instanceof LlmBrain) {
        const s = brain.stats();
        llm.calls += s.calls;
        llm.fallbacks += s.fallbacks;
        llm.transcript.push(...brain.transcript());
        process.stdout.write(`gamer: llm calls=${s.calls} fallbacks=${s.fallbacks}\n`);
      }
      process.stdout.write(
        `gamer: ${opts.viewport.name}/${opts.kind} ${runId} seed=${seed} ${result} steps=${step + 1} final=${contextKey(obs)}\n`,
      );
    }
  } finally {
    logger.close();
  }
  return llm;
}

async function withBridge<T>(
  viewport: ViewportSpec,
  args: GamerArgs,
  fn: (bridge: GamerBridge) => Promise<T>,
): Promise<T> {
  const bridge = await GamerBridge.open(viewport, args.headless, { viewer: !args.headless });
  try {
    return await fn(bridge);
  } finally {
    await bridge.close();
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  // ADR-0376: an llm run without a key is refused, not silently down-graded.
  if (args.brain === "llm" && (process.env.OPENROUTER_API_KEY ?? "") === "") {
    throw new Error(
      "gamer: --brain llm needs OPENROUTER_API_KEY (refusing to run; no silent fallback)",
    );
  }
  const webRoot = process.cwd();
  const repoRoot = resolve(webRoot, "..");
  const outDir = resolve(webRoot, args.outDir);
  mkdirSync(outDir, { recursive: true });

  const grades = sprawlGrades(webRoot);
  const resolvedGrade = args.gradeSpec === undefined ? null : resolveGradeSpec(args.gradeSpec, grades);
  const seeds = Array.from({ length: args.runs }, (_, i) => args.seedBase + i);
  const defaultRuns: SessionRun[] = seeds.map((seed, i) => ({
    id: `run-${i}`,
    seed,
    grade: resolvedGrade,
  }));

  if (args.build) {
    process.stdout.write("gamer: building…\n");
    const build = spawnSync("npm", ["run", "build"], { cwd: webRoot, stdio: "inherit" });
    if (build.status !== 0) throw new Error(`gamer: build failed (status ${build.status})`);
  }

  process.stdout.write(`gamer: preview on ${GAMER_BASE_URL}\n`);
  const preview = await startPreview(webRoot);
  let fatal: unknown = null;
  try {
    if (args.gradeMatrix) {
      // Grade x seed. The brain is pinned to each grade in turn; the seeds are
      // the same for every grade so a difference is the grade, not the dice.
      const matrixGrades = args.grades ?? grades;
      const matrixRuns: SessionRun[] = matrixGrades.flatMap((g) =>
        seeds.map((seed) => ({ id: `g${g}-s${seed}`, seed, grade: g })),
      );
      const logPath = resolve(outDir, "grade_matrix.jsonl");
      await withBridge(args.viewport, args, (b) =>
        runSession(b, args, {
          viewport: args.viewport,
          kind: args.inputKind,
          logPath,
          policyPath: resolve(outDir, "policy_state.json"),
          runs: matrixRuns,
          repoRoot,
        }),
      );
      const analysis = analyzeFile(logPath);
      const rows = gradeMatrix(analysis);
      const meta =
        `viewport=${args.viewport.name} · input=${args.inputKind} · runs/grade=${args.runs} · ` +
        `loot=${args.lootPolicy} · ` +
        `seeds=${seeds[0]}..${seeds[seeds.length - 1] ?? seeds[0]} · grades=[${matrixGrades.join(",")}] · ` +
        `plausible-player policy, NOT an optimal-play metric`;
      let md = renderGradeMatrix(rows, meta);
      if (args.compare !== undefined) {
        try {
          const base = JSON.parse(
            readFileSync(resolve(repoRoot, args.compare), "utf8"),
          ) as BaselineDoc;
          md += renderComparison(compareBaseline(rows, base));
        } catch (err) {
          process.stderr.write(`gamer: baseline ${args.compare} unreadable: ${String(err)}\n`);
        }
      }
      writeFileSync(resolve(outDir, "grade_matrix.md"), md, "utf8");
      writeFileSync(resolve(outDir, "grade_matrix.csv"), gradeMatrixCsv(rows), "utf8");
      if (args.writeBaseline !== undefined) {
        writeFileSync(
          resolve(repoRoot, args.writeBaseline),
          `${JSON.stringify(baselineDoc(rows, seeds), null, 2)}\n`,
          "utf8",
        );
        process.stdout.write(`gamer: baseline → ${args.writeBaseline}\n`);
      }
      process.stdout.write(`gamer: grade matrix → ${resolve(outDir, "grade_matrix.md")}\n`);
    } else if (args.equivalence) {
      // Same scenario, same seeds, two input paths.
      const keyLog = resolve(outDir, "session-key.jsonl");
      const touchLog = resolve(outDir, "session-touch.jsonl");
      await withBridge(DESKTOP, args, (b) =>
        runSession(b, args, {
          viewport: DESKTOP,
          kind: "key",
          logPath: keyLog,
          policyPath: resolve(outDir, "policy-key.json"),
          runs: defaultRuns,
          repoRoot,
        }),
      );
      await withBridge(PORTRAIT, args, (b) =>
        runSession(b, args, {
          viewport: PORTRAIT,
          kind: "touch",
          logPath: touchLog,
          policyPath: resolve(outDir, "policy-touch.json"),
          runs: defaultRuns,
          repoRoot,
        }),
      );
      const keyAnalysis = analyzeFile(keyLog);
      const touchAnalysis = analyzeFile(touchLog);
      const report =
        renderMarkdown(keyAnalysis) +
        "\n---\n\n# Touch session (portrait)\n\n" +
        renderMarkdown(touchAnalysis) +
        renderEquivalence(compareSessions(keyAnalysis, touchAnalysis));
      writeFileSync(resolve(outDir, "report.md"), report, "utf8");
      process.stdout.write(
        `gamer: equivalence report → ${resolve(outDir, "report.md")}\n`,
      );
    } else {
      const logPath = resolve(outDir, "session.jsonl");
      const totals = await withBridge(args.viewport, args, (b) =>
        runSession(b, args, {
          viewport: args.viewport,
          kind: args.inputKind,
          logPath,
          policyPath: resolve(outDir, "policy_state.json"),
          runs: defaultRuns,
          repoRoot,
        }),
      );
      const analysis = analyzeFile(logPath);
      let report = renderMarkdown(analysis);
      if (args.brain === "llm") {
        writeFileSync(
          resolve(outDir, "llm-calls.jsonl"),
          `${totals.transcript.map((e) => JSON.stringify(e)).join("\n")}\n`,
          "utf8",
        );
        const total = totals.calls + totals.fallbacks;
        const pct = total === 0 ? 0 : Math.round((totals.fallbacks / total) * 100);
        report +=
          `\n## LLM brain (ADR-0376)\n\n` +
          `- model: \`${args.llmModel}\`\n` +
          `- calls: **${totals.calls}** · fallbacks: **${totals.fallbacks}** (${pct}%)\n` +
          `- transcript: \`web/test-results/gamer/llm-calls.jsonl\` — replay with ` +
          `\`npm run gamer -- --brain llm --llm-replay web/test-results/gamer/llm-calls.jsonl …\`\n`;
      }
      writeFileSync(resolve(outDir, "report.md"), report, "utf8");
      for (const [name, text] of Object.entries(renderCsvs(analysis))) {
        writeFileSync(resolve(outDir, name), text, "utf8");
      }
      process.stdout.write(
        `gamer: report → ${resolve(outDir, "report.md")} (runs: ${analysis.runs.length})\n`,
      );
    }
  } catch (err) {
    fatal = err;
  } finally {
    await stopPreview(preview);
  }
  if (fatal) throw fatal;
}

main().catch((err: unknown) => {
  process.stderr.write(`gamer: ${err instanceof Error ? err.stack ?? err.message : String(err)}\n`);
  process.exitCode = 1;
});
