import { expect, test, type Page } from '@playwright/test';

let problems: string[] = [];
test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /^(Missing translation|Audio unavailable)/.test(m.text())) problems.push(m.text()); });
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Gioca come Ospite' })).toBeVisible();
});
test.afterEach(() => expect(problems).toEqual([]));

const shot = (page: Page, info: { outputPath(n: string): string }, name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
const storyText = (page: Page) => page.locator('.screen-story [aria-live]').textContent();

test('guest plays the prologue to the end', async ({ page }, info) => {
  const mobile = info.project.name === 'mobile';
  const confirm = () => (mobile ? page.locator('.round.a').tap() : page.keyboard.press('Enter'));
  await page.waitForTimeout(900);
  await shot(page, info, '00-title');
  await confirm();
  await expect(page.getByRole('dialog', { name: 'Partita da Ospite' })).toContainText('non vengono salvati');
  await shot(page, info, '01-guest');
  await confirm();
  await expect(page.locator('.screen-story')).toBeVisible();

  await page.getByTestId('speed').click();
  await expect(page.getByTestId('speed')).toHaveAttribute('data-speed', '2');

  const seen: string[] = [];
  for (let i = 0; i < 11; i++) {
    const text = (await storyText(page))!;
    expect(seen).not.toContain(text);
    seen.push(text);
    await confirm();
    await expect(page.locator('.story-box.complete')).toBeVisible();
    await page.waitForTimeout(850);
    await shot(page, info, `1${String(i).padStart(2, '0')}-slide`);
    await confirm();
    if (i < 10) await expect.poll(() => storyText(page)).not.toBe(text);
  }
  await expect(page.getByRole('heading', { name: 'Fine del prologo' })).toBeVisible();
  await page.waitForTimeout(500);
  await shot(page, info, '20-end');
  await page.getByRole('button', { name: 'Torna al menu' }).click();
  await expect(page.getByRole('button', { name: 'Gioca come Ospite' })).toBeVisible();
});

test('sign-in and sign-up stay locked', async ({ page }) => {
  for (const name of ['Accedi', 'Registrati']) {
    const button = page.getByRole('button', { name });
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    await button.click({ force: true });
    await expect(page.getByRole('status')).toHaveText('Non ancora disponibile');
    await expect(page.locator('.screen')).toHaveCount(1);
  }
});

test('settings change volume, speed and touch controls', async ({ page }, info) => {
  await page.getByRole('button', { name: 'Impostazioni' }).click();
  const panel = page.getByRole('dialog', { name: 'Impostazioni' });
  await shot(page, info, 'settings');
  const music = panel.getByRole('switch', { name: 'Musica' });
  await expect(music).toHaveAttribute('aria-checked', 'true');
  await music.click();
  await expect(music).toHaveAttribute('aria-checked', 'false');
  await panel.getByRole('button', { name: '2x' }).click();
  await expect(panel.getByRole('button', { name: '2x' })).toHaveAttribute('aria-pressed', 'true');
  const deck = page.locator('.deck');
  await panel.getByRole('button', { name: 'No', exact: true }).click();
  await expect(deck).toBeHidden();
  await panel.getByRole('button', { name: 'Sì', exact: true }).click();
  await expect(deck).toBeVisible();
  const overflow = await panel.locator('.panel').evaluate((el) => el.scrollHeight - el.clientHeight);
  expect(overflow).toBeLessThanOrEqual(1);
  await panel.getByRole('button', { name: 'Indietro' }).click();
  await expect(panel).toHaveCount(0);
});

test('skipping asks first, and pausing freezes the text', async ({ page }) => {
  await page.getByRole('button', { name: 'Gioca come Ospite' }).click();
  await page.getByRole('button', { name: "Inizia l'avventura" }).click();
  await page.getByRole('button', { name: 'Salta' }).click();
  const typed = await page.locator('.story-box p span').first().textContent();
  await page.waitForTimeout(400);
  expect(await page.locator('.story-box p span').first().textContent()).toBe(typed);
  await page.getByRole('button', { name: 'Continua a guardare' }).click();
  await expect(page.locator('.story-box.complete')).toBeVisible();
  await page.getByRole('button', { name: 'Salta' }).click();
  await page.getByRole('button', { name: 'Salta il prologo' }).click();
  await expect(page.getByRole('heading', { name: 'Fine del prologo' })).toBeVisible();
  await page.getByRole('button', { name: 'Rivedi il prologo' }).click();
  await expect(page.locator('.screen-story')).toBeVisible();
});

test('music and effects reach the output, and muting silences them', async ({ page }) => {
  // Taps the final node of the audio graph, so the test hears what the player hears.
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect as (this: AudioNode, ...a: unknown[]) => unknown;
    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
      if (args[0] instanceof AudioDestinationNode) {
        const probe = new AnalyserNode(this.context, { fftSize: 8192 });
        connect.call(this, probe);
        Object.assign(window, { peak: () => {
          const d = new Float32Array(probe.fftSize);
          probe.getFloatTimeDomainData(d);
          return d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
        } });
      }
      return connect.apply(this, args);
    } as typeof AudioNode.prototype.connect;
  });
  await page.reload();
  const peak = () => page.evaluate(() => (window as unknown as { peak?: () => number }).peak?.() ?? 0);
  expect(await peak()).toBe(0);
  await page.getByRole('button', { name: 'Impostazioni' }).click();
  await expect.poll(peak).toBeGreaterThan(0.01);
  await page.getByRole('switch', { name: 'Effetti' }).click();
  await page.getByRole('switch', { name: 'Musica' }).click();
  await expect.poll(peak).toBeLessThan(0.0005);
  await page.getByRole('switch', { name: 'Musica' }).click();
  await expect.poll(peak).toBeGreaterThan(0.01);
});

