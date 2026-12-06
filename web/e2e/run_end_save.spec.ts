/** ADR-0252 — the autosave reflects committed state, and a finished run ends.
 *
 * Owner: "맵에서 보스를 쓰러뜨린후 이동하려니 또 보스가 나와서 회복 못하고
 * 패배하게 되던데." Boot mission Aleph Fragment: 0 → 25 → 16 → 18 (ICE) →
 * 20 (boss; its only exit is 18).
 *
 * Input is real keys throughout. The one assist: after BREACH the ICE are
 * left on 1 HP before the first program key, so a win does not depend on
 * the combat dice (the save timing is what is under test, not the fight).
 * The autosave is read straight from IndexedDB and decoded here.
 */
import { expect, test, type Page } from "@playwright/test";
import LZString from "lz-string";
import { ensureMenu, openMissionSelect, launchRun } from "./menu-nav";

interface Snap {
  readonly runPhase: string;
  readonly phase: string;
  readonly cur: number;
  readonly hp: number;
  readonly credits: number;
  readonly cleared: readonly number[];
  readonly decision: string | null;
  readonly selected: number | null;
}
interface Slot {
  readonly currentNodeIndex?: number;
  readonly clearedEncounterNodes?: readonly number[];
  readonly playerHp: number;
  readonly playerCredits: number;
}
interface Hook {
  state: {
    runPhase: string;
    phase: string;
    currentNodeIndex: number;
    selectedMatrixNodeIndex?: number | null;
    encounterDecision?: { selectedVerb: string | null } | null;
    player: { hp: number; credits: number };
    clearedEncounterNodes?: number[];
    iceRoster: Array<{ hp: number }>;
    deck: unknown[];
  } | null;
  getScreen(): string;
  getPhase(): string | null;
}
const hook = (): Hook => (window as unknown as { wetrun: Hook }).wetrun;

async function snap(page: Page): Promise<Snap | null> {
  return page.evaluate(() => {
    const s = (window as unknown as { wetrun: Hook }).wetrun.state;
    if (!s) return null;
    return {
      runPhase: s.runPhase,
      phase: s.phase,
      cur: s.currentNodeIndex,
      hp: s.player.hp,
      credits: s.player.credits,
      cleared: s.clearedEncounterNodes ?? [],
      decision: s.encounterDecision ? (s.encounterDecision.selectedVerb ?? "open") : null,
      selected: s.selectedMatrixNodeIndex ?? null,
    };
  });
}

/** The autosave slot exactly as stored (IndexedDB `slots` / `slot_0`). */
async function readSlot(page: Page): Promise<Slot | null> {
  const raw = await page.evaluate(
    () =>
      new Promise<string | null>((resolve) => {
        const req = indexedDB.open("wetrun_save_v1");
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains("slots")) {
            db.close();
            resolve(null);
            return;
          }
          const get = db.transaction("slots", "readonly").objectStore("slots").get("slot_0");
          get.onsuccess = () => {
            db.close();
            const v = get.result as { json?: string } | undefined;
            resolve(v?.json ?? null);
          };
          get.onerror = () => {
            db.close();
            resolve(null);
          };
        };
        req.onerror = () => resolve(null);
      }),
  );
  if (raw === null) return null;
  const env = JSON.parse(raw) as { v?: number; c?: boolean; d?: string };
  const json =
    env.v === 2 ? (env.c ? LZString.decompressFromEncodedURIComponent(env.d ?? "") : env.d) : raw;
  return JSON.parse(json ?? "null") as Slot | null;
}

async function travel(page: Page, to: number): Promise<void> {
  for (let i = 0; i < 8; i += 1) {
    if ((await snap(page))?.selected === to) break;
    await page.keyboard.press("ArrowDown");
  }
  expect((await snap(page))?.selected).toBe(to);
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await snap(page))?.cur).toBe(to);
}

