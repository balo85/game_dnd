import { expect, test, type Locator, type Page } from '@playwright/test';
import { chooseClass, completeBiome, createSession, grantXp, travel } from '../../src/core/session';
import { seededRng } from '../../src/rules/dice';
import { combat, dismissMessages, position, press, saveAs, shot, signedIn, stored, walkTo, watchProblems, world } from './helpers';
import { data, message } from './journey';

watchProblems();

const map = data.maps.dawn_shrine;
const worldMap = (page: Page) => page.getByRole('dialog', { name: 'Mappa del mondo' });

async function arrive(page: Page, query = ''): Promise<void> {
  await page.goto(`/?step=5${query}`);
  await expect(message(page)).toContainText('Il bosco si apre');
  await page.getByTestId('speed').click();
}
async function openMap(page: Page): Promise<void> {
  await page.keyboard.press('m');
  await page.locator('.screen-modal').getByRole('button', { name: 'Mappa', exact: true }).click();
  await expect(worldMap(page)).toBeVisible();
}

test('rest at the altar, then take the road south', async ({ page }, info) => {
  await arrive(page);
  await page.waitForTimeout(500);
  await shot(page, info, 'arrival');
  await dismissMessages(page);
  await expect(world(page)).toContainText("Riposa, poi prosegui a sud");
  await walkTo(page, map.wake!, map);
  await press(page, 'up');
  await page.waitForTimeout(150);
  await shot(page, info, 'altar');
  await page.keyboard.press('Enter');
  const ask = page.getByRole('dialog', { name: 'Riposare qui?' });
  await expect(ask).toBeVisible();
  await shot(page, info, 'rest');
  await ask.getByRole('button', { name: 'Riposa', exact: true }).click();
  await expect(message(page)).toContainText('Ti riposi alla luce del santuario');
  await shot(page, info, 'rested');
  await dismissMessages(page);

  await walkTo(page, map.end, map);
  await press(page, 'down');
  await expect(world(page)).toHaveAttribute('data-biome', 'sunlit_meadows');
});

test('fast travel reaches visited places only', async ({ page }, info) => {
  await arrive(page);
  await dismissMessages(page);
  await openMap(page);
  const go = page.getByRole('button', { name: 'Viaggia qui' });
  await page.waitForTimeout(150);
  await shot(page, info, 'map');
  await expect(worldMap(page)).toContainText('Prossima meta');
  // The name of the place stays in view on the smallest phone too.
  const size = page.viewportSize()!;
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 568 });
  await expect(worldMap(page).locator('.map-label')).toBeInViewport({ ratio: 1 });
  await page.waitForTimeout(150);
  await shot(page, info, 'map-small');
  await page.setViewportSize(size);
  await go.click();
  await expect(page.getByRole('status')).toContainText('Devi prima arrivarci a piedi');
  await page.getByRole('button', { name: "Santuario dell'Alba" }).click();
  await expect(worldMap(page)).toContainText('Sei qui');
  await go.click();
  await expect(page.getByRole('status').last()).toContainText('Sei già qui');

  // Same path with the keyboard: up to the places, left to the village, down to the button.
  await page.getByRole('button', { name: 'Dintorni di Poggioquercia' }).focus();
  await expect(worldMap(page)).toContainText('Luogo sicuro');
  await page.keyboard.press('ArrowDown');
  await expect(go).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(world(page)).toHaveAttribute('data-biome', 'village_outskirts');
  await page.waitForTimeout(700);
  await dismissMessages(page);

  await openMap(page);
  await page.getByRole('button', { name: "Santuario dell'Alba" }).click();
  await go.click();
  await expect(world(page)).toHaveAttribute('data-biome', 'dawn_shrine');
});

test('north leads back to woods that are running out', async ({ page }, info) => {
  await arrive(page, '&class=wizard&seed=5');
  await dismissMessages(page);
  await press(page, 'up');
  await expect(world(page)).toHaveAttribute('data-biome', 'whispering_woods');
  await expect(page.locator('.notices')).toContainText('Questo luogo si svuota: resta il 80% delle risorse');
  await shot(page, info, 'fading');
});

