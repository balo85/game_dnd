import { expect, test } from '@playwright/test';
import { chooseClass, completeBiome, createSession, grantXp, travel } from '../../src/core/session';
import { seededRng } from '../../src/rules/dice';
import { combat, dismissMessages, press, shot, walkTo, watchProblems, world } from './helpers';
import { biome, data, fast, message, reach } from './journey';

watchProblems();

/** The map that `?step=6&level=5&seed=N` opens. */
function meadows(seed: number) {
  const s = createSession(data, seededRng(seed));
  grantXp(s, data, data.levels[1]);
  chooseClass(s, data, 'warrior');
  grantXp(s, data, data.levels[5] - s.xp);
  travel(s, data, 'whispering_woods');
  s.questItems.push('sunwood_emblem');
  completeBiome(s, data);
  travel(s, data, 'dawn_shrine');
  travel(s, data, 'sunlit_meadows');
  return s.generated!;
}

test('cross the meadows with the astrolabe, and both biomes stay completed', async ({ page }, info) => {
  test.setTimeout(150_000);
  const songs = new Set<string>();
  page.on('request', (r) => { const song = /theme_(\w+)\./.exec(r.url()); if (song) songs.add(song[1]); });
  let done = false;
  for (let seed = 3; !done && seed < 8; seed++) {
    const map = meadows(seed);
    await page.goto(`/?step=6&level=5&seed=${seed}`);
    await expect(message(page)).toContainText('Il sole scalda le colline');
    await page.waitForTimeout(700);
    if (seed === 3) await shot(page, info, 'arrival');
    await fast(page);
    await dismissMessages(page);
    await expect(world(page)).toContainText("Trova: Astrolabio d'Ottone");
    if (!(await reach(page, map.end, map))) continue;
    await press(page, 'down');
    await expect(message(page)).toContainText('nebbia dorata');
    await shot(page, info, 'locked');
    await dismissMessages(page);
    // Taking the item opens its message, which stops the walk.
    const item = map.quest_item!;
    const beside = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => ({ x: item.x + dx, y: item.y + dy })).find((p) => !map.legend[map.rows[p.y][p.x]].blocked)!;
    if (!(await reach(page, beside, map))) continue;
    await shot(page, info, 'astrolabe');
    if (!(await reach(page, item, map))) continue;
    await expect(message(page)).toContainText("Hai trovato: Astrolabio d'Ottone!");
    await dismissMessages(page);
    done = await reach(page, map.end, map);
  }
  expect(done).toBe(true);
  await press(page, 'down');
  await expect(message(page)).toContainText('Prati Soleggiati: zona completata!');
  await dismissMessages(page);
  await expect(world(page)).toContainText('Zona completata');

  const go = async (place: string): Promise<void> => {
    await page.keyboard.press('m');
    await page.locator('.screen-modal').getByRole('button', { name: 'Mappa', exact: true }).click();
    const map = page.getByRole('dialog', { name: 'Mappa del mondo' });
    await map.getByRole('button', { name: place }).click();
    await expect(map).toContainText('Completato');
    await map.getByRole('button', { name: 'Viaggia qui' }).click();
    await page.waitForTimeout(700);
  };
  await go('Bosco dei Sussurri');
  expect(await biome(page)).toBe('whispering_woods');
  await expect(world(page)).toContainText('Zona completata');
  await go('Prati Soleggiati');
  expect(await biome(page)).toBe('sunlit_meadows');
  await expect(world(page)).toContainText('Zona completata');
  for (const song of ['meadows', 'forest']) expect(songs).toContain(song);
});

test('meadow monsters fight under an open sky', async ({ page }, info) => {
  test.setTimeout(60_000);
  const map = meadows(6);
  await page.goto('/?step=6&level=5&seed=6');
  await expect(message(page)).toBeVisible();
  await fast(page);
  await dismissMessages(page);
  for (let i = 0; await walkTo(page, map.spawns[i % map.spawns.length], map); i++);
  await expect(combat(page)).toBeVisible();
  await expect(page.locator('.plate-enemy')).toContainText(/Bandito|Millepiedi gigante|Vespa gigante/);
  await expect(async () => {
    if (!(await page.getByRole('button', { name: 'Attacca' }).isVisible())) await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Attacca' })).toBeVisible({ timeout: 100 });
  }).toPass();
  await shot(page, info, 'battle');
});
