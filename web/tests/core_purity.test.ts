/** Core purity guard — the core must not reach back into the shell.
 *
 * The core is the rule layer: it decides what happens. The shell decides
 * how that shows up — pixels, speakers, files. Once the core imports the
 * shell, a second shell (a native one) cannot use the core without dragging
 * the first shell's dependencies in with it.
 *
 * This test reads the core's source and tracks every import that crosses
 * from `core/` into a shell layer (`renderer/`, `audio/`, `input/`, `save/`,
 * `app/`).
 *
 * **It is a ratchet, not a wall.** The remaining crossings are listed in
 * `KNOWN_CROSSINGS` below — each one is a named knot with an owner and a
 * removal stage. The test fails when:
 *
 * - a crossing appears that the ledger does not know about (a new leak), or
 * - a crossing in the ledger is no longer there (the ledger must be pruned
 *   in the same commit that removes it, so the queue cannot rot).
 *
 * When the last entry leaves the ledger, this file becomes the wall it was
 * always meant to be.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const here = resolve(__dirname, "..");
const srcRoot = join(here, "src");
const coreRoot = join(srcRoot, "core");

/** Shell layers the core must never import from. */
const SHELL_DIRS = ["renderer", "audio", "input", "save", "app"];

/**
 * The crossings that still exist, and what each one is waiting for.
 *
 * `stage` names the extraction stage that removes it. The value is a
 * comment, not a rule — the rule is that the list must shrink.
 *
 * It is **empty**. Stage 4 removed the last one (`core/grid.ts` reaching
 * for `renderer/palette`): the default colours became core data, and the
 * shell injects the live palette through `renderer/grid.ts`. The ledger
 * stays as the ratchet's arm — an entry that comes back is a regression,
 * and a stale entry is rot.
 */
const KNOWN_CROSSINGS: Readonly<Record<string, string>> = {};

function listTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...listTsFiles(full));
    } else if (entry.endsWith(".ts")) {
      out.push(full);
    }
  }
  return out;
}

/** The import statements in a source file, with their kind. */
interface ImportRef {
  readonly specifier: string;
  readonly typeOnly: boolean;
}

function importRefs(source: string): ImportRef[] {
  const refs: ImportRef[] = [];
  const withFrom = /^\s*import\s+(type\s+)?[^;]*?from\s+["']([^"']+)["']/gm;
  let m: RegExpExecArray | null;
  while ((m = withFrom.exec(source)) !== null) {
    refs.push({ specifier: m[2] ?? "", typeOnly: m[1] !== undefined });
  }
  // Side-effect imports: `import "x";`
  const bare = /^\s*import\s+["']([^"']+)["']/gm;
  while ((m = bare.exec(source)) !== null) {
    refs.push({ specifier: m[1] ?? "", typeOnly: false });
  }
  return refs;
}

/** The shell-layer crossings in one core file, keyed for the ledger. */
function crossingsIn(file: string): string[] {
  const source = readFileSync(file, "utf-8");
  const found: string[] = [];
  for (const ref of importRefs(source)) {
    if (!ref.specifier.startsWith(".")) continue;
    const resolved = resolve(join(file, ".."), ref.specifier);
    const rel = relative(srcRoot, resolved);
    // `core/contract/sound.ts` — the core's own contract layer, fine.
    if (rel.startsWith("core")) continue;
    for (const dir of SHELL_DIRS) {
      if (rel === dir || rel.startsWith(`${dir}/`)) {
        found.push(`${relative(srcRoot, file)}|${ref.specifier}`);
      }
    }
  }
  return found;
}

const allCrossings = listTsFiles(coreRoot).flatMap(crossingsIn);

