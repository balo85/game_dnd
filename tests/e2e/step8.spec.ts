import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { chooseClass, completeBiome, createSession, grantXp, travel } from '../../src/core/session';
import { seededRng } from '../../src/rules/dice';
import { bench, openBench, position, press, shot, stopTime, walkTo, watchProblems, world } from './helpers';
import { data, fast } from './journey';

watchProblems();

const village = JSON.parse(readFileSync('public/data/maps/oakhaven.json', 'utf8')) as { rows: string[]; legend: Record<string, { blocked?: boolean }>; npcs: { x: number; y: number }[] };
/** The village with its people as obstacles. */
const grid = { legend: village.legend, rows: village.rows.map((r, y) => [...r].map((c, x) => (village.npcs.some((n) => n.x === x && n.y === y) ? 'T' : c)).join('')) };
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const brew = (page: Page) => page.locator('.screen-brew');
const result = (page: Page) => page.locator('.work-result');

/** Slow computers need several real seconds for one second of simulated clock. */
const TIMED = 120_000;

async function arrive(page: Page, step = 8): Promise<void> {
  await page.goto(`/?step=${step}&seed=3`);
  await expect(world(page)).toBeVisible();
  await page.waitForTimeout(500);
  await fast(page);
}

/** Distance from the needle to the middle of the green zone, and how much is cooked. */
const gauge = (page: Page) => brew(page).evaluate((el) => {
  const left = (sel: string, key: 'left' | 'width') => parseFloat(el.querySelector<HTMLElement>(sel)!.style[key]) / 100;
  return { gap: left('.zone', 'left') + left('.zone', 'width') / 2 - left('.needle', 'left'), held: left('.work-progress i', 'width') * 100 };
});

async function start(page: Page, potion: RegExp, title: string): Promise<void> {
  await bench(page).getByRole('button', { name: potion }).click();
  await dialog(page, title).getByRole('button', { name: 'Prepara', exact: true }).click();
  await expect(brew(page)).toBeVisible();
}

test('brew a good potion by dragging and stirring in circles', async ({ page }, info) => {
  test.setTimeout(TIMED);
  await page.clock.install();
  await arrive(page);
  await shot(page, info, 'bench');
  await openBench(page);
  await expect(bench(page)).toContainText('Erba rossa 6/1 · Acqua pura 5/1');
  await page.waitForTimeout(100);
  await shot(page, info, 'recipes');
  await bench(page).getByRole('button', { name: /Pozione curativa maggiore/ }).click();
  await expect(page.getByRole('status').last()).toHaveText('Prima completa: Cimitero Maledetto');
  await bench(page).getByRole('button', { name: /Antidoto/ }).click();
  await expect(page.getByRole('status').last()).toHaveText('Ti mancano degli ingredienti');
  await start(page, /Pozione curativa minore/, 'Pozione curativa minore');
  await page.waitForTimeout(100);
  await shot(page, info, 'ingredients');
  const pot = (await page.locator('.pot').boundingBox())!;
  const centre = { x: pot.x + pot.width / 2, y: pot.y + pot.height / 2 };
  const herb = (await brew(page).getByRole('button', { name: 'Erba rossa' }).boundingBox())!;
  await page.mouse.move(herb.x + herb.width / 2, herb.y + herb.height / 2);
  await page.mouse.down();
  await page.mouse.move(centre.x, centre.y, { steps: 6 });
  await page.mouse.up();
  await expect(brew(page).getByRole('button', { name: 'Erba rossa' })).toHaveCount(0);
  await brew(page).getByRole('button', { name: 'Acqua pura' }).click();
  await expect(brew(page)).toContainText('Mescola più veloce!');

  // Circles, faster or slower to stay in the zone.
  const at = (turns: number) => [centre.x + Math.cos(turns * Math.PI * 2) * pot.width * 0.2, centre.y + Math.sin(turns * Math.PI * 2) * pot.width * 0.2] as const;
  await page.mouse.move(...at(0));
  await page.mouse.down();
  await stopTime(page);
  const tick = 50;
  let turns = 0;
  let pictured = false;
  while (!(await result(page).count())) {
    const { gap, held } = await gauge(page);
    turns += Math.max(0, 0.9 + gap * 6) * (tick / 1000);
    await page.mouse.move(...at(turns));
    await page.clock.runFor(tick);
    if (!pictured && held > 40) {
      pictured = true;
      await shot(page, info, 'stirring');
    }
  }
  await page.mouse.up();
  await page.clock.resume();
  await expect(result(page)).toContainText(/Standard|Capolavoro!/);
  await page.waitForTimeout(500);
  await shot(page, info, 'good');
  await page.keyboard.press('Enter');
  await expect(bench(page)).toContainText('Erba rossa 5/1 · Acqua pura 4/1');
  await page.keyboard.press('Escape');
  await page.keyboard.press('i');
  await expect(dialog(page, 'Zaino')).toContainText('Pozione curativa minore');
  await page.waitForTimeout(100);
  await shot(page, info, 'bag');
});

