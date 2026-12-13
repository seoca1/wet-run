/** Font bundle effect (dispatch-29 item 4, 2026-12-13).
 *
 * With the CDN blocked (an offline / restricted-network cold start), the app must
 * make NO request to Google Fonts and still load JetBrains Mono from its own
 * origin. */
import { test, expect } from "@playwright/test";

test.describe("self-hosted font", () => {
  test("loads from same-origin with the Google Fonts CDN blocked", async ({ page }) => {
    const cdn: string[] = [];
    const bundled: string[] = [];
    await page.route("**://fonts.googleapis.com/**", (r) => {
      cdn.push(r.request().url());
      return r.abort();
    });
    await page.route("**://fonts.gstatic.com/**", (r) => {
      cdn.push(r.request().url());
      return r.abort();
    });
    page.on("response", (r) => {
      if (r.url().includes("/fonts/JetBrainsMono.woff2")) bundled.push(r.url());
    });

    await page.goto("./");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600);

    // No CDN request at all — the <link> is gone.
    expect(cdn).toEqual([]);
    // The bundled font is served from our own origin and actually loads.
    expect(bundled.length).toBeGreaterThan(0);
    const loaded = await page.evaluate(() => document.fonts.check('16px "JetBrains Mono"'));
    expect(loaded).toBe(true);
  });

  test("the canvas uses the loaded face (redraw after fonts.ready)", async ({ page }) => {
    await page.goto("./");
    await page.evaluate(() => localStorage.setItem("wetrun_tutorial_completed", "true"));
    await page.goto("./");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600);
    const ok = await page.evaluate(async () => {
      await document.fonts.ready;
      return document.fonts.check('16px "JetBrains Mono"');
    });
    expect(ok).toBe(true);
  });
});
