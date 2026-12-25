import { expect, test, type Page } from '@playwright/test';
import { combat, dismissMessages, enterVillage, fight, meetRat, position, press, shot, watchProblems, world } from './helpers';

watchProblems();

const page_ = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const slots = (page: Page) => page.locator('.slot');

/** Changes the stand-in for the online service, as another device or the server would. */
const service = (page: Page, change: (store: any) => void) => page.evaluate((code) => {
  const store = JSON.parse(localStorage.getItem('fake-cloud') ?? '{"signedIn":null,"offline":false,"accounts":{}}');
  new Function('store', `(${code})(store)`)(store);
  localStorage.setItem('fake-cloud', JSON.stringify(store));
}, change.toString());

/** Signs in as a player with a verified address before the game loads. */
async function signedIn(page: Page, address = '/', email = 'ann@example.com'): Promise<void> {
  await page.addInitScript((who) => {
    if (!localStorage.getItem('fake-cloud')) localStorage.setItem('fake-cloud', JSON.stringify({ signedIn: who, offline: false, accounts: { [who]: { password: 'secret1', verified: true, slots: {} } } }));
  }, email);
  await page.goto(address);
}

/** Waits for the greeting of the place, then closes it. */
async function greeted(page: Page): Promise<void> {
  await expect(page.locator('.screen-message')).toBeVisible();
  await dismissMessages(page);
}

async function openPause(page: Page): Promise<void> {
  await expect(world(page).or(combat(page))).toBeVisible();
  await expect(async () => {
    if (!(await page_(page, 'Pausa').count())) await page.keyboard.press('m');
    await expect(page_(page, 'Pausa')).toBeVisible({ timeout: 2000 });
  }).toPass();
}

async function saveAs(page: Page, slot: number, name: string): Promise<void> {
  await openPause(page);
  await button(page, 'Salva partita').click();
  await slots(page).nth(slot).click();
  await page.getByRole('textbox', { name: 'Nome della partita' }).fill(name);
  await page.keyboard.press('Enter');
  await expect(page.locator('.form-status')).toHaveText(`«${name}» è salvata.`);
}
async function backToWorld(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('.screen-modal')).toHaveCount(0);
}
async function quit(page: Page): Promise<void> {
  await openPause(page);
  await button(page, 'Abbandona la partita').click();
  await button(page, 'Abbandona').click();
  await expect(page.locator('.screen-title')).toBeVisible();
}

test('a new player signs up, verifies the address and signs out', async ({ page }, info) => {
  await page.goto('/');
  await button(page, 'Registrati').click();
  await shot(page, info, 'sign-up');
  const email = page.getByRole('textbox', { name: 'Email' });
  await email.click();
  // Letters that move the hero elsewhere are plain text here.
  await page.keyboard.type('wasd.mzxif@example.com');
  await expect(email).toHaveValue('wasd.mzxif@example.com');
  await page.getByLabel('Password').fill('abc');
  await page.keyboard.press('Enter');
  await expect(page.locator('.form-status')).toContainText('almeno 6 caratteri');
  await page.getByLabel('Password').fill('secret1');
  await button(page, "Crea l'account").click();

  await expect(page_(page, 'Account')).toContainText('wasd.mzxif@example.com');
  await shot(page, info, 'verify');
  await button(page, 'Ho aperto il link').click();
  await expect(page.locator('.form-status')).toContainText('non è ancora verificato');
  await service(page, (s) => { s.accounts['wasd.mzxif@example.com'].verified = true; });
  await button(page, 'Ho aperto il link').click();
  await expect(page.locator('.screen-title')).toBeVisible();
  await expect(page_(page, 'Account')).toHaveCount(0);
  await shot(page, info, 'title-signed-in');

  await button(page, 'Account').click();
  await expect(page_(page, 'Account')).toContainText('Indirizzo verificato');
  await button(page, 'Esci').click();
  await expect(button(page, 'Accedi')).toBeVisible();

  await button(page, 'Accedi').click();
  await email.fill('wasd.mzxif@example.com');
  await page.getByLabel('Password').fill('wrong');
  await page_(page, 'Accedi').getByRole('button', { name: 'Accedi', exact: true }).click();
  await expect(page.locator('.form-status')).toHaveText('Email o password non corrette.');
  await shot(page, info, 'sign-in-error');
  await button(page, 'Accedi con Google').click();
  await expect(button(page, 'Carica partita')).toBeVisible();
});

