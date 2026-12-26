import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { readFileSync } from 'node:fs';

const map = JSON.parse(readFileSync('public/data/maps/oakhaven.json', 'utf8')) as { rows: string[]; legend: Record<string, { blocked?: boolean }> };
const KEYS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const;
type Dir = keyof typeof KEYS;

/** Fails the running test on any console error, missing text or failed request. */
export function watchProblems(): void {
  let problems: string[] = [];
  test.beforeEach(({ page }) => {
    problems = [];
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' || /^(Missing translation|Audio unavailable)/.test(m.text())) problems.push(m.text()); });
    page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
  });
  test.afterEach(() => expect(problems).toEqual([]));
}

export const shot = (page: Page, info: TestInfo, name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
/** Stops the game clock, which must be installed before the page loads. From then on time moves only with `page.clock.runFor`, so a slow machine plays like a fast one. */
export async function stopTime(page: Page): Promise<void> {
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
}
export const world = (page: Page) => page.locator('.screen-world');
export const combat = (page: Page) => page.locator('.screen-combat');
export const press = (page: Page, dir: Dir) => page.keyboard.press(KEYS[dir], { delay: 50 });

export async function enterVillage(page: Page, seed: number, xp = 0): Promise<void> {
  await page.goto(`/?seed=${seed}&xp=${xp}`);
  await page.getByRole('button', { name: 'Gioca come Ospite' }).click();
  await page.getByRole('button', { name: "Inizia l'avventura" }).click();
  await page.getByTestId('speed').click();
  await page.getByRole('button', { name: 'Salta' }).click();
  await page.getByRole('button', { name: 'Salta la scena' }).click();
  await expect(page.locator('.screen-message')).toBeVisible();
}
export async function dismissMessages(page: Page): Promise<void> {
  while (await page.locator('.screen-message').count()) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(60);
  }
}
export const position = (page: Page) => world(page).evaluate((el: HTMLElement) => ({ x: Number(el.dataset.x), y: Number(el.dataset.y) }));

type Grid = { rows: string[]; legend: Record<string, { blocked?: boolean }> };

export function route(from: { x: number; y: number }, to: { x: number; y: number }, grid: Grid = map): Dir[] {
  const seen = new Map<string, Dir[]>([[`${from.x},${from.y}`, []]]);
  const queue = [from];
  for (const p of queue) {
    const path = seen.get(`${p.x},${p.y}`)!;
    if (p.x === to.x && p.y === to.y) return path;
    for (const dir of Object.keys(STEP) as Dir[]) {
      const next = { x: p.x + STEP[dir][0], y: p.y + STEP[dir][1] };
      const key = `${next.x},${next.y}`;
      if (seen.has(key) || (grid.legend[grid.rows[next.y]?.[next.x]] ?? { blocked: true }).blocked) continue;
      seen.set(key, [...path, dir]);
      queue.push(next);
    }
  }
  throw new Error('No route');
}
/** Walks towards a tile. Returns false when a fight starts on the way. */
export async function walkTo(page: Page, to: { x: number; y: number }, grid?: Grid): Promise<boolean> {
  let settled = false;
  for (let i = 0; i < 200; i++) {
    // One atomic read: a fight can replace the map at any moment.
    const at = await world(page).evaluateAll((els) => els.map((el) => ({ x: Number((el as HTMLElement).dataset.x), y: Number((el as HTMLElement).dataset.y) }))[0]);
    if (!at) return false;
    const path = route(at, to, grid);
    if (!path.length) {
      // A buffered press may still move the hero, so arrival counts once two reads agree.
      if (settled) return true;
      settled = true;
      await page.waitForTimeout(250);
      continue;
    }
    settled = false;
    // Something found on the way opens a message that holds the hero still.
    await dismissMessages(page);
    await press(page, path[0]);
    // The position changes when the step ends. A blocked step never ends, so the wait is short.
    await page.waitForFunction(({ x, y }) => {
      const el = document.querySelector<HTMLElement>('.screen-world');
      return !el || Number(el.dataset.x) !== x || Number(el.dataset.y) !== y;
    }, at, { timeout: 400 }).catch(() => {});
  }
  throw new Error('Walk took too long');
}
/** Walks into the south-east tall grass until a fight starts. Only rats live on this way, and the seed decides when one appears. */
export async function meetRat(page: Page): Promise<void> {
  if (!(await walkTo(page, { x: 17, y: 18 }))) return;
  while (await walkTo(page, { x: 20, y: 22 }) && await walkTo(page, { x: 22, y: 23 }));
}
/** Attacks until the fight is over, drinking a potion when hurt. */
export async function fight(page: Page): Promise<void> {
  await expect(combat(page)).toBeVisible();
  while (await combat(page).count()) {
    const attack = page.getByRole('button', { name: 'Attacca' });
    if (await attack.isVisible()) {
      const hp = Number(/PF (\d+)/.exec((await page.locator('.plate-player').textContent()) ?? '')?.[1]);
      if (hp <= 3) {
        await page.getByRole('button', { name: 'Oggetto' }).click();
        const potion = page.getByRole('button', { name: /Pozione curativa minore/ });
        if (await potion.count()) await potion.click();
        else await attack.click();
      } else await attack.click();
    } else await page.keyboard.press('Enter');
    await page.waitForTimeout(40);
  }
  await expect(world(page)).toBeVisible();
}

