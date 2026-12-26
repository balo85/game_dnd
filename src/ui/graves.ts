import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import { biomeNumber, type Grave } from '../core/memorial';
import type { Session } from '../core/session';
import { h } from './dom';
import { PageScreen } from './page';

/** The gravestones of the village, the newest first. Opens on the one in front of the hero. */
export class GravesScreen extends PageScreen {
  private facing: HTMLElement | undefined;

  constructor(ctx: GameContext, session: Session, facing?: Grave) {
    super(ctx, t('ui.graves.title'));
    const { graves } = session;
    const stones = new Map(graves.map((g) => [g, this.stone(g)]));
    this.facing = facing && stones.get(facing);
    this.panel.prepend(h('header', '', {}, h('h2', '', {}, t('ui.graves.title')), ...(graves.length ? [h('p', '', {}, t('ui.graves.count', { count: graves.length }))] : [])));
    this.body.append(...(graves.length ? [...stones.values()].reverse() : [h('p', '', {}, t('ui.graves.empty'))]));
    this.rows = [[this.back]];
  }

  override onFocus(): void {
    super.onFocus();
    this.facing?.scrollIntoView({ block: 'nearest' });
  }

  private stone(g: Grave): HTMLElement {
    const { monsters, biomes } = this.ctx.data;
    const pet = monsters[g.monster];
    const name = t(`ui.graves.name.${g.name}`);
    const biome = t(biomes[g.biome].name_key);
    const params = { name, biome, number: biomeNumber(this.ctx.data, g.biome), foe: t(monsters[g.foe].foe_key) };
    return h('article', 'grave', {}, h('img', 'monster', { src: pet.sprite, alt: '', draggable: 'false' }), h('div', '', {},
      h('h3', '', {}, name),
      h('small', '', {}, t('ui.graves.facts', { ...params, pet: t(pet.name_key) })),
      h('p', '', {}, t(`ui.graves.epitaph.${g.epitaph}`, params)),
      h('small', 'signed', {}, t('ui.graves.signed'))));
  }
}