test('brew with the keyboard, then give up a potion', async ({ page }, info) => {
  test.setTimeout(TIMED);
  await page.clock.install();
  await arrive(page, 9);
  const size = page.viewportSize()!;
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 568 });
  await openBench(page);
  await start(page, /Pozione curativa maggiore/, 'Pozione curativa maggiore');
  await expect(page.locator('.piece')).toHaveCount(6);
  await page.waitForTimeout(150);
  await shot(page, info, 'six-pieces');
  for (const b of await page.locator('.piece').all()) await expect(b).toBeInViewport({ ratio: 1 });
  for (let i = 0; i < 6; i++) await page.keyboard.press('Enter');
  await stopTime(page);
  for (let presses = 0; !(await result(page).count());) {
    if ((await gauge(page)).gap > 0) await page.keyboard.press(presses++ % 2 ? 'a' : 'd');
    await page.clock.runFor(80);
    if (presses === 12) {
      await shot(page, info, 'keyboard');
      await expect(brew(page).getByRole('button', { name: 'Mescola' })).toBeInViewport({ ratio: 1 });
    }
  }
  await page.clock.resume();
  await expect(result(page)).toBeVisible();
  await page.waitForTimeout(500);
  await shot(page, info, 'result');
  await page.getByRole('button', { name: 'Continua' }).click();
  await page.setViewportSize(size);
  await expect(bench(page)).toContainText('Fungo lunare 3/1');

  // Leaving before the pot is on costs nothing. Leaving later loses the ingredients.
  await start(page, /Pozione curativa minore/, 'Pozione curativa minore');
  await page.keyboard.press('Escape');
  await expect(bench(page)).toContainText('Erba rossa 7/1');
  await start(page, /Pozione curativa minore/, 'Pozione curativa minore');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await expect(dialog(page, 'Lasciare il lavoro?')).toBeVisible();
  await page.getByRole('button', { name: 'Lascia', exact: true }).click();
  await expect(bench(page)).toContainText('Erba rossa 6/1');
});

test('stirring too fast burns the potion', async ({ page }, info) => {
  test.setTimeout(TIMED);
  await page.clock.install();
  await arrive(page);
  await openBench(page);
  await start(page, /Pozione curativa minore/, 'Pozione curativa minore');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await stopTime(page);
  for (let i = 0; !(await result(page).count()); i++) {
    await page.keyboard.press(i % 2 ? 'a' : 'd');
    await page.clock.runFor(40);
    if (i === 25) await shot(page, info, 'burning');
  }
  await page.clock.resume();
  await expect(result(page)).toContainText('La pozione è bruciata. Ingredienti persi.');
  await page.waitForTimeout(500);
  await shot(page, info, 'ruined');
  await page.keyboard.press('Enter');
  await expect(bench(page)).toContainText('Erba rossa 5/1 · Acqua pura 4/1');
  await page.keyboard.press('Escape');
  await page.keyboard.press('i');
  await expect(dialog(page, 'Zaino').getByRole('button', { name: /Pozione curativa minore/ })).toHaveCount(1);
});

test('break a crate and pick flowers', async ({ page }, info) => {
  await arrive(page);
  await walkTo(page, { x: 10, y: 12 }, grid);
  await shot(page, info, 'crate');
  // A tap on the crate next to the hero: the tile to the left on screen.
  const stage = (await page.locator('.stage').boundingBox())!;
  const hero = await position(page);
  expect(hero).toEqual({ x: 10, y: 12 });
  const unit = stage.width / 360;
  const at = { x: stage.x + (10 * 32 - 32 + 16 - await cameraX(page)) * unit, y: stage.y + stage.height / 2 };
  for (let i = 0; i < 4 && !(await page.locator('.notices p').count()); i++) {
    await page.mouse.click(at.x, at.y);
    await page.waitForTimeout(120);
  }
  await expect(page.locator('.notices')).toContainText('Legno');
  await shot(page, info, 'loot');
  // The tile is free now.
  await press(page, 'left');
  await page.waitForTimeout(300);
  expect(await position(page)).toEqual({ x: 9, y: 12 });

  const flower = flowers()[0];
  await walkTo(page, { x: flower.x, y: flower.y - 1 }, grid);
  await press(page, 'down');
  await expect(page.locator('.notices')).toContainText('Erba rossa');
  await page.keyboard.press('i');
  await expect(dialog(page, 'Zaino').getByRole('button', { name: /Erba rossa/ })).toContainText(/x[78]/);
  await dialog(page, 'Zaino').getByRole('button', { name: /Erba rossa/ }).click();
  await dialog(page, 'Erba rossa').getByRole('button', { name: 'Butta tutto', exact: true }).click();
  await expect(dialog(page, 'Zaino')).not.toContainText('Erba rossa');
});

/** Red flowers left in the village that `?step=8&seed=3` opens. */
function flowers(): { x: number; y: number }[] {
  const s = createSession(data, seededRng(3));
  grantXp(s, data, data.levels[1]);
  chooseClass(s, data, 'warrior');
  grantXp(s, data, data.levels[2] - s.xp);
  travel(s, data, 'whispering_woods');
  s.questItems.push('sunwood_emblem');
  completeBiome(s, data);
  for (const place of ['dawn_shrine', 'sunlit_meadows', 'village_outskirts']) travel(s, data, place);
  return village.rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === 'h' && !s.gathered.includes(`${x},${y}`) ? [{ x, y }] : [])));
}

/** Left edge of the camera, which follows the hero inside the map. */
async function cameraX(page: Page): Promise<number> {
  const { x } = await position(page);
  return Math.min(Math.max(x * 32 + 16 - 180, 0), village.rows[0].length * 32 - 360);
}
