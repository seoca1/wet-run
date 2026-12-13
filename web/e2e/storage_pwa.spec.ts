/** Storage / PWA display errors (dispatch-26 item 3, 2026-12-13).
 *
 * The settings screen rendered the sync "not yet fetched" quota placeholder as
 * "[ Storage API unavailable ]" because the async fetch was never wired. In a
 * browser WITH the Storage API the row must show real usage, not unavailable.
 */
import { test, expect, type Page } from "@playwright/test";
import { ensureMenu, gotoMenuOption } from "./menu-nav";

const quotaState = (page: Page): Promise<string | null> =>
  page.evaluate(
    () =>
      (
        window as unknown as {
          wetrun?: { getSettingsState?: () => { storageQuota?: { state?: string } } };
        }
      ).wetrun?.getSettingsState?.()?.storageQuota?.state ?? null,
  );

test.describe("settings — storage / PWA display", () => {
  test("the storage row resolves to a real quota, not the placeholder", async ({ page }) => {
    await page.goto("./");
    await page.evaluate(() => localStorage.setItem("wetrun_tutorial_completed", "true"));
    await page.goto("./");
    await page.waitForLoadState("networkidle");
    await ensureMenu(page);
    await gotoMenuOption(page, "settings");
    await page.keyboard.press("Enter");
    // navigator.storage.estimate() exists in Chromium → the async fetch lands.
    await expect.poll(() => quotaState(page), { timeout: 8000 }).toBe("ok");
  });

  test("the manifest does not lock the installed app to landscape", async ({ request }) => {
    const res = await request.get("./manifest.json");
    expect(res.ok()).toBe(true);
    const manifest = (await res.json()) as { orientation?: string };
    expect(manifest.orientation).toBe("portrait");
  });
});