/** Recipes of an artisan. */
export const bench = (page: Page, artisan = "Nerina l'alchimista") => page.getByRole('dialog', { name: artisan, exact: true });
/** Talks to the artisan in front of the hero. A slow computer may drop the first press, while the village is still loading. */
export async function openBench(page: Page, artisan?: string): Promise<void> {
  await expect(async () => {
    if (!(await bench(page, artisan).count())) await page.keyboard.press('Enter');
    await expect(bench(page, artisan)).toBeVisible({ timeout: 2000 });
  }).toPass();
}

/** Signs in as a player with a verified address before the game loads. */
export async function signedIn(page: Page, address = '/', email = 'ann@example.com'): Promise<void> {
  await page.addInitScript((who) => {
    if (!localStorage.getItem('fake-cloud')) localStorage.setItem('fake-cloud', JSON.stringify({ signedIn: who, offline: false, accounts: { [who]: { password: 'secret1', verified: true, slots: {} } } }));
  }, email);
  await page.goto(address);
}

/** The game in the first slot of the signed-in player, as the online service holds it. */
export const stored = (page: Page) => page.evaluate(() => JSON.parse(JSON.parse(localStorage.getItem('fake-cloud')!).accounts['ann@example.com'].slots['1'].state).session as { xp: number; beaten: string[]; position: { biome: string } });

export async function openPause(page: Page): Promise<void> {
  await expect(world(page).or(combat(page))).toBeVisible();
  await expect(async () => {
    if (!(await page.getByRole('dialog', { name: 'Pausa', exact: true }).count())) await page.keyboard.press('m');
    await expect(page.getByRole('dialog', { name: 'Pausa', exact: true })).toBeVisible({ timeout: 2000 });
  }).toPass();
}

/** Outcome of the last request on the page in front. A page below it can have one too. */
export const outcome = (page: Page) => page.locator('.screen:not([inert]) .form-status');

/** Saves the game in progress from the pause menu, and stays on the list. */
export async function saveAs(page: Page, slot: number, name: string): Promise<void> {
  await openPause(page);
  await page.getByRole('button', { name: 'Salva partita', exact: true }).click();
  await page.locator('.slot').nth(slot).click();
  await page.getByRole('textbox', { name: 'Nome della partita' }).fill(name);
  await page.keyboard.press('Enter');
  await expect(outcome(page)).toHaveText(`«${name}» è salvata.`);
}
