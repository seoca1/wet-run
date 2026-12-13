/** Font bundle (dispatch-29 item 4, 2026-12-13).
 *
 * JetBrains Mono must be self-hosted: a CDN link left an offline / blocked-network
 * cold start on a fallback face whose glyphs read differently. */
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const INDEX = fileURLToPath(new URL("../index.html", import.meta.url));
const FONT = fileURLToPath(new URL("../public/fonts/JetBrainsMono.woff2", import.meta.url));

describe("font bundle", () => {
  it("index.html no longer pulls the font from a CDN", () => {
    const html = readFileSync(INDEX, "utf8");
    expect(html).not.toContain("fonts.googleapis.com");
    expect(html).not.toContain("fonts.gstatic.com");
    expect(html).toContain("./fonts/JetBrainsMono.woff2");
  });

  it("ships a valid self-hosted woff2", () => {
    expect(existsSync(FONT)).toBe(true);
    expect(readFileSync(FONT).subarray(0, 4).toString("latin1")).toBe("wOF2");
  });
});
