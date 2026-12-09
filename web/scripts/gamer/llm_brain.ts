/** The LLM brain plug-in (ADR-0376).
 *
 * A `PlayBrain` that asks a model for one input per step, with the heuristic as
 * a hard fallback. The model sees **only** the semantic projection as text
 * (`projection.ts`) — no screenshots — and its reply is validated against the
 * allowed input enum; anything else falls back to the heuristic and is counted.
 *
 * The API key is read from the caller (`OPENROUTER_API_KEY`) and is never logged
 * or written to a report. Every call's (prompt hash, reply) is recorded so a run
 * can be replayed with `--llm-replay` and no network.
 */
import { Brain, GAMER_KEYS, type Decision, type GamerKey, type PlayBrain } from "./brain";
import type { Observation } from "./projection";

export const DEFAULT_LLM_MODEL = "openrouter/deepseek/deepseek-v4.1-flash";
export const DEFAULT_LLM_MAX_CALLS = 200;

/** FNV-1a hash of a prompt, hex. Pure, so a replay can key on it. */
export function hashPrompt(prompt: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < prompt.length; i += 1) {
    h ^= prompt.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** The model's raw reply → one allowed key, or null. Tolerant of quotes, case
 *  is not: keys are case-sensitive (`q` is a jack-out, `Q` is not a key here). */
export function parseChoice(
  text: string,
  allowed: readonly string[] = GAMER_KEYS,
): string | null {
  const t = text.trim().replace(/^[`'"]+|[`'"]+$/g, "").trim();
  if (allowed.includes(t)) return t;
  for (const tok of t.split(/[\s,;.:!]+/)) {
    if (allowed.includes(tok)) return tok;
  }
  return null;
}

/** Which prompt the model gets (ADR-0378 follow-up, 2026-12-09).
 *
 * `plain` is the ADR-0376 prompt — the projection and the allowed keys only.
 * `board` adds a short "how to act" cheat-sheet for the matrix board and the
 * other run phases, because the measured failure mode was a model that kept
 * pressing ENTER on a board where ENTER alone does nothing. */
export type LlmPromptVariant = "plain" | "board";

/** The board cheat-sheet (`board` variant). Grounded in the game's real input
 *  handlers (`src/app/pre_game_input.ts` `prep`, `src/app/game_input.ts`). */
const BOARD_HINTS = [
  "how to play (read the state, then reply with one key):",
  "- runPhase is set only INSIDE a run; the screen keeps the name it launched from (often prep), so trust runPhase/phase over screen.",
  "- screen=graphic_novel is the story prologue: press ESCAPE to skip it.",
  "- screen=menu / briefing / jockey_select / prep / between_contract: press ENTER.",
  "- runPhase=matrix is the board: ArrowUp/ArrowDown move the highlighted node, ENTER travels to it (or dives a Data Vault). ENTER onto a node with no ICE does nothing — move first.",
  "- phase=combat is a fight: press the number (1-6) of the card in hand.",
  "- runPhase=loot is the reward stop: press 1 to take the reward.",
  "- menu lists: ArrowUp/ArrowDown pick a row, ENTER confirms, ESCAPE backs out.",
  "- a card owning the screen (beat / intro) is dismissed with any key.",
].join("\n");

/** A compact text of the observation — the ONLY thing the model sees. */
export function buildPrompt(
  obs: Observation,
  variant: LlmPromptVariant = "plain",
  stallStreak = 0,
): string {
  const lines: string[] = [`screen=${obs.screen}`];
  if (obs.ui.beat || obs.ui.runIntro || obs.ui.coldOpen !== null) {
    lines.push("a card is owning the screen (one key dismisses it)");
  }
  const st = obs.state;
  if (st !== null) {
    lines.push(
      `runPhase=${st.runPhase} phase=${st.phase} hp=${st.hp}/${st.maxHp} cost=${st.alarm} turn=${st.turn} credits=${st.credits}`,
    );
    lines.push(
      `mission=${st.missionId} grade=${st.grade} node=${st.cur} selected=${st.sel} decision=${st.decision}${
        st.verb !== null ? ` verb=${st.verb}` : ""
      } taken=${st.taken ?? "none"}`,
    );
    lines.push(
      `hand=${st.deck.map((p) => `${p.id}(cost${p.cost},tier${p.tier})`).join(" ") || "empty"}`,
    );
    lines.push(`ice=${st.ice.join(",") || "none"}`);
    lines.push(
      `nodes=${st.nodes
        .map((n, i) => `${i}${n.boss ? "B" : ""}${n.vault ? "V" : ""}[ice${n.ice}]->${n.adj.join(".")}`)
        .join(" ")}`,
    );
  }
  if (obs.dungeon !== null) {
    const d = obs.dungeon;
    lines.push(
      `dungeon pos=${d.pos.x},${d.pos.y} level=${d.level} hp=${d.hp}/${d.maxHp} alarm=${d.alarm} turn=${d.turn} ` +
        `over=${d.over} stairsDown=${d.stairsDown ? `${d.stairsDown.x},${d.stairsDown.y}` : "none"}`,
    );
    lines.push(`dungeon map (# wall, . floor):\n${d.walkable.join("\n")}`);
  }
  if (obs.missionSelect !== null) {
    lines.push(
      `missionSelect selected=${obs.missionSelect.selected} grades=${obs.missionSelect.grades.join(",")}`,
    );
  }
  const tail = `reply with exactly one of: ${GAMER_KEYS.join(" ")}`;
  if (variant === "board") {
    lines.push(BOARD_HINTS);
    // Feedback the model otherwise lacks: a key that changed nothing repeats.
    if (stallStreak >= 1) {
      lines.push(
        `- your last ${stallStreak} key(s) changed nothing at this screen — reply with a DIFFERENT key`,
      );
    }
  }
  lines.push(tail);
  return lines.join("\n");
}

export interface LlmCallLogEntry {
  readonly hash: string;
  readonly response: string;
}

export interface LlmBrainOptions {
  readonly model: string;
  readonly maxCalls: number;
  /** Which prompt the model gets (ADR-0376 `plain`, or the `board` cheat-sheet). */
  readonly promptVariant?: LlmPromptVariant;
  /** Returns the model's raw reply for a prompt. Injected (tests use a fake). */
  readonly ask: (prompt: string) => Promise<string>;
  /** Replay: the recorded reply for a prompt hash, or null when absent. */
  readonly replay?: (hash: string) => string | null;
}

/** The LLM player: one model call per step, heuristic fallback always. */
export class LlmBrain implements PlayBrain {
  private readonly heuristic = new Brain();
  private calls = 0;
  private fallbacks = 0;
  private readonly callsLog: LlmCallLogEntry[] = [];

  constructor(private readonly opts: LlmBrainOptions) {}

  async choose(obs: Observation, stallStreak: number): Promise<Decision> {
    const fallback = this.heuristic.choose(obs, stallStreak);
    const withFallback = (why: string): Decision => ({
      keys: fallback.keys,
      reason: `${why} — ${fallback.reason}`,
      source: fallback.source,
    });

    if (this.calls >= this.opts.maxCalls) {
      this.fallbacks += 1;
      return withFallback("llm call cap reached");
    }

    const prompt = buildPrompt(obs, this.opts.promptVariant ?? "plain", stallStreak);
    const hash = hashPrompt(prompt);
    let response: string;
    try {
      if (this.opts.replay !== undefined) {
        const recorded = this.opts.replay(hash);
        if (recorded === null) throw new Error("no recorded reply for this prompt");
        response = recorded;
      } else {
        response = await this.opts.ask(prompt);
      }
    } catch (err) {
      this.fallbacks += 1;
      return withFallback(`llm error (${err instanceof Error ? err.message : String(err)})`);
    }

    this.calls += 1;
    this.callsLog.push({ hash, response });

    const key = parseChoice(response);
    if (key === null) {
      this.fallbacks += 1;
      return withFallback(`llm replied ${JSON.stringify(response.slice(0, 24))}`);
    }
    return { keys: [key as GamerKey], reason: `llm ${this.opts.model} → ${key}`, source: "llm" };
  }

  record(before: Observation, keys: readonly string[], didChange: boolean): void {
    this.heuristic.record(before, keys, didChange);
  }

  stats(): { readonly calls: number; readonly fallbacks: number } {
    return { calls: this.calls, fallbacks: this.fallbacks };
  }

  /** (prompt hash, reply) for every call — the replay source. */
  transcript(): ReadonlyArray<LlmCallLogEntry> {
    return this.callsLog;
  }
}

/** Build the replay lookup from a recorded call log. The LAST reply for a hash
 *  wins (the same prompt is rare, and this keeps a hand-edited log usable). */
export function replayFrom(entries: readonly LlmCallLogEntry[]): (hash: string) => string | null {
  const map = new Map<string, string>();
  for (const e of entries) map.set(e.hash, e.response);
  return (hash: string) => map.get(hash) ?? null;
}

/** Minimal OpenRouter chat client. The key is the caller's; it is never logged.
 *  429/5xx/network → exponential backoff, then it throws so the brain falls back. */
export async function openRouterAsk(
  model: string,
  apiKey: string,
  prompt: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  // The dispatch names the model in OpenCode's provider form
  // (`openrouter/deepseek/...`); the OpenRouter API wants the bare id.
  const apiModel = model.startsWith("openrouter/") ? model.slice("openrouter/".length) : model;
  const body = {
    model: apiModel,
    temperature: 0,
    // This model reasons before answering. On an out-of-distribution prompt (a
    // game board) it reasons until the token budget is gone and returns null
    // content — every such reply fell back to the heuristic (measured: 135/174
    // calls empty). Disabling reasoning makes it answer directly in 1-2 tokens;
    // `reasoning.max_tokens` was tried and ignored by the provider.
    max_tokens: 16,
    reasoning: { enabled: false },
    messages: [
      {
        role: "system",
        content:
          "You play a cyberpunk roguelike from outside, one key at a time. " +
          "Reply with exactly one key from the allowed list and nothing else.",
      },
      { role: "user", content: prompt },
    ],
  };
  let lastErr: unknown = new Error("no attempt made");
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const res = await fetchImpl("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`http ${res.status}`);
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      return json.choices?.[0]?.message?.content ?? "";
    } catch (err) {
      lastErr = err;
      if (attempt === 3) break;
      await new Promise((r) => setTimeout(r, 2 ** attempt * 500));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}
