/** The fixer's opening packet on the title menu (ADR-0354 slice 2).
 *
 * A cyberdeck boots with a message waiting. The fixer — the contact who hands
 * out work — speaks first, and what she says depends on where the player is:
 * resuming a run, coming back from a flatline, or having reached an ending.
 * This module is the deterministic choice; the renderer only draws what it
 * returns. Prose is not asserted in tests — the packet ID is.
 *
 * ADR-0359: the crawl left the menu for a Data Vault node inside the run, so
 * the old `crawl_offer` packet is gone with the row it pointed at.
 */
import type { MenuProfile } from "./menu_profile";

export type FixerPacketId = "resume" | "after_death" | "after_ending" | "orbit" | "first_return";

export interface FixerPacket {
  readonly id: FixerPacketId;
  /** i18n key for the speaker line. */
  readonly speaker: string;
  /** i18n key for the packet body. */
  readonly line: string;
}

/** Pick the packet that fits this profile. Returns null when there is nothing
 * to say (a brand-new profile never reaches the menu — the boot skips it). */
export function fixerPacket(profile: MenuProfile): FixerPacket | null {
  if (profile.hasSave) {
    return { id: "resume", speaker: "menu.fixer.speaker", line: "menu.fixer.resume" };
  }
  if (profile.lastOutcome === "death") {
    return { id: "after_death", speaker: "menu.fixer.speaker", line: "menu.fixer.after_death" };
  }
  if (profile.lastOutcome === "ending") {
    return { id: "after_ending", speaker: "menu.fixer.speaker", line: "menu.fixer.after_ending" };
  }
  if (profile.farGridUnlocked) {
    return { id: "orbit", speaker: "menu.fixer.speaker", line: "menu.fixer.orbit" };
  }
  if (profile.runsFinished > 0) {
    return { id: "first_return", speaker: "menu.fixer.speaker", line: "menu.fixer.first_return" };
  }
  return null;
}
