import { expect, test, type Page } from '@playwright/test';
import { press, dismissMessages, position, shot, walkTo, watchProblems, world } from './helpers';
import { fast, message } from './journey';

watchProblems();

const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const shop = (page: Page) => dialog(page, 'Ottavio il mercante');
const bag = (page: Page) => dialog(page, 'Zaino');
const confirm = (page: Page, title: string, action: string) => dialog(page, title).getByRole('button', { name: action, exact: true }).click();

async function arrive(page: Page, query = ''): Promise<void> {
  await page.goto(`/?step=7${query}`);
  await expect(world(page)).toBeVisible();
  await page.waitForTimeout(500);
  await fast(page);
}

test('buy, wear, drink and sell', async ({ page }, info) => {
  await arrive(page, '&hp=5');
  await shot(page, info, 'village');
  await page.keyboard.press('Enter');
  await expect(shop(page)).toContainText('60 mo');
  await expect(shop(page)).toContainText('Posti 1/22');
  await shot(page, info, 'shop');
  for (const b of await shop(page).locator('.btn').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(48);

  await shop(page).getByRole('button', { name: /Armatura a piastre/ }).click();
  await expect(page.getByRole('status')).toHaveText('Non hai abbastanza monete');
  await shop(page).getByRole('button', { name: /Corazza a strisce/ }).click();
  await expect(dialog(page, 'Corazza a strisce')).toContainText('CA 17. Usabile da: Guerriero. Prezzo: 40 mo.');
  await page.waitForTimeout(100);
  await shot(page, info, 'confirm');
  await confirm(page, 'Corazza a strisce', 'Compra');
  await expect(shop(page)).toContainText('20 mo');
  await expect(shop(page)).toContainText('Posti 2/22');

  // Gear for other classes is on sale too, and says so.
  await expect(shop(page).getByRole('button', { name: /Veste da apprendista/ })).toContainText('Usabile da: Mago');
  await expect(shop(page).getByRole('button', { name: /Veste da apprendista/ })).toHaveClass(/dim/);
  await expect(shop(page).getByRole('button', { name: /Pugnale/ })).toContainText('Usabile da: tutte le classi');

  await shop(page).getByRole('button', { name: /Moneta del Fato/ }).scrollIntoViewIfNeeded();
  await expect(shop(page)).toContainText('Merce rara, solo da Ottavio');
  await expect(shop(page).getByRole('button', { name: /Moneta del Fato/ })).toContainText('Pezzo unico');
  await shot(page, info, 'rare');

  // The keyboard and the D-pad go through the same list.
  await shop(page).getByRole('button', { name: 'Vendi' }).click();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await confirm(page, 'Pozione curativa minore', 'Vendi');
  await expect(shop(page)).toContainText('25 mo');
  await expect(shop(page).getByRole('button', { name: /Pozione curativa minore/ })).toBeFocused();
  await page.waitForTimeout(100);
  await shot(page, info, 'sell');
  await page.keyboard.press('Escape');
  await expect(shop(page)).toHaveCount(0);

  if (info.project.name === 'mobile') await page.locator('.deck-icon', { hasText: 'Zaino' }).tap();
  else await page.keyboard.press('i');
  await expect(bag(page)).toContainText('Posti 2/22');
  await bag(page).getByRole('button', { name: /Pozione curativa minore/ }).click();
  await confirm(page, 'Pozione curativa minore', 'Bevi');
  await expect(page.getByRole('status')).toHaveText(/Recuperi \d+ PF/);
  await bag(page).getByRole('button', { name: /Corazza a strisce/ }).click();
  await confirm(page, 'Corazza a strisce', 'Equipaggia');
  await expect(bag(page).getByRole('button', { name: /Cotta di maglia/ })).toContainText('x1');
  await page.waitForTimeout(100);
  await shot(page, info, 'bag');
  await bag(page).getByRole('button', { name: /Spada lunga/ }).click();
  await expect(page.getByRole('status').last()).toHaveText("Ti serve un'arma in mano");
  const size = page.viewportSize()!;
  if (info.project.name === 'mobile') await page.setViewportSize({ width: 320, height: 568 });
  await page.waitForTimeout(150);
  await shot(page, info, 'bag-small');
  await expect(bag(page).getByRole('button', { name: 'Indietro' })).toBeInViewport({ ratio: 1 });
  await page.setViewportSize(size);
  await page.keyboard.press('Escape');
  await expect(world(page)).not.toContainText('PF 5/');
  await page.keyboard.press('m');
  await page.waitForTimeout(100);
  await shot(page, info, 'pause');
  await page.getByRole('button', { name: 'Scheda' }).click();
  await expect(dialog(page, 'Scheda del personaggio')).toContainText('CA 17');
});

test('a unique piece can be bought once', async ({ page }) => {
  await arrive(page, '&coins=900');
  await page.keyboard.press('Enter');
  const coin = shop(page).getByRole('button', { name: /Moneta del Fato/ });
  await coin.click();
  await confirm(page, 'Moneta del Fato', 'Compra');
  await expect(coin).toContainText('Tuo');
  await coin.click();
  await expect(page.getByRole('status').last()).toHaveText("È un pezzo unico, e ce l'hai già");
});

test('sleep at the inn', async ({ page }, info) => {
  await arrive(page, '&hp=3');
  await expect(world(page)).toContainText('PF 3/20');
  await walkTo(page, { x: 17, y: 15 });
  await press(page, 'up');
  await page.waitForTimeout(150);
  expect(await position(page)).toEqual({ x: 17, y: 15 });
  await shot(page, info, 'inn');
  await page.keyboard.press('Enter');
  const ask = dialog(page, 'Dormire alla locanda?');
  await expect(ask).toContainText('offre la casa');
  await page.waitForTimeout(100);
  await shot(page, info, 'sleep');
  await ask.getByRole('button', { name: 'Riposa', exact: true }).click();
  await expect(message(page)).toContainText('Dormi in un letto vero');
  await dismissMessages(page);
  await expect(world(page)).toContainText('PF 20/20');
});

test('the village is at peace right after the class choice', async ({ page }, info) => {
  const songs: string[] = [];
  page.on('request', (r) => { const song = /theme_(\w+)\./.exec(r.url()); if (song) songs.push(song[1]); });
  await page.goto('/?step=3');
  await expect(message(page)).toBeVisible();
  await fast(page);
  await dismissMessages(page);
  await page.keyboard.press('Enter');
  await dismissMessages(page);
  await page.getByRole('button', { name: 'Scegli', exact: true }).click();
  await page.getByRole('button', { name: 'Conferma', exact: true }).click();
  await expect(message(page)).toBeVisible();
  await dismissMessages(page);
  await expect.poll(() => songs).toContain('village');
  await page.waitForTimeout(700);
  await walkTo(page, { x: 8, y: 15 });
  await press(page, 'up');
  await page.waitForTimeout(150);
  await shot(page, info, 'peace');
  await page.keyboard.press('Enter');
  await expect(shop(page)).toContainText('15 mo');
});
