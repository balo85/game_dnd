import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import type { Session } from '../core/session';
import type { Drop } from '../rules/crafting';
import { h, img } from './dom';
import { itemCount } from './item';
import { MenuScreen } from './menu';
import { openSaves } from './saves';

/** After a defeat the player goes back to the last safe place, paying the tribute shown here, or loads a saved game. */
export class DeathScreen extends MenuScreen {
  constructor(ctx: GameContext, session: Session, taken: Drop[], onChoice: (choice: 'back' | 'loaded') => void) {
    super(ctx, 'screen-modal screen-death');
    const back = this.button('ui.death.back', () => {
      ctx.ui.close(this);
      onChoice('back');
    }, 'btn-primary');
    back.textContent = t('ui.death.back', { place: t(ctx.data.biomes[session.lastSafeHub.biome].name_key) });
    const load = this.button('ui.death.load', () => openSaves(ctx, 'load', () => onChoice('loaded')));
    this.rows = [[back], [load]];
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', t('ui.death.title'));
    this.el.append(h('div', 'panel dialog', {}, img('death', 'portrait'), h('h2', '', {}, t('ui.death.title')), h('p', '', {}, t('ui.death.speech')),
      h('p', 'toll scroll', {}, taken.length ? t('ui.death.toll', { items: taken.map((d) => itemCount(ctx.data.items[d.item], d.qty)).join(', ') }) : t('ui.death.nothing')), back, load));
  }
}