/** Walks in the grass of the meadows of `?step=6&class=wizard&seed=5&hp=1` until a monster wins. */
async function fall(page: Page): Promise<Locator> {
  // The same steps as the shortcut, to know the meadows the game is about to draw.
  const s = createSession(data, seededRng(5));
  grantXp(s, data, data.levels[1]);
  chooseClass(s, data, 'wizard');
  grantXp(s, data, data.levels[2] - s.xp);
  travel(s, data, 'whispering_woods');
  s.questItems.push('sunwood_emblem');
  completeBiome(s, data);
  travel(s, data, 'dawn_shrine');
  travel(s, data, 'sunlit_meadows');
  const meadows = s.generated!;
  const grass = meadows.rows.flatMap((row, y) => [...row].flatMap((c, x) => (meadows.legend[c].encounters ? [{ x, y }] : [])));
  const [a, b] = [grass[0], grass[grass.length - 1]];
  const attack = page.getByRole('button', { name: 'Attacca' });
  const death = page.getByRole('dialog', { name: 'La Morte' });
  // With one hit point left, the first blow that lands ends the visit.
  while (!(await death.count())) {
    if (await combat(page).count()) {
      if (await attack.isVisible()) await attack.click();
      else await page.keyboard.press('Enter');
      await page.waitForTimeout(40);
    } else if (await walkTo(page, a, meadows)) await walkTo(page, b, meadows);
  }
  return death;
}

test('a defeat leads to Death, who takes a tribute, and then to the altar', async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.goto('/?step=6&class=wizard&seed=5&hp=1');
  await expect(message(page)).toBeVisible();
  await dismissMessages(page);
  await expect(world(page)).toContainText('PF 1/12');
  const death = await fall(page);
  await expect(death).toContainText('Non è ancora giunta la tua ora');
  // The bag holds three potions, or more things after a victory.
  await expect(death).toContainText('Dal tuo zaino prende:');
  await page.waitForTimeout(100);
  await shot(page, info, 'death');
  // A long list scrolls, and the button stays in sight on small phones too.
  await death.locator('.toll').evaluate((el) => { el.textContent = 'Dal tuo zaino prende: ' + 'Pozione curativa minore x10, '.repeat(12); });
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 568 });
  await page.waitForTimeout(150);
  await shot(page, info, 'long-tribute');
  await expect(death.getByRole('button', { name: "Riparti: Santuario dell'Alba" })).toBeInViewport({ ratio: 1 });
  await expect(death.getByRole('button', { name: 'Carica un salvataggio' })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Enter');
  await expect(message(page)).toContainText("ai piedi dell'altare");
  await expect(world(page)).toHaveAttribute('data-biome', 'dawn_shrine');
  await expect(world(page)).toContainText(/PF (\d+)\/\1/);
});

test('after a defeat a saved game can be loaded, and nothing is saved by itself', async ({ page }) => {
  test.setTimeout(90_000);
  await signedIn(page, '/?step=6&class=wizard&seed=5&hp=1');
  await expect(message(page)).toBeVisible();
  await dismissMessages(page);
  await saveAs(page, 0, 'Prima della sconfitta');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('.screen-modal')).toHaveCount(0);
  const before = await stored(page);
  const start = await position(page);
  const death = await fall(page);
  await death.getByRole('button', { name: 'Carica un salvataggio' }).click();
  // The list can be left without a choice.
  await expect(page.locator('.slot')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await death.getByRole('button', { name: 'Carica un salvataggio' }).click();
  await page.locator('.slot').first().click();
  await page.getByRole('button', { name: 'Carica', exact: true }).click();
  await expect(world(page)).toHaveAttribute('data-biome', 'sunlit_meadows');
  await expect(world(page)).toContainText('PF 1/12');
  expect(await position(page)).toEqual(start);
  expect(await stored(page)).toEqual(before);
});
