import type { ItemDef, MonsterDef, Slot } from '../rules/data';
import { abilityModifier, parseDice, rollDice, type Rng } from '../rules/dice';
import { maxHp, type GameData, type Session } from './session';

/** Slots every hero has without a backpack. */
export const BASE_SLOTS = 12;
/** The merchant pays this share of the price. */
const RESALE = 0.5;
/** Discount, and extra pay on a sale, for each point of Charisma modifier. */
const CHARISMA_STEP = 0.05;
export const COIN = 'gold_coin';

export function capacity(s: Session, data: GameData): number {
  const { backpack } = s.equipment;
  return BASE_SLOTS + (backpack ? (data.items[backpack].slots ?? 0) : 0);
}

/** Worn gear and key items take no slot. */
export function slotsUsed(s: Session, data: GameData): number {
  return Object.entries(s.inventory).reduce((sum, [id, qty]) => sum + Math.ceil(qty / (data.items[id].stack ?? 1)), 0);
}

export const suits = (s: Session, item: ItemDef): boolean => !item.classes || item.classes.includes(s.classId);

const change = (s: Session, id: string, by: number): void => {
  const qty = (s.inventory[id] ?? 0) + by;
  if (qty > 0) s.inventory[id] = qty;
  else delete s.inventory[id];
};

/** Applies a change to the bag and gear, and takes it back if the bag overflows. */
function fits(s: Session, data: GameData, apply: () => void): boolean {
  const before = { inventory: { ...s.inventory }, equipment: { ...s.equipment } };
  apply();
  if (slotsUsed(s, data) <= capacity(s, data)) return true;
  // The bag object is shared with open screens, so it is restored in place.
  for (const id of Object.keys(s.inventory)) delete s.inventory[id];
  Object.assign(s.inventory, before.inventory);
  s.equipment = before.equipment;
  return false;
}

const charisma = (s: Session, data: GameData): number => abilityModifier(data.classes[s.classId].stats.cha) * CHARISMA_STEP;

export const buyPrice = (s: Session, data: GameData, item: ItemDef): number => Math.ceil(item.price! * (1 - charisma(s, data)));

/** Null for things the merchant does not take. Never above the price to buy it back. */
export function sellPrice(s: Session, data: GameData, item: ItemDef): number | null {
  if (!item.price) return null;
  return Math.max(1, Math.floor(item.price * RESALE * (1 + charisma(s, data))));
}

/** Buys one piece. Returns what prevents it, or null. */
export function buy(s: Session, data: GameData, item: ItemDef): 'poor' | 'full' | null {
  const price = buyPrice(s, data, item);
  if (s.coins < price) return 'poor';
  if (!fits(s, data, () => change(s, item.id, 1))) return 'full';
  s.coins -= price;
  return null;
}

export function sell(s: Session, data: GameData, item: ItemDef): void {
  const price = sellPrice(s, data, item);
  if (price === null || !s.inventory[item.id]) throw new Error(`${item.id} cannot be sold`);
  change(s, item.id, -1);
  s.coins += price;
}

/** Wears an item from the bag. What was worn goes into the bag. */
export function equip(s: Session, data: GameData, item: ItemDef): 'unsuited' | 'full' | null {
  if (!item.slot || !s.inventory[item.id]) throw new Error(`${item.id} cannot be worn`);
  if (!suits(s, item)) return 'unsuited';
  const slot = item.slot;
  return fits(s, data, () => {
    const worn = s.equipment[slot];
    change(s, item.id, -1);
    if (worn) change(s, worn, 1);
    s.equipment[slot] = item.id;
  }) ? null : 'full';
}

/** Puts worn gear into the bag. A hero always keeps a weapon in hand. */
export function unequip(s: Session, data: GameData, slot: Slot): 'weapon' | 'full' | null {
  const worn = s.equipment[slot];
  if (!worn) throw new Error(`Nothing worn in ${slot}`);
  if (slot === 'weapon') return 'weapon';
  return fits(s, data, () => {
    delete s.equipment[slot];
    change(s, worn, 1);
  }) ? null : 'full';
}

/** Drinks a potion outside a fight. Returns the hit points gained, 0 when none were missing. */
export function drink(s: Session, data: GameData, item: ItemDef): number {
  if (!item.heal_dice || !s.inventory[item.id]) throw new Error(`${item.id} cannot be drunk`);
  const missing = maxHp(s, data) - s.hp;
  if (missing <= 0) return 0;
  const gained = Math.min(missing, rollDice(parseDice(item.heal_dice), s.rng).total);
  s.hp += gained;
  change(s, item.id, -1);
  return gained;
}

/** Coins a beaten monster leaves. */
export function rollCoins(monster: MonsterDef, rng: Rng): number {
  return monster.loot_table.filter((l) => l.item_id === COIN).reduce((sum, l) => sum + (rng() < l.chance ? l.min + Math.floor(rng() * (l.max - l.min + 1)) : 0), 0);
}
