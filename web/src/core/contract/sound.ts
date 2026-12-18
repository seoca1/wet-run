/** Sound-effect vocabulary — the core-side half of the audio port.
 *
 * The sound ids are a *rule* concern, not a playback concern: the combat
 * reducer decides which sound a state transition earns, and the shell decides
 * how that sound reaches a speaker. Keeping the vocabulary here lets a
 * non-browser shell (a native one) read the same ids without importing the
 * Howler-backed player.
 *
 * Before this module, the ids lived in `audio/manager.ts` — next to the
 * Howler wrapper — so every core module that named a sound had to pull the
 * browser-only player in with it. The ids are plain path strings; nothing
 * about them needs a browser.
 *
 * `audio/manager.ts` re-exports these names, so existing importers keep
 * working unchanged.
 */

/** The sound-effect id vocabulary. Values are public asset paths. */
export const SFX_IDS = {
  CLICK: "sounds/sfx/click.wav",
  CONFIRM: "sounds/sfx/confirm.wav",
  BACK: "sounds/sfx/back.wav",
  EQUIP: "sounds/sfx/equip.wav",
  HEAL: "sounds/sfx/heal.wav",
  DAMAGE: "sounds/sfx/damage.wav",
  ATTACK: "sounds/sfx/attack.wav",
  ICE_BREAK: "sounds/sfx/ice_break.wav",
  LOOT_DROP: "sounds/sfx/loot_drop.wav",
  CREDIT_GAIN: "sounds/sfx/credit_gain.wav",
  CREDIT_SPEND: "sounds/sfx/credit_spend.wav",
  DEATH: "sounds/sfx/death.wav",
  VICTORY: "sounds/sfx/victory.wav",
  BOSS_INTRO: "sounds/sfx/boss_intro.wav",
  PHASE_CHANGE: "sounds/sfx/phase_change.wav",
  COMBAT_HIT: "sounds/sfx_combat_hit.wav",
  DEFEAT: "sounds/sfx_defeat.wav",
  COMBAT_BLOCK: "sounds/sfx/combat_block.wav",
  COMBAT_SKILL_STRIKE: "sounds/sfx/combat_skill_strike.wav",
  COMBAT_SKILL_BURST: "sounds/sfx/combat_skill_burst.wav",
  COMBAT_SKILL_GUARD: "sounds/sfx/combat_skill_guard.wav",
  COMBAT_SKILL_SUPPORT: "sounds/sfx/combat_skill_support.wav",
  MOVEMENT_STEP: "sounds/sfx/movement_step.wav",
  MOVEMENT_NODE: "sounds/sfx/movement_node.wav",
} as const;

/** One sound-effect id. */
export type SoundEffectId = (typeof SFX_IDS)[keyof typeof SFX_IDS];

/** The property the cue queue lives under. */
const CUES = Symbol.for("wetrun.sfxCues");

/** A state that may carry a queued sound cue. */
export interface CueCarrier {
  readonly [CUES]?: ReadonlyArray<SoundEffectId>;
}

/**
 * Append a cue to a state's cue queue.
 *
 * A reducer that decides a sound must not play it — playing is the shell's
 * job, and a rule that reaches for a speaker cannot be reused by a shell
 * with a different one. So the reducer *queues* the cue, and the shell
 * drains the queue and makes the noise.
 *
 * The queue hangs off a symbol, not a named field, for one reason: the
 * state's JSON *is* the game's identity. `scripts/headless/cases.ts` hashes
 * `JSON.stringify(state)` into the run golden, and `save/slot_schema.ts`
 * allowlists the fields a slot may hold, so any *named* field would either
 * rewrite every recorded signature or leak a shell concern into the save
 * format. A symbol-keyed property is invisible to `JSON.stringify` (which
 * ignores symbol keys) and to the slot allowlist, so a queued cue never
 * reaches a save slot and never reaches the golden.
 *
 * The symbol key is *enumerable* on purpose. Reducers compose: a reducer's
 * output is usually `{ ...input, ...changes }`, and an enumerable symbol
 * survives a spread while a non-enumerable one is dropped. A cue that
 * vanished on the way out of `useProgram` would be a cue the player never
 * hears — a rule that decided a sound and then lost it. So the queue
 * travels with the state through every spread, and only `JSON.stringify`
 * (which ignores symbol keys) and the slot allowlist (which lists named
 * fields) fail to see it.
 *
 * The list is de-duplicated and order-preserving: a cue that fires twice in
 * one transition should sound once.
 */
export function withSfxCue<T extends object>(state: T, cue: SoundEffectId): T & CueCarrier {
  const existing = (state as CueCarrier)[CUES] ?? [];
  if (existing.includes(cue)) return state as T & CueCarrier;
  const next = { ...state } as T & CueCarrier;
  Object.defineProperty(next, CUES, {
    value: [...existing, cue],
    enumerable: true,
    writable: true,
    configurable: true,
  });
  return next;
}

/**
 * Take the cues a reducer queued — and spend them.
 *
 * The shell drains this right after an action is applied: read the cues,
 * make the sounds, and clear the queue so the next frame does not replay
 * them. Draining is destructive on purpose: the queue rides along with the
 * state through the reducer's spreads, so a non-destructive read would
 * replay the cue on every following action — a drumbeat that never stops.
 *
 * The shell is the only caller that may drain. A reducer *queues*; only the
 * shell that owns the speaker *spends*.
 */
export function takeSfxCues(state: object): ReadonlyArray<SoundEffectId> {
  const carrier = state as CueCarrier;
  const cues = carrier[CUES] ?? [];
  if (cues.length === 0) return cues;
  // Clear it in place: the queue must not survive the drain, but the state
  // object itself is the shell's — replacing it here would strand the
  // shell's own reference.
  Object.defineProperty(state, CUES, {
    value: [],
    enumerable: true,
    writable: true,
    configurable: true,
  });
  return cues;
}
