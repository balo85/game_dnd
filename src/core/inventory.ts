import { healed, type Ally } from '../rules/combat';
import { qualityOf, variantId, type Drop } from '../rules/crafting';
import type { BiomeDef, ItemDef, RecipeDef, Slot } from '../rules/data';
import { abilityModifier, parseDice, rollDice, sample } from '../rules/dice';
import { maxHp, petFighter, type GameData, type Session } from './session';

/** Slots every hero has without a backpack. */
export const BASE_SLOTS = 16;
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

/** Whether the hero has the only piece of a unique item. Sold, thrown away or taken by Death, it goes back to the merchant. */
export const ownsUnique = (s: Session, item: ItemDef): boolean => item.rarity === 'unique' && (s.inventory[item.id] > 0 || Object.values(s.equipment).includes(item.id));

/** Buys one piece. Returns what prevents it, or null. */
export function buy(s: Session, data: GameData, item: ItemDef): 'owned' | 'poor' | 'full' | null {
  if (ownsUnique(s, item)) return 'owned';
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

/** Allies with missing hit points outside a fight. */
export function woundedAllies(s: Session, data: GameData): Ally[] {
  const pet = petFighter(s, data);
  return [...(s.hp < maxHp(s, data) ? ['player' as const] : []), ...(pet && pet.hp < pet.maxHp ? ['pet' as const] : [])];
}

/** Drinks a potion outside a fight, or gives it to the pet. Returns the hit points gained, 0 when none were missing. */
export function drink(s: Session, data: GameData, item: ItemDef, target: Ally = 'player'): number {
  if (!item.heal_dice || !s.inventory[item.id]) throw new Error(`${item.id} cannot be drunk`);
  const drinker = target === 'pet' ? s.pet! : s;
  const missing = (target === 'pet' ? petFighter(s, data)!.maxHp : maxHp(s, data)) - drinker.hp;
  if (missing <= 0) return 0;
  const gained = Math.min(missing, healed(rollDice(parseDice(item.heal_dice), s.rng).total, item.heal_multiplier));
  drinker.hp += gained;
  change(s, item.id, -1);
  return gained;
}

/** Throws away every piece of an item. */
export const discard = (s: Session, item: ItemDef): void => change(s, item.id, -(s.inventory[item.id] ?? 0));

/** Takes what fits, one kind at a time. Coins never need room. */
export function collect(s: Session, data: GameData, drops: Drop[]): { taken: Drop[]; left: Drop[] } {
  const taken: Drop[] = [];
  const left: Drop[] = [];
  for (const d of drops) {
    if (d.item === COIN) s.coins += d.qty;
    const got = d.item === COIN || fits(s, data, () => change(s, d.item, d.qty));
    (got ? taken : left).push(d);
  }
  return { taken, left };
}

/** Share of the bag that Death takes for the way back. */
const DEATH_TOLL = 0.6;

/** Pays Death with random pieces from the bag. Worn gear, coins and key items stay. Returns what was taken. */
export function payDeath(s: Session): Drop[] {
  const pieces = Object.entries(s.inventory).flatMap(([id, qty]) => Array<string>(qty).fill(id));
  const taken: Record<string, number> = {};
  for (const id of sample(pieces, Math.floor(pieces.length * DEATH_TOLL), s.rng)) taken[id] = (taken[id] ?? 0) + 1;
  for (const [id, qty] of Object.entries(taken)) change(s, id, -qty);
  return Object.entries(taken).map(([item, qty]) => ({ item, qty }));
}

/** The place to complete before a recipe is available, or null when it already is. */
export function lockedBy(s: Session, data: GameData, recipe: RecipeDef): BiomeDef | null {
  const gate = Object.values(data.biomes).find((b) => b.unlocks_tier === recipe.tier);
  return gate && !s.completedBiomes.includes(gate.id) ? gate : null;
}

/** Why a recipe cannot start, or null. */
export function craftBlock(s: Session, data: GameData, recipe: RecipeDef): 'locked' | 'missing' | 'full' | null {
  if (lockedBy(s, data, recipe)) return 'locked';
  if (recipe.ingredients.some((i) => (s.inventory[i.item_id] ?? 0) < i.qty)) return 'missing';
  const after: Session = { ...s, inventory: { ...s.inventory } };
  consume(after, recipe);
  // The result may need a slot of its own, since each quality is a separate stack.
  return slotsUsed(after, data) < capacity(s, data) ? null : 'full';
}

export function consume(s: Session, recipe: RecipeDef): void {
  for (const i of recipe.ingredients) change(s, i.item_id, -i.qty);
}

/** Turns the ingredients into an item whose quality follows the minigame score. */
export function craft(s: Session, data: GameData, recipe: RecipeDef, score: number): ItemDef {
  if (craftBlock(s, data, recipe)) throw new Error(`${recipe.id} cannot be made now`);
  consume(s, recipe);
  const item = data.items[variantId(recipe.result_item_id, qualityOf(score))];
  change(s, item.id, 1);
  return item;
}
