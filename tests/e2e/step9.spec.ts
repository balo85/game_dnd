import { expect, test, type Page } from '@playwright/test';
import { shot, stopTime, watchProblems, world } from './helpers';
import { data, fast } from './journey';

watchProblems();

const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const bench = (page: Page) => dialog(page, 'Banco da lavoro');
const result = (page: Page) => page.locator('.work-result');

/** Slow computers need several real seconds for one second of simulated clock. */
const TIMED = 120_000;

async function arrive(page: Page, query = ''): Promise<void> {
  test.setTimeout(TIMED);
  await page.clock.install();
  await page.goto(`/?step=9&seed=3${query}`);
  await expect(world(page)).toBeVisible();
  await page.waitForTimeout(500);
  await fast(page);
  await page.keyboard.press('Enter');
  await expect(bench(page)).toBeVisible();
}

async function start(page: Page, trade: string, item: string): Promise<void> {
  await bench(page).getByRole('button', { name: trade, exact: true }).click();
  await bench(page).getByRole('button', { name: new RegExp(`^${item}`) }).click();
  await dialog(page, item).getByRole('button', { name: 'Prepara', exact: true }).click();
  await expect(page.locator('.screen-work')).toBeVisible();
  await page.waitForTimeout(100);
}

/** Drags the first ingredient onto the work, then adds the others with the keyboard. */
async function lay(page: Page, target: '.cloth' | '.anvil'): Promise<void> {
  const pieces = page.locator('.piece');
  const count = await pieces.count();
  for (const b of await pieces.all()) await expect(b).toBeInViewport({ ratio: 1 });
  const from = (await pieces.first().boundingBox())!;
  const to = (await page.locator(target).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(pieces).toHaveCount(count - 1);
  for (let left = count - 1; left > 0; left--) {
    await page.keyboard.press('Enter');
    await expect(pieces).toHaveCount(left - 1);
  }
}

/** Follows the outline with the mouse, along with the slide of the cloth. */
async function sew(page: Page, pattern: string, onHalf: () => Promise<unknown>): Promise<void> {
  const { points } = data.patterns[pattern];
  const path = [...points, points[0]].flatMap(([x, y], i, all) => {
    const [a, b] = all[Math.min(i + 1, all.length - 1)];
    const steps = Math.max(1, Math.ceil(Math.hypot(a - x, b - y) / 0.03));
    return Array.from({ length: steps }, (_, k) => [x + ((a - x) * k) / steps, y + ((b - y) * k) / steps]);
  });
  // The drawing slides, so its box always tells where the outline is.
  const place = async ([x, y]: number[]) => {
    const box = (await page.locator('.cloth svg').boundingBox())!;
    return [box.x + x * box.width, box.y + y * box.width] as const;
  };
  await stopTime(page);
  await page.mouse.move(...(await place(path[0])));
  await page.mouse.down();
  for (const [i, p] of path.entries()) {
    if (await result(page).count()) break;
    await page.clock.runFor(32);
    await page.mouse.move(...(await place(p)));
    if (i === Math.floor(path.length / 2)) await onHalf();
  }
  await page.mouse.up();
  await page.clock.resume();
}

/** Strikes each time the ring closes, with the button or on the glowing spot. */
async function hammer(page: Page, how: 'button' | 'spot', onReady?: () => Promise<unknown>): Promise<void> {
  let pictured = false;
  while (!(await result(page).count())) {
    const spot = await page.evaluate(() => {
      const el = document.querySelector<HTMLElement>('.spot:not([hidden])');
      if (!el) return null;
      const box = el.getBoundingClientRect();
      return { gap: Number(el.style.getPropertyValue('--gap')), x: box.x + box.width / 2, y: box.y + box.height / 2 };
    });
    if (spot && spot.gap < 0.03) {
      if (!pictured) await onReady?.();
      pictured = true;
      await page.locator(how === 'spot' ? '.anvil' : '.strike').dispatchEvent('pointerdown', { clientX: spot.x, clientY: spot.y });
    }
    await page.clock.runFor(!spot || spot.gap > 0.25 ? 150 : 32);
  }
  await page.clock.resume();
}

test('sew a leather armor and wear it', async ({ page }, info) => {
  await arrive(page);
  await bench(page).getByRole('button', { name: 'Sartoria', exact: true }).click();
  await page.waitForTimeout(100);
  await shot(page, info, 'tailoring');
  await start(page, 'Sartoria', 'Armatura di cuoio');
  await shot(page, info, 'cloth');
  await lay(page, '.cloth');
  await shot(page, info, 'outline');
  await sew(page, 'jerkin', () => shot(page, info, 'sewing'));
  await expect(result(page)).toContainText('Capolavoro!');
  await expect(result(page)).toContainText('CA 12 + Des');
  await page.waitForTimeout(500);
  await shot(page, info, 'armor');
  await page.keyboard.press('Enter');
  await expect(bench(page)).toContainText('Pelliccia di lupo 6/4');
  await page.keyboard.press('Escape');
  await page.keyboard.press('i');
  await dialog(page, 'Zaino').getByRole('button', { name: /^Armatura di cuoio/ }).click();
  await page.getByRole('button', { name: 'Equipaggia', exact: true }).click();
  await expect(dialog(page, 'Zaino').getByRole('button', { name: /^Armatura di cuoio/ })).toContainText('Torso');
});

test('a major outline slides, and the keys can sew it too', async ({ page }, info) => {
  await arrive(page);
  await start(page, 'Sartoria', 'Zaino da avventuriero');
  await lay(page, '.cloth');
  await sew(page, 'pack', () => shot(page, info, 'sliding'));
  await expect(result(page)).toContainText(/Standard|Capolavoro!/);
  await page.waitForTimeout(500);
  await page.keyboard.press('Enter');

  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 568 });
  await start(page, 'Sartoria', 'Cappuccio di cuoio');
  await shot(page, info, 'cloth-small');
  await lay(page, '.cloth');
  await expect(page.getByRole('button', { name: 'Cuci con le frecce' })).toBeInViewport({ ratio: 1 });
  await stopTime(page);
  await page.keyboard.press('Enter');
  await page.keyboard.down('ArrowUp');
  await page.clock.runFor(700);
  await page.keyboard.up('ArrowUp');
  await expect(page.locator('.work-hint')).toHaveText("Riporta l'ago sulla linea");
  await shot(page, info, 'steering');
  await page.clock.resume();
  await page.keyboard.press('Escape');
  await dialog(page, 'Lasciare il lavoro?').getByRole('button', { name: 'Annulla', exact: true }).click();
  await expect(dialog(page, 'Lasciare il lavoro?')).toHaveCount(0);
  await stopTime(page);
  while (!(await result(page).count())) await page.clock.runFor(500);
  await page.clock.resume();
});

