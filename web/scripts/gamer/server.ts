/** Owns the browser-facing build: build once, serve it on port 5197, clean up.
 *
 * Port discipline is not a nicety here. Other work in this workspace runs e2e
 * against 5195/5196, so the gamer is pinned to **5197** and refuses to start if
 * something already holds it — silently serving from a different port would
 * make two tools fight over one browser target. `--strictPort` makes Vite fail
 * instead of sliding to the next free port.
 *
 * The server is a `vite preview` over a real `vite build`, not a dev server:
 * the gamer is meant to play the same bundle a player gets. Build is skipped
 * with `--skip-build` for a warm loop.
 */
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const GAMER_PORT = 5197;
/** `web/` — this file is `web/scripts/gamer/server.ts`. */
export const WEB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const activeServers = new Set<PreviewServer>();
let signalHandlersInstalled = false;

export interface PreviewServer {
  readonly url: string;
  readonly port: number;
  stop(): Promise<void>;
  /** Synchronous best-effort kill for process-exit handlers. */
  killNow(): void;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Resolves false when anything (another tool, a stale server) holds the port. */
export async function isPortFree(port = GAMER_PORT): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const server = createServer();
    server.once("listening", () => {
      server.close(() => resolve(true));
    });
    server.once("error", () => resolve(false));
    server.listen(port, "127.0.0.1");
  });
}

export async function assertPortFree(port = GAMER_PORT): Promise<void> {
  if (await isPortFree(port)) return;
  throw new Error(
    `port ${port} is already in use. The gamer only uses ${port} (5195/5196 belong to other work); ` +
      `stop the process holding it and retry.`,
  );
}

function viteBin(): string {
  return path.join(WEB_ROOT, "node_modules", ".bin", process.platform === "win32" ? "vite.cmd" : "vite");
}

/** Build the real bundle the preview will serve. */
export function buildBundle(): void {
  execFileSync(viteBin(), ["build"], { cwd: WEB_ROOT, stdio: "inherit" });
}

async function waitForHttp(url: string, child: ChildProcess, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError = "no response yet";
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`vite preview exited before serving (code ${child.exitCode})`);
    }
    try {
      const response = await fetch(url, { method: "GET" });
      if (response.ok) return;
      lastError = `HTTP ${response.status}`;
    } catch (exc) {
      lastError = exc instanceof Error ? exc.message : String(exc);
    }
    await delay(200);
  }
  throw new Error(`vite preview did not answer on ${url} within ${timeoutMs}ms (${lastError})`);
}

function installSignalHandlers(): void {
  if (signalHandlersInstalled) return;
  signalHandlersInstalled = true;
  const killAll = (): void => {
    for (const server of activeServers) server.killNow();
  };
  process.once("exit", killAll);
  process.once("SIGINT", () => {
    killAll();
    process.exit(130);
  });
  process.once("SIGTERM", () => {
    killAll();
    process.exit(143);
  });
}

export interface StartPreviewOptions {
  readonly port?: number;
  readonly skipBuild?: boolean;
  readonly readyTimeoutMs?: number;
}

/** Build (unless skipped), start `vite preview` on the pinned port, wait until
 * it answers. Throws — after killing the child — if it never comes up. */
export async function startPreviewServer(
  options: StartPreviewOptions = {},
): Promise<PreviewServer> {
  const port = options.port ?? GAMER_PORT;
  await assertPortFree(port);
  if (!options.skipBuild) buildBundle();

  const child = spawn(
    viteBin(),
    ["preview", "--port", String(port), "--strictPort", "--host", "127.0.0.1"],
    {
      cwd: WEB_ROOT,
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
    },
  );
  let output = "";
  child.stdout?.on("data", (chunk: Buffer) => {
    output = (output + chunk.toString()).slice(-4000);
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    output = (output + chunk.toString()).slice(-4000);
  });

  const url = `http://127.0.0.1:${port}/`;
  const killNow = (): void => {
    if (child.exitCode !== null || child.pid === undefined) return;
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      try {
        child.kill("SIGKILL");
      } catch {
        // already gone
      }
    }
  };
  const server: PreviewServer = {
    url,
    port,
    killNow,
    stop: async () => {
      activeServers.delete(server);
      if (child.exitCode !== null) return;
      try {
        if (child.pid !== undefined) process.kill(-child.pid, "SIGTERM");
        else child.kill("SIGTERM");
      } catch {
        // already gone
      }
      await Promise.race([
        new Promise<void>((resolve) => child.once("exit", () => resolve())),
        delay(3000),
      ]);
      if (child.exitCode === null) killNow();
    },
  };
  activeServers.add(server);
  installSignalHandlers();

  try {
    await waitForHttp(url, child, options.readyTimeoutMs ?? 90_000);
  } catch (exc) {
    await server.stop();
    const tail = output.trim() === "" ? "" : `\n--- vite output ---\n${output.trim()}`;
    throw new Error(`${exc instanceof Error ? exc.message : String(exc)}${tail}`);
  }
  return server;
}
