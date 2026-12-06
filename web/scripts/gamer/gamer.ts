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
import { DESKTOP, PORTRAIT, parseArgs, type GamerArgs } from "./args";
import { Brain, STALL_THRESHOLD, type PolicyState } from "./brain";
import { createFileLogger, type InputKind, type RunResult } from "./log";
import { changed } from "./stall";
import { contextKey, type Observation, type ViewportSpec } from "./projection";
import { viewerText } from "./viewer";
import {
  analyzeFile,
  compareSessions,
  renderCsvs,
  renderEquivalence,
  renderMarkdown,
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

interface SessionOptions {
  readonly viewport: ViewportSpec;
  readonly kind: InputKind;
  readonly logPath: string;
  readonly policyPath: string;
}

/** One session: N seeds on a given viewport + input path. */
async function runSession(
  bridge: GamerBridge,
  args: GamerArgs,
  opts: SessionOptions,
): Promise<void> {
  const logger = createFileLogger(opts.logPath);
  try {
    for (let i = 0; i < args.runs; i += 1) {
      const seed = args.seedBase + i;
      const runId = `run-${i}`;
      const brain = new Brain(loadPolicyState(opts.policyPath));
      logger.start({
        run_id: runId,
        seed,
        viewport: opts.viewport,
        scenario: "new_run_to_first_dungeon",
        started_at: new Date().toISOString(),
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
        const decision = brain.choose(obs, stallStreak);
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
      writeFileSync(opts.policyPath, JSON.stringify(brain.toState(), null, 2), "utf8");
      process.stdout.write(
        `gamer: ${opts.viewport.name}/${opts.kind} ${runId} seed=${seed} ${result} steps=${step + 1} final=${contextKey(obs)}\n`,
      );
    }
  } finally {
    logger.close();
  }
}

async function withBridge(
  viewport: ViewportSpec,
  args: GamerArgs,
  fn: (bridge: GamerBridge) => Promise<void>,
): Promise<void> {
  const bridge = await GamerBridge.open(viewport, args.headless, { viewer: !args.headless });
  try {
    await fn(bridge);
  } finally {
    await bridge.close();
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

  process.stdout.write(`gamer: preview on ${GAMER_BASE_URL}\n`);
  const preview = await startPreview(webRoot);
  let fatal: unknown = null;
  try {
    if (args.equivalence) {
      // Same scenario, same seeds, two input paths.
      const keyLog = resolve(outDir, "session-key.jsonl");
      const touchLog = resolve(outDir, "session-touch.jsonl");
      await withBridge(DESKTOP, args, (b) =>
        runSession(b, args, {
          viewport: DESKTOP,
          kind: "key",
          logPath: keyLog,
          policyPath: resolve(outDir, "policy-key.json"),
        }),
      );
      await withBridge(PORTRAIT, args, (b) =>
        runSession(b, args, {
          viewport: PORTRAIT,
          kind: "touch",
          logPath: touchLog,
          policyPath: resolve(outDir, "policy-touch.json"),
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
      await withBridge(args.viewport, args, (b) =>
        runSession(b, args, {
          viewport: args.viewport,
          kind: args.inputKind,
          logPath,
          policyPath: resolve(outDir, "policy_state.json"),
        }),
      );
      const analysis = analyzeFile(logPath);
      writeFileSync(resolve(outDir, "report.md"), renderMarkdown(analysis), "utf8");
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