test('the account can be deleted, and the privacy notice can be read', async ({ page }, info) => {
  await signedIn(page);
  await button(page, 'Account').click();
  await button(page, 'Informativa privacy').click();
  await expect(page_(page, 'Informativa privacy')).toContainText('10 anni');
  await expect(page_(page, 'Informativa privacy')).toContainText('Cloudflare Web Analytics');
  await shot(page, info, 'privacy');
  await page.keyboard.press('Escape');
  await button(page, "Elimina l'account").click();
  await button(page, 'Elimina tutto').click();
  await expect(button(page, 'Registrati')).toBeVisible();
});

test('three games are saved, loaded, replaced and deleted', async ({ page }, info) => {
  test.setTimeout(90_000);
  await signedIn(page, '/?step=4&class=wizard&seed=7');
  await greeted(page);
  const start = await position(page);
  await saveAs(page, 0, 'Prima');
  await shot(page, info, 'saves');
  await expect(slots(page).first()).toContainText('Mago, livello 1, Bosco dei Sussurri');
  await expect(slots(page).first()).toContainText('In uso');
  for (const [i, name] of [[1, 'Seconda'], [2, 'Terza con un nome lungo!']] as const) {
    await slots(page).nth(i).click();
    await page.getByRole('textbox', { name: 'Nome della partita' }).fill(name);
    await button(page, 'Salva').click();
    await expect(slots(page).nth(i)).toContainText(name);
  }
  await expect(slots(page)).toHaveCount(3);
  await shot(page, info, 'saves-full');

  await slots(page).nth(1).click();
  await expect(page_(page, 'Salva partita').last()).toContainText('Prenderà il posto di «Seconda»');
  await shot(page, info, 'overwrite');
  await page.getByRole('textbox', { name: 'Nome della partita' }).fill('Nuova');
  await button(page, 'Sovrascrivi').click();
  await expect(slots(page).nth(1)).toContainText('Nuova');
  await button(page, 'Elimina Nuova').click();
  await button(page, 'Elimina').click();
  await expect(slots(page).nth(1)).toHaveText(/Posto libero/);
  await backToWorld(page);
  await quit(page);

  // A new visit finds the games again.
  await page.goto('/');
  await button(page, 'Carica partita').click();
  await expect(slots(page).first()).toContainText('Prima');
  await slots(page).nth(1).click();
  await expect(page.locator('.form-status')).toHaveText("Qui non c'è nessuna partita.");
  await slots(page).first().click();
  await expect(world(page)).toHaveAttribute('data-biome', 'whispering_woods');
  expect(await position(page)).toEqual(start);
});

test('a guest signs in during the game and keeps playing it', async ({ page }, info) => {
  await enterVillage(page, 1);
  await dismissMessages(page);
  await press(page, 'left');
  await openPause(page);
  await shot(page, info, 'pause');
  await button(page, 'Salva partita').click();
  await expect(page_(page, 'Serve un account')).toBeVisible();
  await button(page, 'Accedi').click();
  await button(page, 'Accedi con Google').click();
  await expect(slots(page)).toHaveCount(3);
  await slots(page).first().click();
  await button(page, 'Salva').click();
  await expect(slots(page).first()).toContainText('Partita 1');
  await backToWorld(page);
  await expect(world(page)).toHaveAttribute('data-biome', 'village_outskirts');
});

test('loading from the pause menu warns about unsaved progress', async ({ page }) => {
  await signedIn(page, '/?step=4&seed=7');
  await greeted(page);
  const start = await position(page);
  await saveAs(page, 0, 'Inizio');
  await backToWorld(page);
  await expect(async () => {
    await press(page, 'down');
    expect(await position(page)).not.toEqual(start);
  }).toPass();
  await openPause(page);
  await button(page, 'Carica partita').click();
  await slots(page).first().click();
  await expect(page_(page, 'Caricare «Inizio»?')).toContainText('andranno persi');
  await button(page, 'Carica').click();
  await expect(page.locator('.screen-modal')).toHaveCount(0);
  await expect.poll(() => position(page)).toEqual(start);
});

