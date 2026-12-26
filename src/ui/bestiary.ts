import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import { metAt } from '../core/memorial';
import { knownWeaknesses, type Session } from '../core/session';
import type { MonsterDef } from '../rules/data';
import { CardScreen } from './card';
import { h } from './dom';
import { fact, PageScreen } from './page';

const COLUMNS = 3;

const sprite = (m: MonsterDef): HTMLImageElement => h('img', 'monster', { src: m.sprite, alt: '', draggable: 'false' });

/** Every monster of the game. The ones never met stay unknown. */
export class BestiaryScreen extends PageScreen {
  constructor(ctx: GameContext, session: Session) {
    super(ctx, t('ui.bestiary.title'));
    const all = Object.values(ctx.data.monsters);
    const cells = all.map((m) => {
      if (!session.unlockedBestiary.includes(m.id)) {
        const el = this.lockedButton('ui.bestiary.unknown', 'ui.bestiary.unknown');
        el.replaceChildren(h('span', 'monster unknown', { 'aria-hidden': 'true' }, '?'), h('span', '', {}, t('ui.bestiary.unknown')));
        return el;
      }
      const el = this.button(m.name_key, () => ctx.ui.push(new MonsterScreen(ctx, session, m)));
      el.replaceChildren(sprite(m), h('span', '', {}, t(m.name_key)));
      return el;
    });
    this.panel.prepend(h('header', '', {}, h('h2', '', {}, t('ui.bestiary.title')), h('p', '', {}, t('ui.bestiary.found', { found: session.unlockedBestiary.length, total: all.length }))));
    this.body.append(h('div', 'monster-grid', {}, ...cells));
    for (let i = 0; i < cells.length; i += COLUMNS) this.rows.push(cells.slice(i, i + COLUMNS));
    this.rows.push([this.back]);
  }
}

class MonsterScreen extends PageScreen {
  constructor(ctx: GameContext, session: Session, m: MonsterDef) {
    super(ctx, t(m.name_key));
    const { types, complete } = knownWeaknesses(session, m);
    const weaknesses = types.map((d) => t(`damage.${d}`));
    if (!complete) weaknesses.push(t('ui.bestiary.hidden'));
    else if (!weaknesses.length) weaknesses.push(t('ui.bestiary.none'));
    this.panel.prepend(h('header', 'hero', {}, sprite(m), h('div', '', {},
      h('h2', '', {}, t(m.name_key)),
      h('div', 'plate-line', {}, h('span', '', {}, t(`monster_type.${m.type}`)), h('span', '', {}, t('ui.hud.max_hp', { max: m.stats.hp })), h('span', '', {}, t('ui.hud.ac', { ac: m.stats.ac }))))));
    this.body.append(
      fact('ui.bestiary.weaknesses', weaknesses.join(', ')),
      fact('ui.bestiary.met', t(ctx.data.biomes[metAt(session, m)].name_key)),
      fact('ui.bestiary.habitat', t(m.bestiary.habitat_key)),
      fact('ui.bestiary.social', t(m.bestiary.social_key)),
      h('blockquote', '', {}, h('b', '', {}, t('ui.bestiary.note')), h('p', '', {}, t(m.bestiary.monk_note_key))));
    const share = this.button('ui.card.open', () => ctx.ui.push(new CardScreen(ctx, session, m)));
    this.panel.insertBefore(share, this.back);
    this.rows = [[share], [this.back]];
    this.focused = this.back;
  }
}
