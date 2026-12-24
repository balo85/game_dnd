import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { chooseClass, createSession, grantXp, travel, type GameData } from '../../src/core/session';
import { seededRng } from '../../src/rules/dice';
import { dismissMessages, press, shot, walkTo, watchProblems, world } from './helpers';

watchProblems();

const read = (f: string) => JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8'));
const byId = (f: string) => Object.fromEntries(read(f).map((r: { id: string }) => [r.id, r]));
const map = read('maps/dawn_shrine');
const data = { classes: byId('classes'), items: byId('items'), monsters: byId('monsters'), biomes: byId('biomes'), maps: { oakhaven: read('maps/oakhaven'), dawn_shrine: map }, dialogue: read('dialogue'), places: read('world_map'), levels: read('levels').xp } as GameData;
const message = (page: Page) => page.locator('.screen-message');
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

test('rest at the altar, and find the road south closed', async ({ page }, info) => {
  await arrive(page);
  await page.waitForTimeout(500);
  await shot(page, info, 'arrival');
  await dismissMessages(page);
  await expect(world(page)).toContainText("Riposa all'altare");
  await walkTo(page, map.wake, map);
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
  await expect(message(page)).toContainText('Prati Soleggiati');
  await expect(world(page)).toHaveAttribute('data-y', String(map.end.y));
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

test('north leads back to the woods, and a defeat to the altar', async ({ page }) => {
  test.setTimeout(90_000);
  // The same steps as the shortcut, to know the woods the game is about to draw.
  const s = createSession(data, seededRng(5));
  grantXp(s, data, 150);
  chooseClass(s, data, 'wizard');
  travel(s, data, 'whispering_woods');
  travel(s, data, 'dawn_shrine');
  travel(s, data, 'whispering_woods', 'end');
  const woods = s.generated!;

  await arrive(page, '&class=wizard&seed=5&hp=1');
  await dismissMessages(page);
  await expect(world(page)).toContainText('PF 1/7');
  await press(page, 'up');
  await expect(world(page)).toHaveAttribute('data-biome', 'whispering_woods');
  await page.waitForTimeout(500);
  const attack = page.getByRole('button', { name: 'Attacca' });
  // With one hit point left, the first blow that lands ends the visit.
  for (let i = 0; !(await message(page).count()); i++) {
    if (await walkTo(page, woods.spawns[i % woods.spawns.length], woods)) continue;
    while (await page.locator('.screen-combat').count()) {
      if (await attack.isVisible()) await attack.click();
      else await page.keyboard.press('Enter');
      await page.waitForTimeout(40);
    }
    await page.waitForTimeout(600);
  }
  await expect(message(page)).toContainText("ai piedi dell'altare");
  await expect(world(page)).toHaveAttribute('data-biome', 'dawn_shrine');
  await expect(world(page)).toContainText(/PF (\d+)\/\1/);
});
