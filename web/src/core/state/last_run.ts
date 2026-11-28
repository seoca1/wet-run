/** The last finished run, as the title menu needs to remember it.
 *
 * ADR-0315's reveal only counted runs; the menu could not tell a death from an
 * ending, so every return looked the same. This module keeps one small record
 * (outcome + jockey) under a single key. It is presentation state, not save
 * state: a corrupt or missing value degrades to "none" and never blocks boot.
 *
 * The record is written by `noteRunFinished` at the moment a run ends. It is
 * deliberately not part of the save slot — the save is deleted when a run
 * finishes, so the title needs somewhere else to look.
 */

/** How the last run ended. "none" means no run has finished yet. */
export type LastRunOutcome = "none" | "death" | "ending";

export interface LastRunRecord {
  readonly outcome: LastRunOutcome;
  /** The jockey handle, when the run had one. */
  readonly jockey: string | null;
  /** The run's grade, when the caller knew it. */
  readonly grade: number | null;
  /** Epoch milliseconds; useful for "how long ago" copy later. */
  readonly at: number;
}

/** The minimal storage port. Matches the onboarding storage shape. */
export interface LastRunStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const LAST_RUN_KEY = "wetrun_last_run";

const NONE: LastRunRecord = Object.freeze({
  outcome: "none",
  jockey: null,
  grade: null,
  at: 0,
});

function isOutcome(value: unknown): value is LastRunOutcome {
  return value === "death" || value === "ending";
}

/** Read the last run. Missing, corrupt, or unreadable storage returns "none". */
export function readLastRun(storage: LastRunStorage | null | undefined): LastRunRecord {
  if (!storage) return NONE;
  try {
    const raw = storage.getItem(LAST_RUN_KEY);
    if (!raw) return NONE;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return NONE;
    const record = parsed as Record<string, unknown>;
    if (!isOutcome(record.outcome)) return NONE;
    return {
      outcome: record.outcome,
      jockey: typeof record.jockey === "string" ? record.jockey : null,
      grade: typeof record.grade === "number" ? record.grade : null,
      at: typeof record.at === "number" ? record.at : 0,
    };
  } catch {
    // A corrupt title-menu hint must never keep the player off the menu.
    return NONE;
  }
}

/** Write the last run. A failed write is ignored: the hint is a nicety. */
export function writeLastRun(
  storage: LastRunStorage | null | undefined,
  record: LastRunRecord,
): void {
  if (!storage) return;
  try {
    storage.setItem(LAST_RUN_KEY, JSON.stringify(record));
  } catch {
    // Quota / private mode: fall back to "none" next boot.
  }
}
