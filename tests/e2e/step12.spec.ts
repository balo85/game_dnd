import { expect, test, type Page } from '@playwright/test';
import { cpSync, createReadStream, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
// @ts-expect-error: a build script without types.
import { writeWorker } from '../../tools/pwa/plugin.mjs';
import { dismissMessages, openPause, outcome, position, press, saveAs, shot, signedIn, stored, watchProblems, world } from './helpers';

watchProblems();

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const slots = (page: Page) => page.locator('.slot');
const note = (page: Page) => page.locator('.title-note');

/** Waits until the whole game is on the device. */
async function downloaded(page: Page): Promise<void> {
  await expect(note(page)).toHaveText('Pronto anche offline', { timeout: 60_000 });
}
async function greeted(page: Page): Promise<void> {
  await expect(page.locator('.screen-message')).toBeVisible();
  await dismissMessages(page);
}
/** Starts in the woods with the whole game on the device, so going offline breaks nothing. */
async function woodsOffline(page: Page): Promise<void> {
  await signedIn(page, '/?offline');
  await downloaded(page);
  await page.goto('/?step=4&seed=7');
  await greeted(page);
}
/** Name of the first game in the account. */
const online = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('fake-cloud')!).accounts['ann@example.com'].slots['1']?.name as string | undefined);

test('the game can be installed', async ({ page, request }) => {
  await page.goto('/');
  const address = await page.locator('link[rel=manifest]').getAttribute('href');
  const manifest = await (await request.get(address!)).json() as { display: string; start_url: string; icons: { src: string; sizes: string; purpose: string }[] };
  expect(manifest).toMatchObject({ display: 'standalone', start_url: './' });
  expect(manifest.icons.map((i) => `${i.sizes} ${i.purpose}`)).toEqual(['192x192 any', '512x512 any', '512x512 maskable']);
  for (const { src, sizes } of manifest.icons) {
    const png = await (await request.get(src)).body();
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(sizes);
  }
});

test('a guest plays, saves and loads without a network', async ({ page, context }, info) => {
  test.setTimeout(150_000);
  await page.goto('/?offline&seed=3');
  await downloaded(page);
  await context.setOffline(true);
  await page.reload();
  await expect(button(page, 'Gioca come Ospite')).toBeVisible();
  await button(page, 'Gioca come Ospite').click();
  await button(page, "Inizia l'avventura").click();
  await button(page, 'Salta').click();
  await button(page, 'Salta la scena').click();
  await greeted(page);
  await saveAs(page, 0, 'In treno');
  await page.reload();
  await expect(button(page, 'Carica partita')).toBeFocused();
  await shot(page, info, 'title-guest-games');
  await button(page, 'Carica partita').click();
  await slots(page).first().click();
  await expect(world(page)).toHaveAttribute('data-biome', 'village_outskirts');
});

test('a game saved without a network reaches the account when it is back', async ({ page, context }, info) => {
  test.setTimeout(120_000);
  await woodsOffline(page);
  await context.setOffline(true);
  await openPause(page);
  await button(page, 'Salva partita').click();
  await expect(outcome(page)).toContainText('Sei offline');
  await slots(page).first().click();
  await page.getByRole('textbox', { name: 'Nome della partita' }).fill('In treno');
  await page.keyboard.press('Enter');
  await expect(outcome(page)).toContainText('appena torna la rete');
  await expect(slots(page).first()).toContainText('Da sincronizzare');
  await shot(page, info, 'saves-offline');
  expect(await online(page)).toBeUndefined();
  await context.setOffline(false);
  await expect.poll(() => online(page)).toBe('In treno');
});

