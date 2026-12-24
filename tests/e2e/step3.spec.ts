import { expect, test, type Page } from '@playwright/test';
import { combat, dismissMessages, enterVillage, fight, press, shot, walkTo, watchProblems, world } from './helpers';

watchProblems();

const message = (page: Page) => page.locator('.screen-message');
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name });

/** Walks to a tile, fighting whatever gets in the way. */
async function reach(page: Page, to: { x: number; y: number }): Promise<void> {
  while (!(await walkTo(page, to))) {
    await fight(page);
    await page.waitForTimeout(450);
    await dismissMessages(page);
  }
}
async function talkToAldous(page: Page): Promise<void> {
  await reach(page, { x: 13, y: 7 });
  await press(page, 'up');
  await page.waitForTimeout(100);
  await page.keyboard.press('Enter');
  await expect(message(page)).toContainText('Fratello Aldous');
}
async function becomes(page: Page, name: string): Promise<void> {
  await talkToAldous(page);
  await dismissMessages(page);
  await page.getByRole('button', { name, exact: true }).click();
  await page.getByRole('button', { name: 'Scegli', exact: true }).click();
  await dialog(page, `Diventare ${name}?`).getByRole('button', { name: 'Conferma' }).click();
  await expect(message(page)).toBeVisible();
  await dismissMessages(page);
}
async function meetMonster(page: Page): Promise<void> {
  for (let i = 0; !(await combat(page).count()); i++) await walkTo(page, [{ x: 4, y: 22 }, { x: 2, y: 23 }][i % 2]);
  await expect(async () => {
    if (!(await page.getByRole('button', { name: 'Capacità' }).isVisible())) await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Capacità' })).toBeVisible({ timeout: 100 });
  }).toPass();
}

test('Aldous calls the hero and offers three classes', async ({ page }, info) => {
  await enterVillage(page, 1, 150);
  await dismissMessages(page);
  await expect(world(page)).toContainText('Parla con Aldous al tempio');
  await talkToAldous(page);
  await page.waitForTimeout(1200);
  await shot(page, info, 'aldous');
  await dismissMessages(page);
  const choice = dialog(page, 'Scegli la tua strada');
  await expect(choice).toContainText('PF 12 · CA 16');
  await page.waitForTimeout(150);
  await shot(page, info, 'class');
  await page.keyboard.press('ArrowRight');
  await expect(choice).toContainText('PF 7 · CA 12');
  await page.keyboard.press('ArrowRight');
  await expect(choice).toContainText('PF 10 · CA 13');
  await page.keyboard.press('Escape');
  await expect(world(page)).toContainText('Parla con Aldous al tempio');
});

for (const c of [
  { name: 'Guerriero', first: 'Colpo Potente', math: /^\d+ \+ 3 = \d+ contro CA/, second: 'Recuperare Energie', ac: 'CA 16', hp: 'PF 12/12', weapon: 'Spada lunga' },
  { name: 'Mago', first: 'Dardo Arcano: Fuoco', math: /^\d+ \+ 5 = \d+ contro CA/, second: 'Armatura Magica', ac: 'CA 12', hp: 'PF 7/7', weapon: 'Bastone ferrato' },
  { name: 'Chierico', first: 'Punizione Radiosa', math: /^\d+ \+ 5 = \d+ contro CA/, second: 'Cura Ferite', ac: 'CA 13', hp: 'PF 10/10', weapon: 'Mazza' },
]) {
  test(`${c.name}: gear, sheet and abilities`, async ({ page }, info) => {
    test.setTimeout(60_000);
    await enterVillage(page, 7, 150);
    await dismissMessages(page);
    await becomes(page, c.name);
    await expect(world(page)).toContainText(c.hp);
    await page.waitForTimeout(500);
    await shot(page, info, 'world');

    await page.keyboard.press('m');
    await page.getByRole('button', { name: 'Scheda' }).click();
    const sheet = dialog(page, 'Scheda del personaggio');
    await expect(sheet).toContainText(c.ac);
    await shot(page, info, 'sheet-stats');
    await sheet.getByRole('button', { name: 'Equip.' }).click();
    await expect(sheet).toContainText(c.weapon);
    await expect(sheet).toContainText('Bisaccia da avventuriero');
    await sheet.getByRole('button', { name: 'Capacità' }).click();
    await expect(sheet.locator('.tree li')).toHaveCount(6);
    await expect(sheet.locator('.tree li.open')).toHaveCount(2);
    await shot(page, info, 'sheet-abilities');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');

    await meetMonster(page);
    await expect(page.locator('.plate-player')).toContainText(c.ac);
    await page.getByRole('button', { name: 'Capacità' }).click();
    const menu = dialog(page, 'Usa una capacità');
    await expect(menu).toContainText(c.second);
    await page.waitForTimeout(100);
    await shot(page, info, 'abilities');
    for (const b of await menu.locator('.btn').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    await menu.getByRole('button', { name: c.first }).click();
    await expect(page.locator('.dice-math')).toHaveText(c.math);
    await shot(page, info, 'cast');
    await fight(page);
  });
}

test('map and bestiary fill in as the hero progresses', async ({ page }, info) => {
  await enterVillage(page, 3);
  await dismissMessages(page);
  if (info.project.name === 'mobile') await page.locator('.deck-icon', { hasText: 'Mappa' }).tap();
  else {
    await page.keyboard.press('m');
    await page.getByRole('button', { name: 'Mappa', exact: true }).click();
  }
  const map = dialog(page, 'Mappa del mondo');
  await expect(map).toContainText('Dintorni di Poggioquercia');
  await expect(map).toContainText('Le nubi nascondono 13 luoghi');
  await expect(map.locator('.fog')).toHaveCount(13);
  await page.waitForTimeout(150);
  await shot(page, info, 'map');
  await page.keyboard.press('Escape');
  if (info.project.name === 'desktop') await page.keyboard.press('Escape');
  await expect(page.locator('.screen-modal')).toHaveCount(0);

  await meetMonster(page).catch(() => {});
  await fight(page);
  await page.waitForTimeout(450);
  await dismissMessages(page);
  await page.keyboard.press('m');
  await page.getByRole('button', { name: 'Bestiario' }).click();
  const book = dialog(page, 'Bestiario');
  await expect(book).toContainText(/Mostri incontrati: [12] su 25/);
  await shot(page, info, 'bestiary');
  await book.locator('.btn:not(.btn-locked, .btn-primary)').first().click();
  await expect(page.getByText('Nota del Saggio Monaco')).toBeAttached();
  await shot(page, info, 'monster');
});

test('step shortcuts open the game at each chapter', async ({ page }) => {
  await page.goto('/?step=2');
  await expect(message(page)).toContainText('Le strade sono piene di fumo');
  await expect(world(page)).toContainText('Liv. 0');

  await page.goto('/?step=3');
  await expect(message(page)).toContainText('Una campana');
  await dismissMessages(page);
  await page.keyboard.press('Enter');
  await expect(message(page)).toContainText('Fratello Aldous');

  await page.goto('/?step=3&class=wizard');
  await expect(world(page)).toContainText('PF 7/7');
  await expect(world(page)).toContainText('Vai nel bosco, a sud');

  await page.goto('/?step=99');
  await expect(page.getByRole('button', { name: 'Gioca come Ospite' })).toBeVisible();
});
