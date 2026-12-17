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
