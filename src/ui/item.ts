import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import type { ItemDef } from '../rules/data';
import { h, img } from './dom';
import { signedMod } from './page';

/** Name of an item, with its quality when it is not standard. */
export function itemName(item: ItemDef): string {
  const name = t(item.name_key);
  if (!item.quality) return name;
  return t(item.quality === 'masterwork' ? 'ui.item.quality.masterwork' : 'ui.item.quality.flawed', { item: name });
}

export const itemCount = (item: ItemDef, qty: number): string => t('ui.item.entry', { item: itemName(item), qty });

/** From this cap on, armor lets all the Dexterity through. */
const FREE_DEXTERITY = 10;

/** One line on what an item does. */
export function itemFacts(item: ItemDef): string {
  if (item.type === 'material') return t('ui.item.material');
  if (item.cure_chance) return t(item.immunity ? 'ui.item.immunity' : item.cure_chance < 1 ? 'ui.item.cure_maybe' : 'ui.item.cure', { percent: item.cure_chance * 100 });
  if (item.heal_dice) {
    const facts = t('ui.item.heals', { dice: item.heal_dice });
    return item.heal_multiplier ? t('ui.item.healing_change', { facts, percent: signedMod(Math.round((item.heal_multiplier - 1) * 100)) }) : facts;
  }
  if (item.throw) return t('ui.item.throw', { dice: item.throw.dice, type: t(`damage.${item.throw.damage_type}`) });
  if (item.buff) {
    const { ac, to_hit: hit, turns } = item.buff;
    return t('ui.item.buff', { facts: [...(ac ? [t('ui.item.ac_bonus', { bonus: signedMod(ac) })] : []), ...(hit ? [t('ui.item.to_hit', { bonus: signedMod(hit) })] : [])].join(', '), turns });
  }
  if (item.damage_dice && item.spell_bonus !== undefined) {
    const facts = t('ui.item.focus', { dice: item.damage_dice, bonus: signedMod(item.spell_bonus) });
    return item.ac_bonus ? `${facts}, ${t('ui.item.ac_bonus', { bonus: signedMod(item.ac_bonus) })}` : facts;
  }
  const extras = item.damage_dice ? [] : ([['ac_bonus', 'ui.item.ac_bonus'], ['spell_bonus', 'ui.item.spell_bonus'], ['bonus', 'ui.item.attack_bonus'], ['flee_bonus', 'ui.item.flee']] as const)
    .flatMap(([field, key]) => (item[field] === undefined ? [] : [t(key, { bonus: signedMod(item[field]) })]));
  if (extras.length) return extras.join(', ');
  if (item.damage_dice) {
    const facts = t('ui.item.damage', { dice: item.damage_dice, ability: t(`stat.${item.ability ?? 'str'}`) });
    return item.bonus ? t('ui.item.bonus', { facts, bonus: signedMod(item.bonus) }) : facts;
  }
  if (item.armor && item.armor.dex_cap >= FREE_DEXTERITY) return t('ui.item.armor_light', { ac: item.armor.base });
  if (item.armor) return item.armor.dex_cap ? t('ui.item.armor_dex', { ac: item.armor.base, cap: item.armor.dex_cap }) : t('ui.item.armor', { ac: item.armor.base });
  return t('ui.item.slots', { slots: item.slots ?? 0 });
}

/** Who can wear or wield an item, or null for things that are not worn. */
export function itemUsers(ctx: GameContext, item: ItemDef): string | null {
  if (!item.slot) return null;
  const heroes = Object.values(ctx.data.classes).filter((c) => c.role_key);
  const users = heroes.filter((c) => !item.classes || item.classes.includes(c.id));
  return users.length === heroes.length ? t('ui.item.users_all') : t('ui.item.users', { classes: users.map((c) => t(c.name_key)).join(', ') });
}

/** Item picture, tagged with a gold star when it is a masterwork. */
export function itemIcon(ctx: GameContext, item: ItemDef): HTMLElement {
  return h('span', 'item-icon', {}, h('img', 'icon', { src: ctx.assets.images[item.sprite!], alt: '' }), ...(item.quality === 'masterwork' ? [img('star', 'star')] : []));
}