test('two versions of a game wait for the choice of the player', async ({ page, context }, info) => {
  test.setTimeout(120_000);
  await woodsOffline(page);
  await saveAs(page, 0, 'Computer');
  await context.setOffline(true);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  const start = await position(page);
  await expect(async () => {
    await press(page, 'down');
    expect(await position(page)).not.toEqual(start);
  }).toPass();
  await openPause(page);
  await button(page, 'Salva partita').click();
  await slots(page).first().click();
  await button(page, 'Sovrascrivi').click();
  await expect(slots(page).first()).toContainText('Da sincronizzare');
  await page.evaluate(() => {
    const store = JSON.parse(localStorage.getItem('fake-cloud')!);
    Object.assign(store.accounts['ann@example.com'].slots['1'], { name: 'Telefono', savedAt: Date.now() + 5000 });
    localStorage.setItem('fake-cloud', JSON.stringify(store));
  });
  await context.setOffline(false);
  await button(page, 'Riprova').click();
  await expect(slots(page).first()).toContainText('Due versioni');
  expect(await online(page)).toBe('Telefono');
  await slots(page).first().click();
  await expect(page.getByRole('dialog', { name: 'Quale partita tieni?' })).toBeVisible();
  await shot(page, info, 'two-versions');
  await page.getByRole('button', { name: /^Questo dispositivo/ }).click();
  await expect(slots(page).first()).not.toContainText('Due versioni');
  expect(await online(page)).toBe('Computer');
  expect((await stored(page)).position).not.toMatchObject(start);
});

test('the title fits every phone size with all its choices', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile');
  await page.goto('/?step=4&seed=7&offline');
  await greeted(page);
  await saveAs(page, 0, 'Ospite');
  await page.goto('/?offline');
  await expect(note(page)).not.toBeEmpty();
  for (const [width, height] of [[320, 568], [412, 839], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(250);
    await shot(page, info, `title-${width}`);
    for (const el of await page.locator('.title-menu .btn, .title-note, .logo').all()) await expect(el).toBeInViewport({ ratio: 1 });
    const [logo, menu] = await Promise.all(['.logo', '.title-menu'].map((s) => page.locator(s).boundingBox()));
    expect(logo!.y + logo!.height).toBeLessThanOrEqual(menu!.y);
  }
});

test.describe('updates', () => {
  const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  let site: string;
  let server: Server;
  let address: string;
  /** File that the connection never delivers. */
  let broken: string | null;

  test.beforeEach(async () => {
    site = mkdtempSync(join(tmpdir(), 'game-dnd-'));
    cpSync('test-dist', site, { recursive: true });
    broken = null;
    server = createServer((request, response) => {
      const name = new URL(request.url!, 'http://site').pathname.slice(1) || 'index.html';
      const file = join(site, name);
      if (name === broken) request.socket.destroy();
      else if (!existsSync(file)) response.writeHead(404).end();
      else {
        response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
        createReadStream(file).pipe(response);
      }
    });
    await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve); });
    address = `http://127.0.0.1:${(server.address() as AddressInfo).port}/?offline`;
  });
  test.afterEach(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => { server.close(resolve); });
    rmSync(site, { recursive: true });
  });

  /** Publishes a version with another name for the credits. */
  function publish(credits: string): void {
    const file = join(site, 'locales/it.json');
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), 'ui.title.credits': credits }));
    writeWorker(site);
  }

  test('a new version waits for the player, and a broken download changes nothing', async ({ page }, info) => {
    test.setTimeout(150_000);
    await page.goto(address);
    await downloaded(page);
    publish('Autori');
    broken = 'locales/it.json';
    const failed = page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => new Promise<string>((resolve) => {
      r!.addEventListener('updatefound', () => {
        const worker = r!.installing!;
        worker.addEventListener('statechange', () => resolve(worker.state));
      });
      void r!.update();
    })));
    expect(await failed).toBe('redundant');
    await page.reload();
    await expect(button(page, 'Crediti')).toBeVisible();

    broken = null;
    await page.reload();
    await expect(button(page, 'Aggiornamento pronto')).toBeVisible({ timeout: 60_000 });
    await expect(button(page, 'Crediti')).toBeVisible();
    await shot(page, info, 'update-ready');
    await button(page, 'Aggiornamento pronto').click();
    await expect(button(page, 'Autori')).toBeVisible();
    await expect(button(page, 'Aggiornamento pronto')).toHaveCount(0);
    // Only the version in use stays on the device.
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).length)).toBe(1);
  });
});
