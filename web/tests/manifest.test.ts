/** Manifest sanity (dispatch-26 item 3, 2026-12-13).
 *
 * The web app is portrait-first on phones (the layered layout), so a locked
 * `landscape` PWA orientation forced the installed app sideways. */
import { describe, it, expect } from "vitest";
import manifest from "../public/manifest.json" with { type: "json" };

describe("web manifest", () => {
  it("does not lock the installed app to landscape", () => {
    expect((manifest as { orientation?: string }).orientation).not.toBe("landscape");
    expect((manifest as { orientation?: string }).orientation).toBe("portrait");
  });
});