async function breachAndWin(page: Page): Promise<void> {
  for (let i = 0; i < 6; i += 1) {
    const verb = await page.evaluate(
      () => (window as unknown as { wetrun: Hook }).wetrun.state?.encounterDecision?.selectedVerb,
    );
    if (verb === "BREACH") break;
    await page.keyboard.press("ArrowDown");
  }
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await snap(page))?.runPhase).toBe("combat");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await snap(page))?.phase).toBe("combat");
  for (let i = 0; i < 20 && (await snap(page))?.runPhase === "combat"; i += 1) {
    await page.evaluate(() => {
      const game = (window as unknown as { wetrun: Hook }).wetrun;
      const s = game.state;
      if (!s) return;
      game.state = {
        ...s,
        iceRoster: s.iceRoster.map((ice) => ({ ...ice, hp: Math.min(ice.hp, 1) })),
      };
    });
    for (let row = 1; row <= 5 && (await snap(page))?.runPhase === "combat"; row += 1) {
      await page.keyboard.press(String(row));
    }
  }
  await expect.poll(async () => (await snap(page))?.runPhase).toBe("loot");
}

/** Dismiss a one-time beat card if one owns the screen (ADR-0317 3b). A card
 *  eats the next key, and a leg advance puts one up. */
async function dismissBeats(page: Page): Promise<void> {
  for (let i = 0; i < 3; i += 1) {
    const up = await page.evaluate(() => {
      const w = window as unknown as { wetrun?: { getBeatCard?(): unknown } };
      return (w.wetrun?.getBeatCard?.() ?? null) !== null;
    });
    if (!up) return;
    await page.keyboard.press("Enter");
    await page.waitForTimeout(60);
  }
}

/** Step one hop toward the boss node.
 *
 * The path used to be hardcoded (`25 → 16 → 18 → 20`), which held for one
 * mission's matrix. ADR-0315 slice 2 made a run a contract of three missions,
 * and each leg generates its own board, so the route is derived instead. */
async function hopTowardBoss(page: Page): Promise<void> {
  const info = await page.evaluate(() => {
    const st = (window as unknown as { wetrun: Hook }).wetrun.state;
    if (!st?.matrix) return null;
    const { nodes, bossNode } = st.matrix;
    const cur = st.currentNodeIndex;
    const adj = nodes[cur]?.adjacent ?? [];
    if (cur === bossNode) return { atBoss: true, next: -1, adj };
    const prev = new Map<number, number>();
    const queue: number[] = [cur];
    const seen = new Set<number>([cur]);
    while (queue.length > 0) {
      const at = queue.shift() as number;
      if (at === bossNode) break;
      for (const nx of nodes[at]?.adjacent ?? []) {
        if (seen.has(nx)) continue;
        seen.add(nx);
        prev.set(nx, at);
        queue.push(nx);
      }
    }
    let step = bossNode;
    while ((prev.get(step) ?? cur) !== cur) step = prev.get(step) as number;
    return { atBoss: false, next: step, adj };
  });
  if (info === null) throw new Error("hopTowardBoss: no matrix");
  if (info.atBoss) {
    await page.keyboard.press("Enter");
    await page.waitForTimeout(150);
    return;
  }
  for (let i = 0; i <= info.adj.length; i += 1) {
    const selected = await page.evaluate(
      () => (window as unknown as { wetrun: Hook }).wetrun.state?.selectedMatrixNodeIndex,
    );
    if (selected === info.next) break;
    await page.keyboard.press("ArrowDown");
  }
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
}

/** Play the run through to the ending, however many legs the contract holds. */
async function playToEnding(page: Page): Promise<void> {
  for (let guard = 0; guard < 400; guard += 1) {
    await dismissBeats(page);
    // ADR-0318 (a): legs 2+ open with the fixer's advance; ADR-0366: the
    // intermission behind it. ENTER takes the default row on both.
    const screen = await page.evaluate(() => (window as unknown as { wetrun: Hook }).wetrun.getScreen());
    if (screen === "contract_prep" || screen === "mission_intermission") {
      await page.keyboard.press("Enter");
      await page.waitForTimeout(80);
      continue;
    }
    const s = await snap(page);
    if (s === null) throw new Error("playToEnding: no state");
    if (s.runPhase === "ending") return;
    if (s.runPhase === "dead") throw new Error("playToEnding: flatlined");
    if (s.runPhase === "loot") {
      await page.keyboard.press("Enter");
      await page.waitForTimeout(150);
      continue;
    }
    if (s.runPhase === "combat" || s.decision) {
      await breachAndWin(page);
      continue;
    }
    await hopTowardBoss(page);
  }
  throw new Error("playToEnding: never reached the ending");
}

