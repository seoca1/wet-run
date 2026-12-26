/** An in-memory store for the core's storage port.
 *
 * The core asks for a `CoreStorage` rather than naming `localStorage`
 * (see `src/core/contract/storage.ts`), so a test hands it one of these
 * instead of the browser's global. Two reasons this is better than reaching
 * for `localStorage` in a test:
 *
 *  - a test that owns its store cannot leak into another test, and does not
 *    depend on the test environment providing a DOM;
 *  - a test can *inspect* the store afterwards, which is how the port's
 *    write behaviour is pinned.
 *
 * The same file also offers `failingStorage()` for the rule the port has to
 * honour: a store that throws is a store the core must survive.
 */
import type { CoreStorage } from "../../src/core/contract/storage";

/** A `CoreStorage` backed by a plain map. */
export interface MemoryStorage extends CoreStorage {
  /** The raw entries, so a test can assert on what was written. */
  readonly entries: Map<string, string>;
  /** Remove everything. */
  clear(): void;
}

/** A fresh in-memory store. */
export function memoryStorage(seed?: Record<string, string>): MemoryStorage {
  const entries = new Map<string, string>(Object.entries(seed ?? {}));
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
    removeItem: (key: string) => {
      entries.delete(key);
    },
    clear: () => entries.clear(),
  };
}

/**
 * A store that throws on every access — a blocked or quota-exceeded store.
 *
 * The core must treat this as "no storage": every read degrades to a
 * default and every write is allowed to fail silently.
 */
export function failingStorage(): CoreStorage {
  return {
    getItem: () => {
      throw new Error("storage unavailable");
    },
    setItem: () => {
      throw new Error("storage unavailable");
    },
    removeItem: () => {
      throw new Error("storage unavailable");
    },
  };
}
