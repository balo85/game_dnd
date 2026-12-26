import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import { relics } from '../core/memorial';
import type { Session } from '../core/session';
import type { ItemDef } from '../rules/data';
import { h } from './dom';
import { fact, PageScreen } from './page';

const COLUMNS = 3;

/** The hall of the village with a pedestal for each relic of the journey. The ones not found yet are blurred. */
export class TrophiesScreen extends PageScreen {
  constructor(ctx: GameContext, session: Session) {
    super(ctx, t('ui.trophies.title'));
    const all = relics(ctx.data);
    const found = all.filter(({ item }) => session.questItems.includes(item.id));
    const cells = all.map((relic) => {
      const { item, biome } = relic;
      if (!found.includes(relic)) {
        const el = this.lockedButton('ui.trophies.missing', 'ui.trophies.missing');
        el.replaceChildren(picture(ctx, item, 'relic blurred'), h('span', '', {}, t('ui.trophies.missing')));
        return el;
      }
      const el = this.button(item.name_key, () => ctx.ui.push(new RelicScreen(ctx, item, biome)));
      el.replaceChildren(picture(ctx, item, 'relic'), h('span', '', {}, t(item.name_key)));
      return el;
    });
    this.panel.prepend(h('header', '', {}, h('h2', '', {}, t('ui.trophies.title')), h('p', '', {}, t('ui.trophies.found', { found: found.length, total: all.length }))));
    this.body.append(h('div', 'monster-grid trophies', {}, ...cells));
    for (let i = 0; i < cells.length; i += COLUMNS) this.rows.push(cells.slice(i, i + COLUMNS));
    this.rows.push([this.back]);
  }
}

const picture = (ctx: GameContext, item: ItemDef, className: string): HTMLImageElement => h('img', className, { src: ctx.assets.images[item.sprite!], alt: '', draggable: 'false' });

class RelicScreen extends PageScreen {
  constructor(ctx: GameContext, item: ItemDef, biome: string) {
    super(ctx, t(item.name_key));
    this.panel.prepend(h('header', 'hero', {}, picture(ctx, item, 'relic'), h('h2', '', {}, t(item.name_key))));
    this.body.append(
      fact('ui.trophies.place', t(ctx.data.biomes[biome].name_key)),
      fact('ui.trophies.story', t(item.trophy!.story_key)),
      h('blockquote', '', {}, h('b', '', {}, t('ui.bestiary.note')), h('p', '', {}, t(item.trophy!.monk_note_key))));
    this.rows = [[this.back]];
  }
}
