/** Body locations for cyberpunk gear — the leaf module for the slot enum.
 *
 * `EquipSlot` and `EQUIP_SLOTS` used to live in `equipment.ts`, which also
 * re-exports the loadout mutators from `loadout.ts`. That made a runtime cycle
 * (`equipment -> loadout -> equipment`), and `loadout.ts` builds
 * `EMPTY_LOADOUT` at module scope — so depending on bundler evaluation order
 * the slot list could still be in its temporal dead zone when the empty loadout
 * was constructed. Keeping the slot enum in a leaf module both sides import
 * breaks the cycle without changing a single import path (equipment.ts
 * re-exports it).
 */

/** 8 slots total. The Python `EquipSlot` StrEnum serializes to its `value`;
 * we keep the same string identifiers so save data round-trips. */
export type EquipSlot =
  "deck" | "headware" | "eyeware" | "bodysuit" | "gloves" | "boots" | "implant" | "trodes";

/** Ordered slot list. Mirrors Python `EquipSlot` enum iteration order. */
export const EQUIP_SLOTS: ReadonlyArray<EquipSlot> = Object.freeze([
  "deck",
  "headware",
  "eyeware",
  "bodysuit",
  "gloves",
  "boots",
  "implant",
  "trodes",
] as const);
