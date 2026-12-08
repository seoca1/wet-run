/** ADR-0375 — the version-controlled pre-commit hook, exercised in a throwaway
 *  repo. This test never touches this repository's own git config: it builds a
 *  temp repo, copies the tracked hook into it, and points that repo's
 *  `core.hooksPath` at the copy.
 */
import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** `Game/wet_run` — the test lives at `web/tests/`. */
const REPO_ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const HOOK = resolve(REPO_ROOT, "scripts/githooks/pre-commit");
const PRETTIER = resolve(REPO_ROOT, "web/node_modules/.bin/prettier");
const PRETTIER_CONF = resolve(REPO_ROOT, "web/.prettierrc.json");

interface Run {
  readonly status: number;
  readonly out: string;
}

/** Run git in `cwd`, isolating it from the machine's global/system config. */
function git(cwd: string, args: readonly string[]): Run {
  try {
    const out = execFileSync("git", args as string[], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" },
    });
    return { status: 0, out };
  } catch (err) {
    const e = err as { status?: number; stdout?: string; stderr?: string };
    return { status: e.status ?? 1, out: `${e.stdout ?? ""}${e.stderr ?? ""}` };
  }
}

/** A fresh repo with the tracked hook installed (opt-in), plus a prettier the
 *  hook can find so the format check actually runs. */
function makeRepo(): string {
  const dir = mkdtempSync(join(tmpdir(), "wetrun-hook-"));
  git(dir, ["init", "-q"]);
  git(dir, ["config", "user.email", "hook-test@example.com"]);
  git(dir, ["config", "user.name", "Hook Test"]);
  git(dir, ["config", "commit.gpgsign", "false"]);

  mkdirSync(join(dir, "scripts/githooks"), { recursive: true });
  cpSync(HOOK, join(dir, "scripts/githooks/pre-commit"));
  chmodSync(join(dir, "scripts/githooks/pre-commit"), 0o755);
  git(dir, ["config", "core.hooksPath", "scripts/githooks"]);

  mkdirSync(join(dir, "web/node_modules/.bin"), { recursive: true });
  symlinkSync(PRETTIER, join(dir, "web/node_modules/.bin/prettier"));
  cpSync(PRETTIER_CONF, join(dir, "web/.prettierrc.json"));
  mkdirSync(join(dir, "web/src"), { recursive: true });
  return dir;
}

describe("pre-commit hook (ADR-0375)", () => {
  it("refuses a staged web/src file that is not prettier-formatted", () => {
    const dir = makeRepo();
    writeFileSync(join(dir, "web/src/bad.ts"), "export const x = 1\n"); // missing the semicolon
    git(dir, ["add", "-A"]);
    const commit = git(dir, ["commit", "-m", "bad"]);
    expect(commit.status).not.toBe(0);
    expect(commit.out).toContain("not prettier-formatted");
  });

  it("accepts a formatted staged web/src file", () => {
    const dir = makeRepo();
    writeFileSync(join(dir, "web/src/good.ts"), "export const x = 1;\n");
    git(dir, ["add", "-A"]);
    expect(git(dir, ["commit", "-m", "good"]).status).toBe(0);
  });

  it("refuses a staged build artifact", () => {
    const dir = makeRepo();
    mkdirSync(join(dir, "dist"), { recursive: true });
    writeFileSync(join(dir, "dist/bundle.js"), "built");
    git(dir, ["add", "-A", "-f"]);
    const commit = git(dir, ["commit", "-m", "artifact"]);
    expect(commit.status).not.toBe(0);
    expect(commit.out).toContain("build artifacts staged");
  });

  it("lets a commit through with --no-verify", () => {
    const dir = makeRepo();
    writeFileSync(join(dir, "web/src/bad.ts"), "export const x = 1\n");
    git(dir, ["add", "-A"]);
    expect(git(dir, ["commit", "--no-verify", "-m", "bypass"]).status).toBe(0);
  });
});
