/** ADR-0376 — the LLM brain: prompt/parse/hash, fallback, cap, replay, client. */
import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_LLM_MODEL,
  LlmBrain,
  buildPrompt,
  hashPrompt,
  openRouterAsk,
  parseChoice,
  replayFrom,
} from "../scripts/gamer/llm_brain";
import { GAMER_KEYS } from "../scripts/gamer/brain";
import { obsWith, preRun } from "./gamer_fixtures";

const WEB_ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

describe("prompt / parse / hash", () => {
  it("hashes a prompt deterministically and differently", () => {
    expect(hashPrompt("a")).toBe(hashPrompt("a"));
    expect(hashPrompt("a")).not.toBe(hashPrompt("b"));
    expect(hashPrompt("a")).toMatch(/^[0-9a-f]{8}$/);
  });

  it("parses a valid key, tolerating quotes and words around it", () => {
    expect(parseChoice("ArrowDown")).toBe("ArrowDown");
    expect(parseChoice('"Enter"')).toBe("Enter");
    expect(parseChoice("I choose Enter.")).toBe("Enter");
    expect(parseChoice("banana")).toBeNull();
    expect(parseChoice("")).toBeNull();
  });

  it("lists the allowed keys in the prompt so the model can comply", () => {
    const p = buildPrompt(preRun("menu"));
    for (const k of GAMER_KEYS) expect(p).toContain(k);
    expect(p).toContain("screen=menu");
  });

  it("carries the projection, not the screen", () => {
    const p = buildPrompt(obsWith({ runPhase: "loot", phase: "victory", hp: 12, maxHp: 100 }));
    expect(p).toContain("runPhase=loot");
    expect(p).toContain("hp=12/100");
  });
});

describe("the board prompt variant (2026-12-09)", () => {
  it("adds the board cheat-sheet only for the board variant", () => {
    const plain = buildPrompt(preRun("prep"));
    const board = buildPrompt(preRun("prep"), "board");
    expect(plain).not.toContain("runPhase=matrix is the board");
    expect(board).toContain("runPhase=matrix is the board");
    for (const k of GAMER_KEYS) expect(board).toContain(k);
  });

  it("tells the model to skip the prologue and warns after a no-change streak", () => {
    expect(buildPrompt(preRun("graphic_novel"), "board")).toContain(
      "graphic_novel is the story prologue",
    );
    const stuck = buildPrompt(preRun("prep"), "board", 3);
    expect(stuck).toContain("changed nothing");
    expect(buildPrompt(preRun("prep"), "plain", 3)).not.toContain("changed nothing");
  });

  it("sends the board prompt to the model when the variant is selected", async () => {
    let seen = "";
    const brain = new LlmBrain({
      model: "m",
      maxCalls: 10,
      promptVariant: "board",
      ask: async (p) => {
        seen = p;
        return "ArrowDown";
      },
    });
    await brain.choose(preRun("prep"), 0);
    expect(seen).toContain("runPhase=matrix is the board");
  });
});

describe("the LLM brain", () => {
  const obs = preRun("jockey_select");

  it("uses the model's valid reply", async () => {
    const brain = new LlmBrain({ model: "m", maxCalls: 10, ask: async () => "Enter" });
    const d = await brain.choose(obs, 0);
    expect(d.source).toBe("llm");
    expect(d.keys).toEqual(["Enter"]);
    expect(brain.stats()).toEqual({ calls: 1, fallbacks: 0 });
    expect(brain.transcript()).toHaveLength(1);
  });

  it("falls back to the heuristic on an invalid reply", async () => {
    const brain = new LlmBrain({ model: "m", maxCalls: 10, ask: async () => "banana" });
    const d = await brain.choose(obs, 0);
    expect(d.source).not.toBe("llm");
    expect(brain.stats()).toEqual({ calls: 1, fallbacks: 1 });
  });

  it("falls back when the call throws", async () => {
    const brain = new LlmBrain({
      model: "m",
      maxCalls: 10,
      ask: async () => {
        throw new Error("http 429");
      },
    });
    const d = await brain.choose(obs, 0);
    expect(d.source).not.toBe("llm");
    expect(brain.stats().fallbacks).toBe(1);
    expect(brain.stats().calls).toBe(0);
  });

  it("stops calling once the cap is reached", async () => {
    let asked = 0;
    const brain = new LlmBrain({
      model: "m",
      maxCalls: 1,
      ask: async () => {
        asked += 1;
        return "Enter";
      },
    });
    await brain.choose(obs, 0); // 1 call
    const second = await brain.choose(obs, 0); // capped
    expect(asked).toBe(1);
    expect(second.source).not.toBe("llm");
    expect(brain.stats()).toEqual({ calls: 1, fallbacks: 1 });
  });

  it("replays a recorded reply without calling the network", async () => {
    const prompt = buildPrompt(obs);
    const hash = hashPrompt(prompt);
    let asked = 0;
    const brain = new LlmBrain({
      model: "m",
      maxCalls: 10,
      ask: async () => {
        asked += 1;
        return "Enter";
      },
      replay: replayFrom([{ hash, response: "ArrowUp" }]),
    });
    const d = await brain.choose(obs, 0);
    expect(asked).toBe(0);
    expect(d.keys).toEqual(["ArrowUp"]);
    expect(brain.transcript()).toEqual([{ hash, response: "ArrowUp" }]);
  });

  it("falls back when the replay has no entry for the prompt", async () => {
    const brain = new LlmBrain({
      model: "m",
      maxCalls: 10,
      ask: async () => "Enter",
      replay: () => null,
    });
    const d = await brain.choose(obs, 0);
    expect(d.source).not.toBe("llm");
    expect(brain.stats().fallbacks).toBe(1);
  });
});

describe("openRouterAsk", () => {
  it("returns the message content", async () => {
    const fetchImpl = (async () =>
      ({
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: "Enter" } }] }),
      }) as unknown as Response) as typeof fetch;
    expect(await openRouterAsk("m", "k", "p", fetchImpl)).toBe("Enter");
  });

  it("retries a 429 then succeeds", async () => {
    let n = 0;
    const fetchImpl = (async () => {
      n += 1;
      if (n === 1) return { ok: false, status: 429, json: async () => ({}) } as unknown as Response;
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: "ArrowDown" } }] }),
      } as unknown as Response;
    }) as typeof fetch;
    expect(await openRouterAsk("m", "k", "p", fetchImpl)).toBe("ArrowDown");
    expect(n).toBe(2);
  });
});

describe("the runner refuses an llm run without a key (ADR-0376)", () => {
  it("exits non-zero with a clear message instead of silently falling back", () => {
    const env = { ...process.env, OPENROUTER_API_KEY: "" };
    try {
      execFileSync("npx", ["tsx", "scripts/gamer/gamer.ts", "--brain", "llm", "--no-build"], {
        cwd: WEB_ROOT,
        env,
        stdio: ["ignore", "pipe", "pipe"],
      });
      throw new Error("expected a non-zero exit");
    } catch (err) {
      const e = err as { status?: number; stdout?: string; stderr?: string };
      expect(e.status).not.toBe(0);
      expect(`${e.stdout ?? ""}${e.stderr ?? ""}`).toContain("OPENROUTER_API_KEY");
    }
  });
});

describe("the default model", () => {
  it("is the flash model the dispatch named", () => {
    expect(DEFAULT_LLM_MODEL).toBe("openrouter/deepseek/deepseek-v4.1-flash");
  });
});
