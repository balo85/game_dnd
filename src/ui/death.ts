import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import type { Drop } from '../rules/crafting';
import { h, img } from './dom';
import { itemCount } from './item';
import { MenuScreen } from './menu';

/** Death sends the hero back to the world, and shows the tribute taken from the bag. */
export class DeathScreen extends MenuScreen {
  private back: HTMLButtonElement;

  constructor(ctx: GameContext, taken: Drop[], onBack: () => void) {
    super(ctx, 'screen-modal screen-death');
    this.back = this.button('ui.death.back', () => {
      ctx.ui.close(this);
      onBack();
    }, 'btn-primary');
    this.rows = [[this.back]];
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', t('ui.death.title'));
    this.el.append(h('div', 'panel dialog', {}, img('death', 'portrait'), h('h2', '', {}, t('ui.death.title')), h('p', '', {}, t('ui.death.speech')),
      h('p', 'toll scroll', {}, taken.length ? t('ui.death.toll', { items: taken.map((d) => itemCount(ctx.data.items[d.item], d.qty)).join(', ') }) : t('ui.death.nothing')), this.back));
  }
}