async function launch(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem("wetrun_tutorial_completed", "true");
    localStorage.setItem("wetrun_reduced_motion", "1");
  });
  await page.goto("./");
  await page.waitForFunction(() => (window as unknown as { wetrun?: Hook }).wetrun !== undefined);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const q = indexedDB.deleteDatabase("wetrun_save_v1");
        q.onsuccess = q.onerror = q.onblocked = () => resolve();
      }),
  );
  await page.reload();
  await page.waitForFunction(() => (window as unknown as { wetrun?: Hook }).wetrun !== undefined);
  await page.waitForTimeout(300);
  // NEW RUN → jockey select (ADR-0274) → mission select.
  await openMissionSelect(page);
  // mission select → PREP (ADR-0283) → matrix.
  await launchRun(page);
}

test("a committed move is in the next autosave", async ({ page }) => {
  await launch(page);
  await travel(page, 25);
  await expect
    .poll(async () => (await readSlot(page))?.currentNodeIndex, { timeout: 5000 })
    .toBe(25);
});

test("a combat win is in the autosave: cleared node, HP, credits", async ({ page }) => {
  await launch(page);
  for (const to of [25, 16, 18]) await travel(page, to);
  await breachAndWin(page);
  const live = await snap(page);
  expect(live?.cleared).toContain(18);
  await expect
    .poll(
      async () => {
        const slot = await readSlot(page);
        return (
          slot && {
            cleared: slot.clearedEncounterNodes,
            hp: slot.playerHp,
            credits: slot.playerCredits,
          }
        );
      },
      { timeout: 5000 },
    )
    .toEqual({ cleared: [18], hp: live?.hp, credits: live?.credits });
});

test("the ending returns to the title, ends the run, and CONTINUE cannot reopen it", async ({
  page,
}) => {
  await launch(page);
  // ADR-0315 slice 2: a run is a contract, so the ending only arrives once
  // every leg is finished. The walk is derived from each leg's board.
  await playToEnding(page);
  await expect.poll(async () => (await snap(page))?.runPhase).toBe("ending");
  // Reaching the ending retires the autosave.
  await expect.poll(() => readSlot(page), { timeout: 5000 }).toBeNull();
  await page.keyboard.press("Enter"); // ending → between-contract (ADR-0364 step 5)
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { wetrun: Hook }).wetrun.getScreen()))
    .toBe("between_contract");
  await page.keyboard.press("Enter"); // between-contract → title
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { wetrun: Hook }).wetrun.getScreen()))
    .toBe("menu");
  expect(await snap(page)).toBeNull();
  // No input reaches the ending afterwards.
  for (const k of ["Escape", "ArrowDown", "ArrowUp"]) {
    await page.keyboard.press(k);
    expect(await snap(page)).toBeNull();
  }
  // Reload: CONTINUE offers nothing — ADR-0315 hides it entirely when there is
  // no save, which is the strongest form of "it offers nothing".
  await page.reload();
  await page.waitForFunction(() => (window as unknown as { wetrun?: Hook }).wetrun !== undefined);
  await page.waitForTimeout(500);
  expect(await readSlot(page)).toBeNull();
  const menuKeys = await page.evaluate(() => {
    const w = window as unknown as { wetrun: Hook };
    return w.wetrun.getMenuOptionKeys();
  });
  expect(menuKeys).not.toContain("continue");
  await ensureMenu(page);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  expect(
    await page.evaluate(() => (window as unknown as { wetrun: Hook }).wetrun.getScreen()),
  ).not.toBe("run");
  expect(await snap(page)).toBeNull();
});
