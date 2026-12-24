import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import type { Session } from '../core/session';
import type { PlaceDef } from '../rules/data';
import { h, img } from './dom';
import { PageScreen, selector } from './page';

/** Size of ui/world_map.png, which place positions refer to. */
const MAP = { width: 320, height: 200 };

/** Parchment map of the journey. Clouds cover the places the player has not heard of. */
export class WorldMapScreen extends PageScreen {
  constructor(ctx: GameContext, session: Session) {
    super(ctx, t('ui.map.title'));
    const { places } = ctx.data;
    const here = session.position.biome;
    const put = <T extends HTMLElement>(el: T, p: PlaceDef): T => {
      el.style.left = `${(p.x / MAP.width) * 100}%`;
      el.style.top = `${(p.y / MAP.height) * 100}%`;
      return el;
    };
    const known = places.filter((p) => session.knownPlaces.includes(p.id));
    const hidden = places.filter((p) => !known.includes(p));
    const name = h('b');
    const note = h('span');
    const buttons = Object.fromEntries(known.map((p) => {
      const el = put(this.button(p.name_key, () => {}, 'place'), p);
      el.replaceChildren(...(p.id === here ? [h('i', 'here')] : []));
      el.setAttribute('aria-label', t(p.name_key));
      return [p.id, el];
    }));
    const select = selector(buttons, (id) => {
      name.textContent = t(places.find((p) => p.id === id)!.name_key);
      note.textContent = t(id === here ? 'ui.map.here' : session.completedBiomes.includes(id) || id === places[0].id ? 'ui.map.completed' : 'ui.map.known');
    });
    this.panel.prepend(h('header', '', {}, h('h2', '', {}, t('ui.map.title'))));
    this.body.append(
      h('div', 'world-map', {}, img('world_map', 'map-art'), ...hidden.map((p) => put(img('map_fog', 'fog'), p)), ...Object.values(buttons)),
      h('div', 'plate-line map-label', { 'aria-live': 'polite' }, name, note),
      h('p', 'map-hidden', {}, t('ui.map.unknown', { count: hidden.length })));
    // Focus starts on the farthest known place, the one that matters next.
    this.rows = [Object.values(buttons), [this.back]];
    this.focused = Object.values(buttons).at(-1)!;
    select(known.at(-1)!.id);
  }
}
