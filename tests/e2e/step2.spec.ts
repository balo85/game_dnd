import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { readFileSync } from 'node:fs';

const map = JSON.parse(readFileSync('public/data/maps/oakhaven.json', 'utf8')) as { rows: string[]; legend: Record<string, { blocked?: boolean }> };
const KEYS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const;
type Dir = keyof typeof KEYS;

let problems: string[] = [];
test.beforeEach(({ page }) => {
  problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /^(Missing translation|Audio unavailable)/.test(m.text())) problems.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
});
test.afterEach(() => expect(problems).toEqual([]));

const shot = (page: Page, info: TestInfo, name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
const world = (page: Page) => page.locator('.screen-world');
const combat = (page: Page) => page.locator('.screen-combat');
const press = (page: Page, dir: Dir) => page.keyboard.press(KEYS[dir], { delay: 50 });

async function enterVillage(page: Page, seed: number): Promise<void> {
  await page.goto(`/?seed=${seed}`);
  await page.getByRole('button', { name: 'Gioca come Ospite' }).click();
  await page.getByRole('button', { name: "Inizia l'avventura" }).click();
  await page.getByTestId('speed').click();
  await page.getByRole('button', { name: 'Salta' }).click();
  await page.getByRole('button', { name: 'Salta il prologo' }).click();
  await expect(page.locator('.screen-message')).toBeVisible();
}
async function dismissMessages(page: Page): Promise<void> {
  while (await page.locator('.screen-message').count()) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(60);
  }
}
const position = (page: Page) => world(page).evaluate((el: HTMLElement) => ({ x: Number(el.dataset.x), y: Number(el.dataset.y) }));