test('entering a safe place saves by itself in the slot in use', async ({ page }) => {
  await signedIn(page, '/?step=5&seed=7');
  await greeted(page);
  await saveAs(page, 0, 'Santuario');
  await backToWorld(page);
  await page.keyboard.press('m');
  await page_(page, 'Pausa').getByRole('button', { name: 'Mappa' }).click();
  await page.getByRole('button', { name: /Poggioquercia/ }).click();
  await button(page, 'Viaggia qui').click();
  await expect(world(page)).toHaveAttribute('data-biome', 'village_outskirts');
  await expect(page.locator('.notices')).toContainText('Partita salvata');
  const place = await page.evaluate(() => JSON.parse(JSON.parse(localStorage.getItem('fake-cloud')!).accounts['ann@example.com'].slots['1'].state).session.position.biome);
  expect(place).toBe('village_outskirts');
});

test('a fight cannot be saved, but the victory saves by itself', async ({ page }) => {
  test.setTimeout(120_000);
  const stored = () => page.evaluate(() => JSON.parse(JSON.parse(localStorage.getItem('fake-cloud')!).accounts['ann@example.com'].slots['1'].state).session as { xp: number; beaten: string[] });
  await signedIn(page, '/?seed=3');
  await button(page, 'Nuova partita').click();
  await page.getByTestId('speed').click();
  await button(page, 'Salta').click();
  await button(page, 'Salta la scena').click();
  await expect(page.locator('.screen-message')).toBeVisible();
  await dismissMessages(page);
  await saveAs(page, 0, 'Villaggio');
  await backToWorld(page);
  expect(await stored()).toMatchObject({ xp: 0, beaten: [] });
  await meetRat(page);
  await expect(combat(page)).toBeVisible();
  // The menu of a fight has the settings only.
  await page.keyboard.press('m');
  await expect(page_(page, 'Impostazioni')).toBeVisible();
  await expect(button(page, 'Salva partita')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await fight(page);
  await expect.poll(async () => (await stored()).beaten).toEqual(['giant_rat']);
});

test('a problem with the service is explained, and can be tried again', async ({ page }, info) => {
  await signedIn(page, '/', 'stranger@example.com');
  await button(page, 'Carica partita').click();
  await expect(page.locator('.form-status')).toContainText('non è ancora abilitato');
  await shot(page, info, 'not-listed');
  await service(page, (s) => { s.accounts['ann@example.com'] = { password: '', verified: true, slots: {} }; s.signedIn = 'ann@example.com'; });
  await button(page, 'Riprova').click();
  await expect(slots(page)).toHaveCount(3);
});

test('a slot changed by another device is not overwritten', async ({ page }) => {
  await signedIn(page, '/?step=4&seed=7');
  await greeted(page);
  await saveAs(page, 0, 'Computer');
  await slots(page).first().click();
  await service(page, (s) => { Object.assign(s.accounts['ann@example.com'].slots['1'], { name: 'Telefono', savedAt: Date.now() + 5000 }); });
  await button(page, 'Sovrascrivi').click();
  await expect(page.locator('.form-status')).toContainText('questo posto è cambiato', { ignoreCase: true });
  await expect(slots(page).first()).toContainText('Telefono');
});

test('the new pages fit every phone size', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile');
  await signedIn(page, '/?step=4&seed=7');
  await greeted(page);
  await saveAs(page, 0, 'Un nome di ventiquattro!');
  for (const [width, height] of [[320, 568], [844, 390]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(250);
    await shot(page, info, `saves-${width}`);
    for (const el of await page.locator('.slot, .slot-delete, .page > .btn').all()) expect((await el.boundingBox())!.height).toBeGreaterThanOrEqual(47.5);
    expect(await page.locator('.page-body').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await page.keyboard.press('Escape');
    await shot(page, info, `pause-${width}`);
    const pause = page_(page, 'Pausa').locator('.panel');
    expect(await pause.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
    await expect(button(page, 'Abbandona la partita')).toBeInViewport({ ratio: 1 });
    await button(page, 'Salva partita').click();
    await expect(slots(page)).toHaveCount(3);
  }
  await page.goto('/');
  await service(page, (s) => { s.signedIn = null; });
  await page.reload();
  await page.setViewportSize({ width: 320, height: 568 });
  await button(page, 'Accedi').click();
  await shot(page, info, 'sign-in-320');
  expect(await page.locator('.page-body').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await expect(page.getByText('Dai 10 anni')).toBeInViewport({ ratio: 1 });
});
