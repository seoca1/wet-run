/** External gamer bridge — a gym-shaped mouth over the real build (ADR-0371).
 *
 * The gamer plays the game the way a person does: a real browser, real key
 * events, no reducer calls. `reset(seed)` boots a fresh profile with a seeded
 * `Math.random` (the game draws its combat dice from the page, so seeding it is
 * what makes a seed reproducible — see `e2e/soak_playthrough.spec.ts`).
 * `observe()` reads the semantic projection, and `step(keys)` presses actual
 * keys and measures the round trip.
 *
 * The preview server is pinned to **port 5197** (`--strictPort`). It refuses to
 * start if the port is taken (so two gamer sessions cannot silently share one
 * server) and is always torn down by `close()`.
 */
import { chromium, type Browser, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { projectObservation, type Observation, type ViewportSpec } from "./projection";
import { viewerInitSource } from "./viewer";

export const GAMER_PORT = 5197;
export const GAMER_BASE_URL = `http://127.0.0.1:${GAMER_PORT}`;

/** Is something already listening on `port`? */
export async function isPortInUse(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = createServer();
    probe.once("error", () => resolve(true));
    probe.once("listening", () => probe.close(() => resolve(false)));
    probe.listen(port, "127.0.0.1");
  });
}

async function waitForServer(url: string, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { method: "HEAD" });
      if (res.ok || res.status === 404) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`gamer: preview server at ${url} did not come up in ${timeoutMs}ms`);
}

/** Start `vite preview` on the gamer port. Fails fast if the port is busy so a
 *  stale server never gets mistaken for ours. Caller must `stopPreview`. */
export async function startPreview(cwd: string, port = GAMER_PORT): Promise<ChildProcess> {
  if (await isPortInUse(port)) {
    throw new Error(
      `gamer: port ${port} is already in use — refusing to start (another preview?)`,
    );
  }
  const child = spawn(
    "npx",
    ["vite", "preview", "--port", String(port), "--strictPort", "--host", "127.0.0.1"],
    { cwd, stdio: "ignore" },
  );
  await waitForServer(`http://127.0.0.1:${port}`);
  return child;
}

/** Stop the preview server and wait for it to actually exit. */
export async function stopPreview(child: ChildProcess | null): Promise<void> {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const done = new Promise<void>((resolve) => child.once("exit", () => resolve()));
  child.kill("SIGTERM");
  await Promise.race([done, new Promise((r) => setTimeout(r, 4000))]);
  if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
}

/** The seeded `Math.random` init source, as a string (inlines the seed).
 *
 *  A string, not a function: the runner is transpiled with `keepNames`, and a
 *  serialized function carries esbuild's `__name(...)` wrapper, which is not
 *  defined in the page. Same reason as `viewerInitSource`. */
function seedInitSource(seed: number): string {
  return `(() => {
    const install = (s) => {
      let a = s >>> 0;
      Math.random = () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    };
    install(${seed});
    window.__seedMathRandom = install;
  })();`;
}

/** A running mouth on the build. One page, sequential steps. */
export class GamerBridge {
  private constructor(
    private readonly browser: Browser,
    private readonly page: Page,
    readonly viewport: ViewportSpec,
  ) {}

  static async open(
    viewport: ViewportSpec,
    headless = true,
    options: { viewer?: boolean } = {},
  ): Promise<GamerBridge> {
    const browser = await chromium.launch({ headless });
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      isMobile: viewport.name === "portrait-touch",
      hasTouch: viewport.name === "portrait-touch",
    });
    const page = await context.newPage();
    // The observer overlay is a DOM layer on top of the canvas only; it never
    // touches game state or input. Injected per navigation, so a reload keeps it.
    if (options.viewer) await page.addInitScript({ content: viewerInitSource() });
    return new GamerBridge(browser, page, viewport);
  }

  /** Update the `--headed` observer overlay. No-op if it was not injected. */
  async setViewer(text: string): Promise<void> {
    await this.page.evaluate((t: string) => {
      (window as unknown as { __gamerViewer?: { set(s: string): void } }).__gamerViewer?.set(t);
    }, text);
  }

  /** Boot a fresh profile with this seed's dice, and return the first frame.
   *  A fresh profile with the tutorial pre-marked boots to the title menu. */
  async reset(seed: number): Promise<Observation> {
    await this.page.addInitScript({ content: seedInitSource(seed) });
    await this.page.goto(GAMER_BASE_URL);
    await this.page.evaluate(() => {
      // A fresh profile: drop EVERY wetrun key, including the run save slot
      // (`wetrun_mvp_save_v1_slot_*`) — otherwise a reload resumes the previous
      // run's autosave and the "new run" is not new.
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const k = localStorage.key(i);
        if (k !== null && k.startsWith("wetrun")) keys.push(k);
      }
      for (const k of keys) localStorage.removeItem(k);
      localStorage.setItem("wetrun_tutorial_completed", "true");
    });
    await this.page.reload();
    await this.page.waitForLoadState("networkidle");
    await this.page.evaluate((s: number) => {
      (window as unknown as { __seedMathRandom?: (n: number) => void }).__seedMathRandom?.(s);
    }, seed);
    return this.observe();
  }

  async observe(): Promise<Observation> {
    return this.page.evaluate(projectObservation);
  }

  /** Press real keys, then read the frame they produced. `latencyMs` is the
   *  wall-clock round trip for the whole step (press + settle + observe). */
  async step(keys: readonly string[]): Promise<{ after: Observation; latencyMs: number }> {
    const t0 = Date.now();
    for (const key of keys) {
      await this.page.keyboard.press(key);
    }
    // Let the game's keydown handler + redraw settle before reading state.
    await this.page.waitForTimeout(40);
    const after = await this.observe();
    return { after, latencyMs: Date.now() - t0 };
  }

  async close(): Promise<void> {
    await this.browser.close();
  }
}
