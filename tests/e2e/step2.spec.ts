import { expect, test, type Page } from '@playwright/test';
import { combat, dismissMessages, enterVillage, fight, position, press, shot, walkTo, watchProblems, world, stopTime } from './helpers';

watchProblems();

/** Walks into the south-east tall grass until a fight starts. Only rats live on this way, and the seed decides when one appears. */
async function meetRat(page: Page): Promise<void> {
  if (!(await walkTo(page, { x: 17, y: 17 }))) return;
  while (await walkTo(page, { x: 20, y: 22 }) && await walkTo(page, { x: 22, y: 23 }));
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
  test.setTimeout(120_000);
  await page.clock.install();
  await enterVillage(page, 3);
  await dismissMessages(page);
  await meetRat(page);
  await expect(combat(page)).toBeVisible();
  const attack = page.getByRole('button', { name: 'Attacca' });
  const confirm = () => (info.project.name === 'mobile' ? page.locator('.round.a').tap() : page.keyboard.press('Enter'));
  await expect(async () => { if (!(await attack.isVisible())) await confirm(); await expect(attack).toBeVisible({ timeout: 100 }); }).toPass();
  await expect(page.locator('.plate-enemy')).toContainText('CA 10');
  await page.waitForTimeout(400);
  await shot(page, info, 'actions');
  for (const b of await page.locator('.combat-actions .btn').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(48);

  await page.getByRole('button', { name: 'Capacità' }).click({ force: true });
  await expect(page.locator('.toast')).toHaveText('Un popolano non ha capacità speciali');
  await page.getByRole('button', { name: 'Oggetto' }).click();
  await expect(page.getByRole('button', { name: 'Pozione curativa minore x3' })).toBeVisible();
  await shot(page, info, 'items');
  await page.getByRole('button', { name: 'Indietro', exact: true }).click();

  // The dice stay on screen for a moment only, so the clock stands still while they are read.
  await stopTime(page);
  await attack.click();
  for (let i = 0; i < 100 && !(await page.locator('.dice-result').textContent({ timeout: 100 }).catch(() => '')); i++) await page.clock.runFor(50);
  await expect(page.locator('.die.d20')).toBeVisible();
  await expect(page.locator('.dice-math')).toHaveText(/^\d+ \+ 2 = \d+ contro CA 10$/);
  await shot(page, info, 'dice');
  const [, d20, total] = /^(\d+) \+ 2 = (\d+)/.exec((await page.locator('.dice-math').textContent())!)!.map(Number);
  expect(total).toBe(d20 + 2);
  await expect(page.locator('.dice-result')).toHaveText(d20 === 20 ? 'Colpo critico!' : d20 === 1 ? 'Fallimento critico!' : total >= 10 ? 'Colpito!' : 'Mancato');
  await page.clock.resume();
});

test('fleeing or finishing a fight returns to the map', async ({ page }) => {
  await enterVillage(page, 5);
  await dismissMessages(page);
  await meetRat(page);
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
  const grass = [{ x: 20, y: 22 }, { x: 22, y: 23 }];
  for (let i = 0; !(await world(page).filter({ hasText: 'Liv. 1' }).count()); i++) {
    if (!(await walkTo(page, grass[i % 2]))) {
      if (await combat(page).count() || !(await world(page).count())) await fight(page);
      await page.waitForTimeout(450);
      await dismissMessages(page);
    }
  }
  await shot(page, info, 'level-1');
  await expect(world(page)).toContainText('Parla con Aldous al tempio');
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