test('forge with the button and with taps', async ({ page }, info) => {
  await arrive(page);
  await bench(page).getByRole('button', { name: 'Fucina', exact: true }).click();
  await page.waitForTimeout(100);
  await shot(page, info, 'forging');
  await start(page, 'Fucina', 'Spada corta di ferro');
  await shot(page, info, 'anvil');
  await lay(page, '.anvil');
  await expect(page.locator('.work-hint')).toHaveText('Colpisci quando i due cerchi si toccano');
  await expect(page.locator('.spot')).toBeVisible();
  await stopTime(page);
  await page.getByRole('button', { name: 'Comincia' }).click();
  await page.clock.runFor(1400);
  await shot(page, info, 'ring');
  await hammer(page, 'button', () => shot(page, info, 'now'));
  await expect(result(page)).toContainText('Capolavoro!');
  await expect(result(page)).toContainText('+1 a tiri e danni');
  await page.waitForTimeout(500);
  await shot(page, info, 'sword');
  await page.keyboard.press('Enter');

  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 568 });
  await start(page, 'Fucina', 'Anello di protezione');
  await shot(page, info, 'anvil-small');
  await lay(page, '.anvil');
  await stopTime(page);
  await page.keyboard.press('Enter');
  await page.clock.runFor(800);
  await shot(page, info, 'ring-small');
  await expect(page.getByRole('button', { name: 'Batti' })).toBeInViewport({ ratio: 1 });
  await hammer(page, 'spot');
  await expect(result(page)).toContainText('Capolavoro!');
  await expect(result(page)).toContainText('CA +2');
});

test('mashing wastes the metal', async ({ page }, info) => {
  await arrive(page, '&class=wizard');
  await start(page, 'Fucina', 'Pugnale');
  await lay(page, '.anvil');
  await stopTime(page);
  await page.keyboard.press('Enter');
  while (!(await result(page).count())) {
    await page.keyboard.press('Space');
    await page.clock.runFor(100);
  }
  await page.clock.resume();
  await expect(result(page)).toContainText('Il metallo si è spezzato. Materiali persi.');
  await page.waitForTimeout(500);
  await page.keyboard.press('Enter');
  await expect(bench(page)).toContainText('Selce 3/1');
  await start(page, 'Sartoria', 'Bacchetta di quercia');
  await shot(page, info, 'wand');
});
