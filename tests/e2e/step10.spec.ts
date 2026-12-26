import { expect, test, type Page } from '@playwright/test';
import { levelFor, walkThere } from '../../src/core/shortcuts';
import { chooseClass, completeBiome, createSession, grantXp, travel } from '../../src/core/session';
import { seededRng } from '../../src/rules/dice';
import { combat, dismissMessages, fight, press, shot, walkTo, watchProblems, world } from './helpers';
import { biome, data, fast, message, reach } from './journey';

watchProblems();

const PLACES = data.places.slice(data.places.findIndex((p) => p.id === 'mire_of_sighs')).map((p) => p.id);

/** The map that `?step=10&place=ID&seed=N` opens. */
function mapOf(place: string, seed: number, level = levelFor(data, place), classId = 'warrior') {
  const s = createSession(data, seededRng(seed));
  grantXp(s, data, data.levels[1]);
  chooseClass(s, data, classId);
  grantXp(s, data, data.levels[level] - s.xp);
  travel(s, data, 'whispering_woods');
  s.questItems.push('sunwood_emblem');
  completeBiome(s, data);
  travel(s, data, 'dawn_shrine');
  travel(s, data, 'sunlit_meadows');
  walkThere(s, data, place);
  return s.generated!;
}

/** Confirms texts until the player can choose an action. */
async function myTurn(page: Page): Promise<void> {
  const attack = page.getByRole('button', { name: 'Attacca' });
  await expect(async () => {
    if (!(await attack.isVisible())) await page.keyboard.press('Enter');
    await expect(attack).toBeVisible({ timeout: 100 });
  }).toPass();
}

/** Walks between two patches of tall grass until a monster comes out. */
async function meet(page: Page, map: ReturnType<typeof mapOf>): Promise<void> {
  const grass = map.rows.flatMap((row, y) => [...row].flatMap((c, x) => (map.legend[c].encounters ? [{ x, y }] : [])));
  const [a, b] = [grass[0], grass[grass.length - 1]];
  while (await walkTo(page, a, map) && await walkTo(page, b, map));
  await expect(combat(page)).toBeVisible();
}

for (const place of PLACES) test(`visit ${place}`, async ({ page }, info) => {
  test.setTimeout(60_000);
  const songs = new Set<string>();
  page.on('request', (r) => { const song = /theme_(\w+)\./.exec(r.url()); if (song) songs.add(song[1]); });
  await page.goto(`/?step=10&place=${place}&seed=3&pet=wolf`);
  await expect(message(page)).toBeVisible();
  expect(await biome(page)).toBe(place);
  await dismissMessages(page);
  await expect(world(page)).toContainText('Lupo');
  await page.waitForTimeout(600);
  await press(page, 'down');
  await press(page, 'down');
  await page.waitForTimeout(500);
  await shot(page, info, place);
  await expect.poll(() => [...songs]).toContain(data.biomes[place].bgm);
});

