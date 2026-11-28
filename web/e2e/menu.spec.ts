/** Main menu E2E test (Tier 4).
 *
 * Verifies that the main menu renders on boot, navigation works, and
 * NEW_RUN -> MISSION_SELECT transition works. Also verifies stub screens
 * render for Tier 5+ options.
 */
import { test, expect } from "@playwright/test";
import { openMissionSelect } from "./menu-nav";

test.describe("Main Menu", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("./");
    await page.evaluate(() => {
      localStorage.setItem("wetrun_tutorial_completed", "true");
      localStorage.removeItem("wetrun_tutorial_step");
    });
    await page.goto("./");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(500);
  });

  test("main menu renders on boot", async ({ page }) => {
    const screen = await page.evaluate(() => {
      const w = window as unknown as { wetrun?: { getScreen(): string } };
      return w.wetrun?.getScreen();
    });
    expect(screen).toBe("menu");

    await expect(page.locator("canvas#game-canvas")).toBeVisible();

    const canvasInfo = await page.evaluate(() => {
      const c = document.getElementById("game-canvas") as HTMLCanvasElement | null;
      if (!c) return null;
      return { width: c.width, height: c.height };
    });
    expect(canvasInfo).not.toBeNull();
  });

  test("NEW_RUN option navigates to mission select", async ({ page }) => {
    await openMissionSelect(page);

    const screen = await page.evaluate(() => {
      const w = window as unknown as { wetrun?: { getScreen(): string } };
      return w.wetrun?.getScreen();
    });
    expect(screen).toBe("mission_select");
  });

  test("ESC from mission select returns to main menu", async ({ page }) => {
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);

    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);

    const screen = await page.evaluate(() => {
      const w = window as unknown as { wetrun?: { getScreen(): string } };
      return w.wetrun?.getScreen();
    });
    expect(screen).toBe("menu");
  });

  test("stubs are not destinations: the menu omits them", async ({ page }) => {
    // ADR-0354: a row whose screen is "Coming soon" pollutes the inventory, so
    // the registry hides unimplemented destinations. A fresh profile therefore
    // sees only the implemented rows; HELP/CREDITS/HALL/ENDINGS/STATS are absent.
    const keys: string[] = await page.evaluate(() => {
      const w = window as unknown as { wetrun?: { getMenuOptionKeys(): string[] } };
      return w.wetrun?.getMenuOptionKeys?.() ?? [];
    });
    for (const stub of ["help", "credits", "hall_of_dead", "endings", "stats"]) {
      expect(keys).not.toContain(stub);
    }
    expect(keys).toContain("new_run");
    expect(keys).toContain("settings");
  });
});