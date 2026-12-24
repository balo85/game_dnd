import type { Page } from '@playwright/test';
import type { MapDef } from '../../src/rules/data';
import { data } from '../unit/data';
import { combat, dismissMessages, fight, walkTo, world } from './helpers';

export { data };

export const message = (page: Page) => page.locator('.screen-message');
export const biome = (page: Page) => world(page).getAttribute('data-biome');

/** Double speed, the pace the walking helper expects. */
export async function fast(page: Page): Promise<void> {
  const button = page.getByTestId('speed');
  if ((await button.getAttribute('data-speed')) !== '2') await button.click();
}

/** Walks to a tile, fighting on the way. Returns false when a defeat sends the hero to another place. */
export async function reach(page: Page, to: { x: number; y: number }, grid?: MapDef): Promise<boolean> {
  // Grass can start a fight just after the previous walk ended.
  if (await combat(page).count()) {
    await fight(page);
    await page.waitForTimeout(450);
    await dismissMessages(page);
  }
  const from = await biome(page);
  while (!(await walkTo(page, to, grid))) {
    await fight(page);
    await page.waitForTimeout(450);
    if ((await biome(page)) !== from) return false;
    await dismissMessages(page);
  }
  return true;
}