test.describe('desktop only', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'desktop'));

  test('keyboard drives every menu control', async ({ page }) => {
    await expect(page.locator('.deck')).toBeHidden();
    await expect(page.locator('.hints')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Gioca come Ospite' })).toBeFocused();
    await page.keyboard.press('s');
    await expect(page.getByRole('button', { name: 'Accedi' })).toBeFocused();
    await page.keyboard.press('d');
    await expect(page.getByRole('button', { name: 'Registrati' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Space');
    const panel = page.getByRole('dialog', { name: 'Impostazioni' });
    await expect(panel).toBeVisible();
    await page.keyboard.press('d');
    const slider = panel.getByRole('slider', { name: 'Volume della musica' });
    await expect(slider).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(slider).toHaveValue('8');
    await page.keyboard.down('a');
    await expect(slider).toHaveValue('0');
    await page.keyboard.up('a');
    await page.keyboard.press('f');
    await expect(panel.getByRole('button', { name: '2x' })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Impostazioni' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(panel).toBeVisible();
    await page.mouse.click(720, 450, { button: 'right' });
    await expect(panel).toHaveCount(0);
  });

  test('2x types the story twice as fast', async ({ page }) => {
    // Characters per second, timed inside the page on animation frames.
    const typingRate = () => page.evaluate(() => new Promise<number>((resolve) => {
      const shown = document.querySelector('.story-box p span')!;
      const count = () => shown.textContent!.length;
      const from = { n: count(), t: performance.now() };
      const step = () => {
        const n = count() - from.n;
        if (n >= 30) resolve((n / (performance.now() - from.t)) * 1000);
        else requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }));
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await expect(page.locator('.screen-story')).toBeVisible();
    const slow = await typingRate();
    await expect(page.locator('.story-box.complete')).toBeVisible();
    await page.keyboard.press('f');
    await expect(page.getByTestId('speed')).toHaveAttribute('data-speed', '2');
    await page.keyboard.press('Enter');
    const fast = await typingRate();
    expect(fast / slow).toBeGreaterThan(1.7);
    expect(fast / slow).toBeLessThan(2.3);
  });
});

test.describe('mobile only', () => {
  test.beforeEach(({}, info) => test.skip(info.project.name !== 'mobile'));

  test('D-pad moves focus and stays usable in every phone size', async ({ page }, info) => {
    const pad = (await page.locator('.dpad').boundingBox())!;
    await page.touchscreen.tap(pad.x + pad.width / 2, pad.y + pad.height * 0.85);
    await expect(page.getByRole('button', { name: 'Accedi' })).toBeFocused();
    for (const [w, h] of [[320, 568], [375, 667], [390, 844], [844, 390]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(250);
      await shot(page, info, `title-${w}x${h}`);
      for (const el of await page.locator('.btn, .dpad, .round, .deck-icon').all()) {
        const b = (await el.boundingBox())!;
        expect(b.height).toBeGreaterThanOrEqual(47.5);
        expect(b.width).toBeGreaterThanOrEqual(47.5);
        expect(b.x).toBeGreaterThanOrEqual(-0.5);
        expect(b.x + b.width).toBeLessThanOrEqual(w + 0.5);
        expect(b.y + b.height).toBeLessThanOrEqual(h + 0.5);
      }
      await page.getByRole('button', { name: 'Impostazioni' }).click();
      await shot(page, info, `settings-${w}x${h}`);
      expect(await page.locator('.panel').evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
      await page.locator('.round.b').tap();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
  });
});
