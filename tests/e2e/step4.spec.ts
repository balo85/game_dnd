import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { chooseClass, createSession, grantXp, travel, type GameData } from '../../src/core/session';
import { seededRng } from '../../src/rules/dice';
import { dismissMessages, fight, press, shot, walkTo, watchProblems, world } from './helpers';

watchProblems();

const read = (f: string) => JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8'));
const byId = (f: string) => Object.fromEntries(read(f).map((r: { id: string }) => [r.id, r]));
const data = { classes: byId('classes'), items: byId('items'), monsters: byId('monsters'), biomes: byId('biomes'), maps: { oakhaven: read('maps/oakhaven'), dawn_shrine: read('maps/dawn_shrine') }, dialogue: read('dialogue'), places: read('world_map'), levels: read('levels').xp } as GameData;

/** The map that `?step=4&seed=N` opens. */
function forest(seed: number, classId = 'warrior', level = 4) {
  const s = createSession(data, seededRng(seed));
  grantXp(s, data, 150);
  chooseClass(s, data, classId);
  grantXp(s, data, data.levels[level] - s.xp);
  travel(s, data, 'whispering_woods');
  return s.generated!;
}
const message = (page: Page) => page.locator('.screen-message');
const biome = (page: Page) => world(page).getAttribute('data-biome');

/** Double speed, the pace the walking helper expects. */
async function fast(page: Page): Promise<void> {
  const button = page.getByTestId('speed');
  if ((await button.getAttribute('data-speed')) !== '2') await button.click();
}

/** Walks to a tile, fighting on the way. Returns false when a defeat sends the hero to another place. */
async function reach(page: Page, to: { x: number; y: number }, grid?: ReturnType<typeof forest>): Promise<boolean> {
  const from = await biome(page);
  while (!(await walkTo(page, to, grid))) {
    await fight(page);
    await page.waitForTimeout(450);
    if ((await biome(page)) !== from) return false;
    await dismissMessages(page);
  }
  return true;
}

test('find the emblem, open the exit, come back to a new wood', async ({ page }, info) => {
  test.setTimeout(150_000);
  let done = false;
  // A defeat ends the visit, so the next try starts from another wood.
  for (let seed = 4; !done && seed < 9; seed++) {
    const map = forest(seed);
    await page.goto(`/?step=4&level=4&seed=${seed}`);
    await expect(message(page)).toContainText('Gli alberi si chiudono');
    await page.waitForTimeout(900);
    if (seed === 4) await shot(page, info, 'arrival');
    await fast(page);
    await dismissMessages(page);
    await expect(world(page)).toContainText('Trova: Emblema di Legnosole');
    if (!(await reach(page, map.end, map))) continue;
    await press(page, 'down');
    await expect(message(page)).toContainText('I rovi sbarrano la strada');
    await shot(page, info, 'locked');
    await dismissMessages(page);

    const item = map.quest_item!;
    const beside = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => ({ x: item.x + dx, y: item.y + dy })).find((p) => !map.legend[map.rows[p.y][p.x]].blocked)!;
    if (!(await reach(page, beside, map))) continue;
    await shot(page, info, 'emblem');
    await press(page, item.x > beside.x ? 'right' : item.x < beside.x ? 'left' : item.y > beside.y ? 'down' : 'up');
    await page.waitForTimeout(300);
    if (await page.locator('.screen-combat').count() || !(await message(page).count())) { if (!(await reach(page, item, map))) continue; }
    await expect(message(page)).toContainText('Hai trovato: Emblema di Legnosole!');
    await page.waitForTimeout(700);
    await shot(page, info, 'found');
    await dismissMessages(page);
    await expect(world(page)).toContainText("Raggiungi l'uscita a sud");
    done = await reach(page, map.end, map);
  }
  expect(done).toBe(true);

  await press(page, 'down');
  await expect(message(page)).toContainText('Il bosco si apre');
  expect(await biome(page)).toBe('dawn_shrine');
  await dismissMessages(page);
  await page.keyboard.press('m');
  await page.locator('.screen-modal').getByRole('button', { name: 'Mappa', exact: true }).click();
  await page.getByRole('button', { name: 'Bosco dei Sussurri' }).click();
  await expect(page.getByRole('dialog', { name: 'Mappa del mondo' })).toContainText('Completato');
  await page.getByRole('button', { name: 'Viaggia qui' }).click();
  await expect(world(page)).toContainText('Zona completata');
  expect(await biome(page)).toBe('whispering_woods');
  await expect(world(page)).toHaveAttribute('data-y', '1');

  await page.waitForTimeout(600);
  await page.keyboard.press('m');
  await page.getByRole('button', { name: 'Scheda' }).click();
  await page.getByRole('button', { name: 'Equip.' }).click();
  await expect(page.getByText('Emblema di Legnosole')).toBeVisible();
  await shot(page, info, 'equipment');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');

  // North leads back to the village.
  await press(page, 'up');
  await expect.poll(() => biome(page).catch(() => null)).toBe('village_outskirts');
});

test('the village gate leads to the woods after the class choice', async ({ page }, info) => {
  test.setTimeout(90_000);
  await page.goto('/?step=3&class=warrior&level=2&seed=2');
  await expect(world(page)).toContainText("Vai nel bosco, a sud");
  await page.waitForTimeout(400);
  await fast(page);
  while (!(await reach(page, { x: 13, y: 25 }))) await dismissMessages(page);
  await shot(page, info, 'gate');
  await press(page, 'down');
  await expect(message(page)).toContainText('Gli alberi si chiudono');
  expect(await biome(page)).toBe('whispering_woods');
});

test('levels keep rising and new powers join the menu', async ({ page }, info) => {
  test.setTimeout(60_000);
  await page.setViewportSize(info.project.name === 'mobile' ? { width: 320, height: 568 } : { width: 1440, height: 900 });
  await page.goto('/?step=4&class=wizard&level=5&seed=3');
  await expect(message(page)).toBeVisible();
  await dismissMessages(page);
  await expect(world(page)).toContainText('Liv. 5');
  await expect(world(page)).toContainText('PF 27/27');
  await expect(world(page)).toContainText('PE 6500/14000');
  await fast(page);
  const map = forest(3, 'wizard', 5);
  // Monsters wander, so the hero visits one lair after another until a fight starts.
  for (let i = 0; await walkTo(page, map.spawns[i % map.spawns.length], map); i++);
  const ability = page.getByRole('button', { name: 'Capacità' });
  await expect(async () => {
    if (!(await ability.isVisible())) await page.keyboard.press('Enter');
    await expect(ability).toBeVisible({ timeout: 100 });
  }).toPass();
  await ability.click();
  const menu = page.getByRole('dialog', { name: 'Usa una capacità' });
  await expect(menu.locator('.btn-ability')).toHaveCount(7);
  await expect(menu.getByRole('button', { name: 'Indietro' })).toBeInViewport({ ratio: 1 });
  await shot(page, info, 'powers');
  await menu.getByRole('button', { name: 'Interdizione' }).click();
  await expect(page.locator('.screen-combat')).toContainText('scudo di rune');
  await expect(ability).toBeVisible();
});