test('subjugate an undead and let the old friend go', async ({ page }, info) => {
  test.setTimeout(240_000);
  const question = page.getByRole('dialog', { name: 'Lasciare andare Lupo?' });
  const attack = page.getByRole('button', { name: 'Attacca' });
  const enemy = page.locator('.plate-enemy');
  let shown = false;
  // A lost fight or a fallen friend ends the attempt, and the next seed starts a new one.
  for (let seed = 3; seed < 9 && !(await question.count()); seed++) {
    const map = mapOf('cursed_graveyard', seed, 12, 'cleric');
    await page.goto(`/?step=10&place=cursed_graveyard&seed=${seed}&class=cleric&level=12&pet=wolf`);
    await expect(message(page)).toBeVisible();
    await fast(page);
    await dismissMessages(page);
    while (!(await question.count()) && (await biome(page)) === 'cursed_graveyard' && await page.locator('.pet-line').isVisible()) {
      await meet(page, map);
      await myTurn(page);
      if (!/Ghoul|Spettro/.test((await enemy.textContent())!)) {
        await fight(page);
        await dismissMessages(page);
        continue;
      }
      // The prayer stuns the undead and makes it easier to tame. It takes no turn.
      await page.getByRole('button', { name: 'Capacità' }).click();
      await page.getByRole('button', { name: /Scaccia Non Morti/ }).click();
      while (await combat(page).count() && !(await question.count())) {
        if (await attack.isVisible()) {
          await page.getByRole('button', { name: 'Oggetto' }).click();
          await expect(page.getByRole('dialog', { name: 'Usa un oggetto' })).toContainText(/Riesce al \d+%/);
          if (!shown) await shot(page, info, 'tame');
          shown = true;
          await page.getByRole('button', { name: /Doma il mostro/ }).click();
        } else await page.keyboard.press('Enter');
        await page.waitForTimeout(40);
      }
      if (await question.count()) break;
      await expect(world(page)).toBeVisible();
      await dismissMessages(page);
    }
  }
  await expect(question).toBeVisible();
  await shot(page, info, 'release');
  await page.getByRole('button', { name: 'Accogli il nuovo' }).click();
  while (await combat(page).count()) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(40);
  }
  await dismissMessages(page);
  await expect(page.locator('.pet-line')).toContainText(/Ghoul|Spettro/);
  // The sheet shows the friend and its attack.
  await page.keyboard.press('m');
  await page.locator('.screen-modal').getByRole('button', { name: 'Scheda' }).click();
  await expect(page.locator('.page .pet')).toContainText(/Ghoul|Spettro/);
  await expect(page.locator('.taming')).toContainText('Lupo');
  await expect(page.locator('.taming')).toContainText('Segugio infernale');
  await page.locator('.taming').scrollIntoViewIfNeeded();
  await shot(page, info, 'sheet');
});

test('defeat Malakor, bring the Heart home and roam freely', async ({ page }, info) => {
  test.setTimeout(240_000);
  let arrived = false;
  for (let seed = 3; !arrived && seed < 6; seed++) {
    const map = mapOf('malakor_citadel', seed, 20);
    await page.goto(`/?step=10&place=malakor_citadel&seed=${seed}&level=20&pet=animated_armor`);
    await expect(message(page)).toBeVisible();
    await fast(page);
    await dismissMessages(page);
    await expect(world(page)).toContainText('Cuore di Aethel');
    if (!(await reach(page, { x: map.end.x, y: map.end.y - 2 }, map))) continue;
    await shot(page, info, 'throne');
    // Fights on the way can leave the hero anywhere near the throne, so the last steps are found again.
    while (await walkTo(page, map.end, map));
    if (/Malakor/.test((await page.locator('.plate-enemy').textContent())!)) arrived = true;
  }
  expect(arrived).toBe(true);
  const forms = new Set<string>();
  while (await combat(page).count()) {
    const attack = page.getByRole('button', { name: 'Attacca' });
    if (await attack.isVisible()) {
      const form = /CA \d+/.exec((await page.locator('.plate-enemy').textContent())!)![0];
      if (!forms.has(form)) {
        await expect(page.getByRole('button', { name: /Scappa/ })).toHaveClass(/btn-locked/);
        await page.waitForTimeout(400);
        await shot(page, info, `form_${forms.size + 1}`);
      }
      forms.add(form);
      await attack.click();
    } else await page.keyboard.press('Enter');
    await page.waitForTimeout(40);
  }
  expect(forms.size).toBeGreaterThan(1);
  await expect(page.locator('.screen-story')).toBeVisible();
  await page.waitForTimeout(1200);
  await shot(page, info, 'epilogue');
  await page.getByRole('button', { name: 'Salta' }).click();
  await page.getByRole('button', { name: 'Salta la scena' }).click();
  await expect(message(page)).toContainText('Il Cuore batte di nuovo nel tempio');
  expect(await biome(page)).toBe('village_outskirts');
  await dismissMessages(page);
  await expect(world(page)).toContainText('Esplora liberamente');
  await shot(page, info, 'free_roam');
});
