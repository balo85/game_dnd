import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import { gearOf, maxHp, nextLevelXp, type Session } from '../core/session';
import { armorClass } from '../rules/combat';
import type { Ability, Slot } from '../rules/data';
import { abilityModifier } from '../rules/dice';
import { h } from './dom';
import { itemName } from './item';
import { heroPortrait, PageScreen, selector, signedMod } from './page';
import { meter } from './world';

const ABILITIES: readonly Ability[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const SLOTS: readonly Slot[] = ['weapon', 'head', 'chest', 'boots', 'ring', 'backpack'];

/** Character sheet with scores, equipment and the ability tree. */
export class SheetScreen extends PageScreen {
  private session: Session;

  constructor(ctx: GameContext, session: Session) {
    super(ctx, t('ui.sheet.title'));
    this.session = session;
    const cls = ctx.data.classes[session.classId];
    const max = maxHp(session, ctx.data);
    const hp = meter('hp');
    hp.set(session.hp, max);
    const tab = (key: string): HTMLButtonElement => this.button(key, () => {}, 'choice');
    const tabs = { stats: tab('ui.sheet.stats'), equipment: tab('ui.sheet.equipment'), abilities: tab('ui.sheet.abilities') };
    const select = selector(tabs, (id) => {
      this.body.replaceChildren(this[id]());
      this.body.scrollTop = 0;
    });
    const next = nextLevelXp(session, ctx.data);
    const xp = next === null ? t('ui.hud.xp_max', { xp: session.xp }) : t('ui.hud.xp', { xp: session.xp, next });
    this.panel.prepend(
      h('header', 'hero', {}, heroPortrait(ctx, cls), h('div', '', {},
        h('div', 'plate-line', {}, h('h2', '', {}, t(cls.name_key)), h('span', '', {}, t('ui.hud.level', { level: session.level }))),
        hp.el,
        h('div', 'plate-line', {}, h('span', '', {}, t('ui.hud.hp', { hp: session.hp, max })), h('span', '', {}, t('ui.hud.ac', { ac: armorClass(cls, gearOf(session, ctx.data)) })), h('span', '', {}, xp)))),
      h('div', 'tabs', {}, tabs.stats, tabs.equipment, tabs.abilities));
    this.rows = [[tabs.stats, tabs.equipment, tabs.abilities], [this.back]];
    select('stats');
  }

  private stats(): HTMLElement {
    const { stats } = this.ctx.data.classes[this.session.classId];
    return h('dl', 'scores', {}, ...ABILITIES.map((a) => h('div', '', {}, h('dt', '', {}, t(`stat.${a}`)), h('dd', '', {}, String(stats[a]), h('b', '', {}, signedMod(abilityModifier(stats[a])))))));
  }

  private equipment(): HTMLElement {
    const { items } = this.ctx.data;
    const found = this.session.questItems.map((id) => t(items[id].name_key));
    return h('dl', 'slots', {}, ...(found.length ? [h('div', 'wide', {}, h('dt', '', {}, t('ui.sheet.quest_items')), h('dd', '', {}, found.join(', ')))] : []), ...SLOTS.map((slot) => {
      const id = this.session.equipment[slot];
      return h('div', id ? '' : 'empty', {}, h('dt', '', {}, t(`slot.${slot}`)), h('dd', '', {}, id ? itemName(items[id]) : t('ui.sheet.empty')));
    }));
  }

  private abilities(): HTMLElement {
    const { abilities } = this.ctx.data.classes[this.session.classId];
    if (!abilities.length) return h('p', '', {}, t('combat.no_ability'));
    return h('ol', 'tree', {}, ...abilities.map((a) => {
      const open = a.level <= this.session.level;
      return h('li', open ? 'open' : '', {},
        h('div', 'plate-line', {}, h('b', '', {}, t(a.name_key)), h('small', '', {}, open ? t('ui.sheet.unlocked') : t('ui.sheet.locked', { level: a.level }))),
        h('p', '', {}, t(a.description_key)));
    }));
  }
}
