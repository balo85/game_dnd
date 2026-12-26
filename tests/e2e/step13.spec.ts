import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dismissMessages, openPause, press, shot, walkTo, watchProblems, world } from './helpers';

watchProblems();

const dialog = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });

async function village(page: Page, query = ''): Promise<void> {
  await page.goto(`/?step=7${query}`);
  await expect(world(page)).toBeVisible();
  await dismissMessages(page);
}

/** Faces a solid tile and confirms until its page opens. */
async function open(page: Page, side: 'up' | 'down', title: string): Promise<void> {
  await expect(async () => {
    if (!(await dialog(page, title).count())) {
      await press(page, side);
      await page.keyboard.press('Enter');
    }
    await expect(dialog(page, title)).toBeVisible({ timeout: 1000 });
  }).toPass();
}

test('the hall of trophies blurs the relics that are still missing', async ({ page }, info) => {
  await village(page, '&done=3');
  await walkTo(page, { x: 9, y: 20 });
  await shot(page, info, 'hall-outside');
  await open(page, 'up', 'Sala dei Trofei');
  const hall = dialog(page, 'Sala dei Trofei');
  await expect(hall).toContainText('Reliquie recuperate: 3 su 9');
  await expect(hall.locator('.relic.blurred')).toHaveCount(6);
  await expect(hall).not.toContainText('Cuore di Aethel');
  await shot(page, info, 'hall');
  await expect(hall.getByRole('button', { name: 'Da recuperare' }).first()).toBeDisabled();
  await hall.getByRole('button', { name: "Astrolabio d'Ottone" }).click();
  const relic = dialog(page, "Astrolabio d'Ottone");
  await expect(relic).toContainText('Prati Soleggiati');
  await expect(relic).toContainText("l'ora di pranzo");
  await shot(page, info, 'relic');
  await page.keyboard.press('Escape');
  await expect(hall).toBeVisible();
});

test('the cemetery is empty at first', async ({ page }, info) => {
  await village(page);
  await walkTo(page, { x: 16, y: 18 });
  await shot(page, info, 'cemetery-empty');
  await open(page, 'up', 'Cimitero degli Amici');
  await expect(dialog(page, 'Cimitero degli Amici')).toContainText('Nessuna lapide');
});

test('each fallen pet has a gravestone with an epitaph', async ({ page }, info) => {
  await village(page, '&graves=6&seed=4');
  await walkTo(page, { x: 16, y: 18 });
  await shot(page, info, 'cemetery');
  await open(page, 'up', 'Cimitero degli Amici');
  const graves = dialog(page, 'Cimitero degli Amici');
  await expect(graves).toContainText('Amici da ricordare: 6');
  await expect(graves.locator('.grave')).toHaveCount(6);
  await expect(graves.locator('.grave').first()).toContainText('Lupo. Bioma 1: Dintorni di Poggioquercia');
  await expect(graves).not.toContainText(/\{\w+\}/);
  await shot(page, info, 'graves');
});

test('the village is repaired as the hero goes on', async ({ page }, info) => {
  for (const done of [1, 5, 9]) {
    await page.goto(`/?step=7&done=${done}`);
    await expect(world(page)).toContainText(done > 1 ? `${done} lavori finiti` : 'Lavori finiti: la bottega di Ottavio');
    await dismissMessages(page);
    // Around the merchant, who stands in front of the hero.
    await walkTo(page, { x: 10, y: 15 });
    await walkTo(page, { x: 13, y: 12 });
    await shot(page, info, `village-${done}`);
  }
  await walkTo(page, { x: 11, y: 8 });
  await walkTo(page, { x: 12, y: 10 });
  await press(page, 'up');
  await page.keyboard.press('Enter');
  await expect(page.locator('.screen-message')).toContainText('di nuovo limpida');
});

/** Opens the card of the first monster of the bestiary. */
async function openCard(page: Page): Promise<void> {
  await page.goto('/?step=3&class=warrior&met=wolf');
  await expect(world(page)).toBeVisible();
  await dismissMessages(page);
  await openPause(page);
  await page.getByRole('button', { name: 'Bestiario' }).click();
  await dialog(page, 'Bestiario').getByRole('button', { name: 'Lupo' }).click();
  await expect(dialog(page, 'Lupo')).toContainText('Primo incontro');
  await dialog(page, 'Lupo').getByRole('button', { name: 'Condividi scheda' }).click();
  // The status tells what happened to a card that does not appear.
  await expect(page.locator('.card-page .form-status')).toContainText('WhatsApp');
  await expect(page.getByAltText('Scheda di Lupo')).toBeVisible();
}

test('a monster card goes to the apps of the phone', async ({ page }, info) => {
  await page.addInitScript(() => {
    const shared: { name: string; type: string; size: number }[] = [];
    Object.assign(window, { shared });
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ files }: ShareData) => {
      if (shared.length) throw new DOMException('Closed', 'AbortError');
      shared.push(...files!.map(({ name, type, size }) => ({ name, type, size })));
    } });
  });
  await openCard(page);
  await shot(page, info, 'card');
  const share = page.getByRole('button', { name: 'Condividi', exact: true });
  await share.click();
  const shared = () => page.evaluate(() => (window as unknown as { shared: { name: string; type: string; size: number }[] }).shared);
  expect(await shared()).toMatchObject([{ name: 'wolf.png', type: 'image/png' }]);
  // Closing the list of apps is not an error.
  await share.click();
  await expect(page.locator('.card-page .form-status')).toContainText('WhatsApp, Instagram');
});

test('a monster card can be saved where sharing is missing', async ({ page }, info) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined }));
  await openCard(page);
  await expect(page.getByRole('button', { name: 'Condividi', exact: true })).toHaveCount(0);
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Salva immagine' }).click()]);
  expect(file.suggestedFilename()).toBe('wolf.png');
  const png = readFileSync(await file.path());
  // Width and height in the header of the picture.
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350]);
  await file.saveAs(info.outputPath('wolf-card.png'));
  await expect(page.locator('.card-page .form-status')).toHaveText('Immagine salvata tra i download.');
});