function route(from: { x: number; y: number }, to: { x: number; y: number }): Dir[] {
  const seen = new Map<string, Dir[]>([[`${from.x},${from.y}`, []]]);
  const queue = [from];
  for (const p of queue) {
    const path = seen.get(`${p.x},${p.y}`)!;
    if (p.x === to.x && p.y === to.y) return path;
    for (const dir of Object.keys(STEP) as Dir[]) {
      const next = { x: p.x + STEP[dir][0], y: p.y + STEP[dir][1] };
      const key = `${next.x},${next.y}`;
      if (seen.has(key) || map.legend[map.rows[next.y]?.[next.x]]?.blocked !== undefined) continue;
      seen.set(key, [...path, dir]);
      queue.push(next);
    }
  }
  throw new Error('No route');
}
/** Walks towards a tile. Returns false when a fight starts on the way. */
async function walkTo(page: Page, to: { x: number; y: number }): Promise<boolean> {
  for (let i = 0; i < 120; i++) {
    if (await combat(page).count() || !(await world(page).count())) return false;
    const path = route(await position(page), to);
    if (!path.length) return true;
    await press(page, path[0]);
    await page.waitForTimeout(75);
  }
  throw new Error('Walk took too long');
}
/** Attacks until the fight is over, drinking a potion when hurt. */
async function fight(page: Page): Promise<void> {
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

test('walking, bumping and examining', async ({ page }, info) => {
  await enterVillage(page, 1);
  await shot(page, info, 'intro');
  await dismissMessages(page);
  await expect(world(page)).toContainText('Liv. 0');
  await expect(world(page)).toContainText('PF 8/8');
  await shot(page, info, 'village');
  const from = await position(page);
  if (info.project.name === 'mobile') {
    const pad = (await page.locator('.dpad').boundingBox())!;
    await page.touchscreen.tap(pad.x + pad.width / 2, pad.y + pad.height * 0.15);
  } else await press(page, 'up');
  await expect.poll(() => position(page)).toEqual({ x: from.x, y: from.y - 1 });
  // The well stands on x 12-13, y 8-9: the last step up is blocked.
  expect(await walkTo(page, { x: 13, y: 10 })).toBe(true);
  await press(page, 'up');
  await page.waitForTimeout(200);
  expect(await position(page)).toEqual({ x: 13, y: 10 });
  if (info.project.name === 'mobile') await page.locator('.round.a').tap();
  else await page.keyboard.press('Space');
  await expect(page.locator('.screen-message')).toContainText('pozzo');
  await shot(page, info, 'examine');
});

test('a fight shows dice, armor class and the four actions', async ({ page }, info) => {
  await enterVillage(page, 3);
  await dismissMessages(page);
  while (await walkTo(page, { x: 18, y: 14 }) && await walkTo(page, { x: 20, y: 14 }));
  await expect(combat(page)).toBeVisible();
  const attack = page.getByRole('button', { name: 'Attacca' });
  const confirm = () => (info.project.name === 'mobile' ? page.locator('.round.a').tap() : page.keyboard.press('Enter'));
  await expect(async () => { if (!(await attack.isVisible())) await confirm(); await expect(attack).toBeVisible({ timeout: 100 }); }).toPass();
  await expect(page.locator('.plate-enemy')).toContainText('CA 13');
  await page.waitForTimeout(400);
  await shot(page, info, 'actions');
  for (const b of await page.locator('.combat-actions .btn').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(48);

  await page.getByRole('button', { name: 'Capacità' }).click({ force: true });
  await expect(page.locator('.toast')).toHaveText('Un popolano non ha capacità speciali');
  await page.getByRole('button', { name: 'Oggetto' }).click();
  await expect(page.getByRole('button', { name: 'Pozione curativa minore x3' })).toBeVisible();
  await shot(page, info, 'items');
  await page.getByRole('button', { name: 'Indietro', exact: true }).click();

  await attack.click();
  await expect(page.locator('.die.d20')).toBeVisible();
  await expect(page.locator('.dice-math')).toHaveText(/^\d+ \+ 2 = \d+ contro CA 13$/);
  await shot(page, info, 'dice');
  const [, d20, total] = /^(\d+) \+ 2 = (\d+)/.exec((await page.locator('.dice-math').textContent())!)!.map(Number);
  expect(total).toBe(d20 + 2);
  await expect(page.locator('.dice-result')).toHaveText(d20 === 20 ? 'Colpo critico!' : d20 === 1 ? 'Fallimento critico!' : total >= 13 ? 'Colpito!' : 'Mancato');
});

test('fleeing or finishing a fight returns to the map', async ({ page }) => {
  await enterVillage(page, 5);
  await dismissMessages(page);
  while (await walkTo(page, { x: 18, y: 14 }) && await walkTo(page, { x: 20, y: 14 }));
  await expect(combat(page)).toBeVisible();
  while (await combat(page).count()) {
    const flee = page.getByRole('button', { name: 'Scappa' });
    if (await flee.isVisible()) await flee.click();
    else await page.keyboard.press('Enter');
    await page.waitForTimeout(40);
  }
  await expect(world(page)).toBeVisible();
});

test('the pause menu stops the world and quitting asks first', async ({ page }) => {
  await enterVillage(page, 1);
  await dismissMessages(page);
  await page.keyboard.press('m');
  await expect(page.getByRole('dialog', { name: 'Pausa' })).toBeVisible();
  const before = await position(page);
  await press(page, 'down');
  expect(await position(page)).toEqual(before);
  await page.getByRole('button', { name: 'Abbandona la partita' }).click();
  await expect(page.getByRole('dialog', { name: 'Abbandonare la partita?' })).toBeVisible();
  await page.getByRole('button', { name: 'Abbandona', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Gioca come Ospite' })).toBeVisible();
});

test('playing the village reaches level 1', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Same rules on every device');
  test.setTimeout(150_000);
  await enterVillage(page, 11);
  await dismissMessages(page);
  const done = page.getByRole('dialog', { name: 'Livello 1!' });
  const grass = [{ x: 20, y: 22 }, { x: 22, y: 23 }];
  for (let i = 0; !(await done.count()); i++) {
    if (!(await walkTo(page, grass[i % 2]))) {
      if (await combat(page).count() || !(await world(page).count())) await fight(page);
      await page.waitForTimeout(450);
      await dismissMessages(page);
    }
  }
  await shot(page, info, 'level-1');
  await page.getByRole('button', { name: 'Continua a esplorare' }).click();
  await expect(world(page)).toContainText('Liv. 1');
  await expect(world(page)).toContainText('Livello 1 raggiunto');
});

test('credits show the SRD licence notice', async ({ page }, info) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Crediti' }).click();
  const dialog = page.getByRole('dialog', { name: 'Crediti' });
  await expect(dialog).toContainText('https://creativecommons.org/licenses/by/4.0/legalcode');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.waitForTimeout(200);
  await shot(page, info, 'credits');
  await expect(dialog.getByRole('button')).toBeInViewport({ ratio: 1 });
  await dialog.getByRole('button').click();
  await expect(dialog).toHaveCount(0);
});
