/** Tutorial progression (dispatch-28, 2026-12-13).
 *
 * The first step had no `action`, so neither ENTER nor the pad's A advanced it —
 * in a fresh profile the tutorial stuck at 1/6. These run with a FRESH context
 * (empty localStorage), so the tutorial auto-opens on first boot.
 */
import { test, expect, type Page } from "@playwright/test";

const active = (page: Page): Promise<boolean> =>
  page.evaluate(() => (window as unknown as { wetrun?: { tutorialActive?: boolean } }).wetrun?.tutorialActive === true);

const openTutorial = async (page: Page): Promise<void> => {
  await page.goto("./");
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(
    () => (window as unknown as { wetrun?: { tutorialActive?: boolean } }).wetrun?.tutorialActive === true,
    null,
    { timeout: 8000 },
  );
};

test.describe("tutorial first-boot progression", () => {
  test("the first step advances on ENTER (the canvas changes)", async ({ page }) => {
    await openTutorial(page);
    const before = await page.locator("#game-canvas").screenshot();
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    const after = await page.locator("#game-canvas").screenshot();
    // Stuck at 1/6 would leave the frame identical.
    expect(Buffer.compare(before, after)).not.toBe(0);
  });

  test("the tutorial runs to the end and closes on ENTER", async ({ page }) => {
    await openTutorial(page);
    for (let i = 0; i < 8 && (await active(page)); i += 1) {
      await page.keyboard.press("Enter");
      await page.waitForTimeout(200);
    }
    await expect.poll(() => active(page), { timeout: 8000 }).toBe(false);
  });

  test("the pad's A advances the tutorial on touch", async ({ page }) => {
    test.skip(test.info().project.name !== "mobile-portrait-chromium", "the pad is touch-only");
    await openTutorial(page);
    const a = page.locator("#wetrun-gamepad-root button", { hasText: "A" });
    for (let i = 0; i < 8 && (await active(page)); i += 1) {
      await a.first().click();
      // The virtual pad's pointerdown gate drops a second press within 250 ms
      // (src/input/touch.ts appendButton); stay clear of that window.
      await page.waitForTimeout(350);
    }
    await expect.poll(() => active(page), { timeout: 8000 }).toBe(false);
  });
});
