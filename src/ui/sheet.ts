import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import { gearOf, hasClass, maxHp, nextLevelXp, type Session } from '../core/session';
import { armorClass, canTame } from '../rules/combat';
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
    return h('div', '', {}, this.pet(), h('dl', 'scores', {}, ...ABILITIES.map((a) => h('div', '', {}, h('dt', '', {}, t(`stat.${a}`)), h('dd', '', {}, String(stats[a]), h('b', '', {}, signedMod(abilityModifier(stats[a]))))))), this.taming());
  }

  /** The monster that fights beside the hero, or how to get one. */
  private pet(): HTMLElement {
    const { pet } = this.session;
    const { monsters } = this.ctx.data;
    if (!pet) return h('p', 'fact pet', {}, h('b', '', {}, t('ui.sheet.pet')), h('span', '', {}, t(hasClass(this.session) ? 'ui.sheet.no_pet' : 'ui.sheet.no_taming')));
    const m = monsters[pet.monster];
    const hp = meter('hp');
    hp.set(pet.hp, m.stats.hp);
    return h('div', 'hero pet', {}, h('img', 'monster', { src: m.sprite, alt: '' }), h('div', '', {},
      h('div', 'plate-line', {}, h('b', '', {}, t(m.name_key)), h('span', '', {}, t('ui.hud.ac', { ac: m.stats.ac }))),
      hp.el, h('div', 'plate-line', {}, h('span', '', {}, t('ui.hud.hp', { hp: pet.hp, max: m.stats.hp })), h('span', '', {}, t(m.attacks[0].name_key), ' ', m.attacks[0].damage_dice, signedMod(m.attacks[0].damage_bonus)))));
  }

  /** Every monster the class can tame, by type, with the places where a hero with a class can meet it. */
  private taming(): HTMLElement {
    const { classes, monsters, biomes } = this.ctx.data;
    const cls = classes[this.session.classId];
    const friends = Object.values(monsters).filter((m) => canTame(cls, m));
    if (!friends.length) return h('div');
    const places = (id: string): string => Object.values(biomes).filter((b) => [...(b.grass_encounters?.pool ?? []), ...(b.generator?.spawn_pool ?? [])].some((m) => m.monster === id)).map((b) => t(b.name_key)).join(', ');
    return h('div', 'taming', {}, h('h3', '', {}, t('ui.sheet.tamable')), ...cls.tame_types.flatMap((type) => {
      const kin = friends.filter((m) => m.type === type);
      if (!kin.length) return [];
      return [h('dl', '', {}, h('dt', '', {}, t(`monster_type.${type}`)), ...kin.map((m) => h('dd', 'plate-line', {}, h('span', '', {}, t(m.name_key)), h('small', '', {}, places(m.id)))))];
    }));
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
