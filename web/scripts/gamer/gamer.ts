/** The external gamer entry point (ADR-0371) — `npm run gamer`.
 *
 * Scenario "new run → first dungeon": for N seeds it boots a fresh profile,
 * plays it with real key input (the adaptive brain), logs every step as JSONL,
 * then analyzes the session. Everything lands under `web/test-results/gamer/`
 * (gitignored). Port 5197, always torn down.
 *
 * Not a gate: it never runs inside `wet_run_verify.py`. It is a measuring stick.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import {
  GAMER_BASE_URL,
  GamerBridge,
  startPreview,
  stopPreview,
} from "./bridge";
import { Brain, STALL_THRESHOLD, type PolicyState } from "./brain";
import { createFileLogger, type RunResult } from "./log";
import { changed } from "./stall";
import { contextKey, type Observation, type ViewportSpec } from "./projection";
import { analyzeFile, renderCsvs, renderMarkdown } from "./analyze";

interface Args {
  runs: number;
  seedBase: number;
  maxSteps: number;
  viewport: ViewportSpec;
  headless: boolean;
  build: boolean;
  outDir: string;
}

const DESKTOP: ViewportSpec = { name: "desktop", width: 1280, height: 720 };
const PORTRAIT: ViewportSpec = { name: "portrait-touch", width: 393, height: 851 };

function parseArgs(argv: readonly string[]): Args {
  const out: Args = {
    runs: 5,
    seedBase: 20_261_206,
    maxSteps: 400,
    viewport: DESKTOP,
    headless: true,
    build: true,
    outDir: "test-results/gamer",
  };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = (): string => argv[++i] ?? "";
    if (a === "--runs") out.runs = Number(next());
    else if (a === "--seed") out.seedBase = Number(next());
    else if (a === "--max-steps") out.maxSteps = Number(next());
    else if (a === "--viewport") out.viewport = next() === "portrait-touch" ? PORTRAIT : DESKTOP;
    else if (a === "--headed") out.headless = false;
    else if (a === "--no-build") out.build = false;
    else if (a === "--out") out.outDir = next();
  }
  if (!Number.isFinite(out.runs) || out.runs < 1) out.runs = 1;
  return out;
}

/** Where a run ended, from the last frame it produced. */
function runResult(
  obs: Observation,
  steps: number,
  maxSteps: number,
  finalStallStreak: number,
): RunResult {
  const st = obs.state;
  if (st?.runPhase === "dead") return "death";
  if (st?.runPhase === "ending") return "clear";
  // A live run whose keys stopped moving anything is a soft-lock (e.g. the
  // title showing while a run is still loaded and ignoring input).
  if (finalStallStreak >= STALL_THRESHOLD) return st !== null ? "softlock" : "stall";
  if (steps >= maxSteps) return "timeout";
  return "timeout";
}

function loadPolicyState(file: string): PolicyState | undefined {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as PolicyState;
  } catch {
    return undefined;
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const webRoot = process.cwd();
  const outDir = resolve(webRoot, args.outDir);
  mkdirSync(outDir, { recursive: true });

  if (args.build) {
    process.stdout.write("gamer: building…\n");
    const build = spawnSync("npm", ["run", "build"], { cwd: webRoot, stdio: "inherit" });
    if (build.status !== 0) throw new Error(`gamer: build failed (status ${build.status})`);
  }

  const policyPath = resolve(outDir, "policy_state.json");
  const logPath = resolve(outDir, "session.jsonl");
  const logger = createFileLogger(logPath);
  process.stdout.write(`gamer: preview on ${GAMER_BASE_URL} → ${logPath}\n`);

  const preview = await startPreview(webRoot);
  const bridge = await GamerBridge.open(args.viewport, args.headless);
  let fatal: unknown = null;
  try {
    for (let i = 0; i < args.runs; i += 1) {
      const seed = args.seedBase + i;
      const runId = `run-${i}`;
      const brain = new Brain(loadPolicyState(policyPath));
      const startedAt = new Date().toISOString();
      logger.start({
        run_id: runId,
        seed,
        viewport: args.viewport,
        scenario: "new_run_to_first_dungeon",
        started_at: startedAt,
      });
      const t0 = Date.now();

      let obs = await bridge.reset(seed);
      const milestones: Record<string, number> = {};
      const note = (o: Observation, step: number): void => {
        if (!(o.screen in milestones)) milestones[o.screen] = step;
        if (o.state && !(o.state.runPhase in milestones)) milestones[o.state.runPhase] = step;
      };
      note(obs, 0);

      let stallStreak = 0;
      let step = 0;
      for (; step < args.maxSteps; step += 1) {
        const decision = brain.choose(obs, stallStreak);
        const { after, latencyMs } = await bridge.step(decision.keys);
        const didChange = changed(obs, after);
        const anomalies: string[] = [];
        if (!didChange) anomalies.push("no_change");
        if (latencyMs > 500) anomalies.push("slow_step");
        logger.step({
          run_id: runId,
          seed,
          step,
          viewport: args.viewport,
          input: { keys: decision.keys },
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
        const st = obs.state;
        if (st?.runPhase === "ending" || st?.runPhase === "dead") break;
        // Back at the title mid-loop means the run is over (death → menu, etc.).
        if (obs.state === null && obs.screen === "menu" && step > 2) break;
        // Do not burn the whole budget on a frozen screen: the brain tried to
        // escape for a full stall window already.
        if (stallStreak >= STALL_THRESHOLD * 2) break;
      }

      const result = runResult(obs, step + 1, args.maxSteps, stallStreak);
      logger.summary({
        run_id: runId,
        seed,
        viewport: args.viewport,
        result,
        steps: step + 1,
        duration_ms: Date.now() - t0,
        final_screen: obs.screen,
        final_context: contextKey(obs),
        milestones,
      });
      writeFileSync(policyPath, JSON.stringify(brain.toState(), null, 2), "utf8");
      process.stdout.write(
        `gamer: ${runId} seed=${seed} ${result} steps=${step + 1} final=${contextKey(obs)}\n`,
      );
    }
  } catch (err) {
    fatal = err;
  } finally {
    logger.close();
    await bridge.close();
    await stopPreview(preview);
  }

  const analysis = analyzeFile(logPath);
  writeFileSync(resolve(outDir, "report.md"), renderMarkdown(analysis), "utf8");
  for (const [name, text] of Object.entries(renderCsvs(analysis))) {
    writeFileSync(resolve(outDir, name), text, "utf8");
  }
  process.stdout.write(
    `gamer: report → ${resolve(outDir, "report.md")} (runs: ${analysis.runs.length})\n`,
  );
  if (fatal) throw fatal;
}

main().catch((err: unknown) => {
  process.stderr.write(`gamer: ${err instanceof Error ? err.stack ?? err.message : String(err)}\n`);
  process.exitCode = 1;
});