describe("core purity", () => {
  it("has core files to check", () => {
    expect(listTsFiles(coreRoot).length).toBeGreaterThan(50);
  });

  it("every shell-layer crossing is on the ledger", () => {
    const unknown = allCrossings.filter((c) => !(c in KNOWN_CROSSINGS));
    expect(unknown).toEqual([]);
  });

  it("the ledger has no stale entries", () => {
    const stale = Object.keys(KNOWN_CROSSINGS).filter((c) => !allCrossings.includes(c));
    expect(stale).toEqual([]);
  });

  it("the ledger only shrinks", () => {
    // A crossing that reappears after being removed is a regression, not a
    // new finding — the ledger cannot be used to legalize a leak.
    expect(Object.keys(KNOWN_CROSSINGS).length).toBeLessThanOrEqual(0);
  });

  it("the colour contract is data, not a display file", () => {
    // The default palette moved into the core so `core/grid.ts` could stop
    // reaching for the renderer. A contract that named a canvas or a DOM
    // global would have been a shell file in the wrong place again.
    const color = readFileSync(join(coreRoot, "contract", "color.ts"), "utf-8");
    const code = color.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(code).not.toMatch(/\bdocument\b/);
    expect(code).not.toMatch(/\bwindow\b/);
    expect(code).not.toMatch(/\bcanvas\b/i);
    expect(code).not.toMatch(/from\s+["'][^"']*renderer/);
  });

  it("the sound contract is the core's own module, not the audio player", () => {
    const contract = readFileSync(join(coreRoot, "contract", "sound.ts"), "utf-8");
    // The vocabulary is plain data — a browser-only dependency here would
    // force every core module that names a sound to import the player.
    // Strip comments before looking: the module's own prose may *name* the
    // player to explain why it does not depend on it.
    const code = contract.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(code).not.toMatch(/howler/i);
    expect(code).not.toMatch(/\bdocument\b/);
    expect(code).not.toMatch(/\bwindow\b/);
    expect(code).not.toMatch(/\blocalStorage\b/);
    expect(code).not.toMatch(/from\s+["'][^"']*audio/);
  });

  it("the vfx contract is a rule file, not a display file", () => {
    // The VFX taxonomy and instance model moved out of `renderer/` because
    // the core state carries `vfxInstances`. A rule file that names a canvas
    // would have been a shell file in the wrong place.
    const vfx = readFileSync(join(coreRoot, "contract", "vfx.ts"), "utf-8");
    const code = vfx.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(code).not.toMatch(/\bdocument\b/);
    expect(code).not.toMatch(/\bwindow\b/);
    expect(code).not.toMatch(/\bcanvas\b/i);
    expect(code).not.toMatch(/from\s+["'][^"']*renderer/);
    expect(code).not.toMatch(/from\s+["'][^"']*howler/i);
  });

  it("no core module names the browser's storage global", () => {
    // Stage 5's invariant. The core asks for a `CoreStorage` (see
    // `core/contract/storage.ts`) and the shell hands it one. A core rule
    // that reached for `localStorage` itself would bind every rule to the
    // browser's store, and a native shell — which keeps its profile in a
    // config file — could not run it.
    //
    // Comments are stripped first: a rule may *name* the global to explain
    // why it does not depend on it (the storage contract does exactly that).
    const offenders: string[] = [];
    for (const file of listTsFiles(coreRoot)) {
      const source = readFileSync(file, "utf-8");
      const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      if (/\blocalStorage\b/.test(code) || /\bsessionStorage\b/.test(code)) {
        offenders.push(relative(srcRoot, file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it("the storage contract is a port, not a browser binding", () => {
    // The contract defines the interface and the safe helpers. It must not
    // reach for the global itself — that is the shell's job (`app/storage.ts`).
    const storage = readFileSync(join(coreRoot, "contract", "storage.ts"), "utf-8");
    const code = storage.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(code).not.toMatch(/\bdocument\b/);
    expect(code).not.toMatch(/\bwindow\b/);
    expect(code).not.toMatch(/\blocalStorage\b/);
    expect(code).not.toMatch(/from\s+["'][^"']*renderer/);
    expect(code).not.toMatch(/from\s+["'][^"']*app/);
  });

  it("the removal queue is empty — every shell-owned module has left the core", () => {
    // Stage 6's invariant. The six platform modules (layout, responsive,
    // pwa_boot, pwa_manager, accessibility, performance) used to sit under
    // `core/`, where a native shell would have had to compile the browser's
    // layout maths and the PWA controller to reach a single rule. They now
    // live in `src/platform/`.
    //
    // The queue below is the removal list. It is **empty**, and the test
    // fails the moment an entry reappears under `core/` — the queue must be
    // pruned as the extraction lands, not left to rot.
    const queue = [
      "layout.ts",
      "responsive.ts",
      "pwa_boot.ts",
      "pwa_manager.ts",
      "accessibility.ts",
      "performance.ts",
    ];
    for (const rel of queue) {
      expect(() => statSync(join(coreRoot, rel))).toThrow();
    }

    // ...and each of them must actually be in the platform layer, under the
    // name it now answers to.
    for (const rel of [
      "layout.ts",
      "responsive.ts",
      "pwa_boot.ts",
      "pwa_manager.ts",
      "accessibility.ts",
      "performance.ts",
    ]) {
      expect(() => statSync(join(srcRoot, "platform", rel))).not.toThrow();
    }
  });

  it("no core module imports the platform layer", () => {
    // `platform/` is the browser half of the shell: layout maths, PWA
    // wiring, accessibility prefs, the FPS counter. A core rule that
    // imported one of these would be a rule that only runs in a browser.
    const offenders: string[] = [];
    for (const file of listTsFiles(coreRoot)) {
      const source = readFileSync(file, "utf-8");
      const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      if (/from\s+["'][^"']*platform\//.test(code)) {
        offenders.push(relative(srcRoot, file));
      }
    }
    expect(offenders).toEqual([]);
  });
});
