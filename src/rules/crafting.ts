import { RUINED_BELOW, type Work } from './minigames';
import type { ItemDef, LootEntry, Quality, RecipeDef } from './data';
import { parseDice, type Rng } from './dice';

export interface Drop { item: string; qty: number }

/** Rolls every entry of a loot table on its own. */
export function rollLoot(table: LootEntry[], rng: Rng): Drop[] {
  return table.flatMap((l) => (rng() < l.chance ? [{ item: l.item_id, qty: l.min + Math.floor(rng() * (l.max - l.min + 1)) }] : []));
}

const STANDARD_FROM = 50;
const MASTERWORK_FROM = 85;

/** Quality earned by a minigame score from 0 to 100. */
export function qualityOf(score: number): Quality {
  if (score >= MASTERWORK_FROM) return 'masterwork';
  return score >= STANDARD_FROM ? 'standard' : 'flawed';
}

export const variantId = (item: string, quality: Quality): string => (quality === 'standard' ? item : `${item}@${quality}`);

/** Chance that a badly made antidote works. */
const FLAWED_CURE = 0.5;
const HEALING = { flawed: 0.75, masterwork: 1.25 };
const PRICE = { flawed: 0.5, masterwork: 1.5 };

/** Bag slots gained or lost by a backpack. */
const SLOTS = 2;

/** Damage of a flask, and turns of a draught. */
const FLASK_DAMAGE = 2;
const BUFF_TURNS = 2;

const shifted = (dice: string, by: number): string => {
  const { count, sides, bonus } = parseDice(dice);
  const total = bonus + by;
  return `${count}d${sides}${total ? (total > 0 ? `+${total}` : total) : ''}`;
};

/** The flawed or masterwork version of an item: 1 point of its bonus, a quarter of the healing, 2 bag slots, 2 damage or 2 turns. */
export function variant(item: ItemDef, quality: 'flawed' | 'masterwork'): ItemDef {
  const step = quality === 'masterwork' ? 1 : -1;
  return {
    ...item, id: variantId(item.id, quality), quality,
    ...(item.price ? { price: Math.max(1, Math.round(item.price * PRICE[quality])) } : {}),
    ...(item.heal_dice ? { heal_multiplier: HEALING[quality] } : {}),
    ...(item.cure_chance ? (quality === 'masterwork' ? { immunity: true } : { cure_chance: FLAWED_CURE }) : {}),
    ...(item.armor ? { armor: { ...item.armor, base: item.armor.base + step } } : {}),
    ...(item.ac_bonus ? { ac_bonus: item.ac_bonus + step } : {}),
    ...(item.flee_bonus ? { flee_bonus: item.flee_bonus + step } : {}),
    ...(item.slots ? { slots: item.slots + step * SLOTS } : {}),
    ...(item.throw ? { throw: { ...item.throw, dice: shifted(item.throw.dice, step * FLASK_DAMAGE) } } : {}),
    ...(item.buff ? { buff: { ...item.buff, turns: item.buff.turns + step * BUFF_TURNS } } : {}),
    // A focus improves the spells, not the blows.
    ...(item.spell_bonus ? { spell_bonus: item.spell_bonus + step } : item.damage_dice || item.bonus ? { bonus: (item.bonus ?? 0) + step } : {}),
  };
}

/** Adds the variants of everything the recipes can make to the item table. */
export function withVariants(items: Record<string, ItemDef>, recipes: RecipeDef[]): Record<string, ItemDef> {
  const all = { ...items };
  for (const { result_item_id: id } of recipes) for (const quality of ['flawed', 'masterwork'] as const) all[variantId(id, quality)] = variant(items[id], quality);
  return all;
}

/** Hits needed to break something with the given toughness: strong arms need fewer. */
export const hitsToBreak = (toughness: number, strengthModifier: number): number => Math.ceil(toughness / (1 + Math.max(0, strengthModifier)));

/** Seconds the brew must spend in the green zone. */
export const HOLD_SECONDS = 5;
/** Temperature gained per turn of the spoon, and share lost per second. A steady turn per second settles at 0.6. */
const HEAT_PER_TURN = 0.45;
const COOLING = 0.75;
/** The green zone has the same width for every potion. It stands still for minor items and slides around its centre for the others, faster for epic ones. */
const ZONE_CENTRE = 0.56;
const ZONE_WIDTH = 0.17;
const ZONE_REACH = { minor: 0, major: 0.14, epic: 0.15 };
const ZONE_PERIOD = { minor: 4.5, major: 4.5, epic: 3.6 };
/** Seconds above the zone, in all, that burn the potion. */
const BURN_SECONDS = 2;
/** Weight of a second out of the zone against one inside it. */
const LOST_WEIGHT = 2.5;

/** Potion brewing: follow the green zone until the potion is ready, time is up or everything burns. */
export class Brew implements Work {
  temperature = 0;
  held = 0;
  timeLeft: number;
  private reach: number;
  private period: number;
  private phase: number;
  private time = 0;
  /** Seconds out of the zone after reaching it for the first time. */
  private lost = 0;
  private hot = 0;

  /** The phase, from 0 to 1, is where the zone starts its slide. */
  constructor(recipe: Pick<RecipeDef, 'tier' | 'time_limit_sec'>, phase = 0) {
    this.reach = ZONE_REACH[recipe.tier];
    this.period = ZONE_PERIOD[recipe.tier];
    this.phase = phase;
    this.timeLeft = recipe.time_limit_sec;
  }

  get zone(): { from: number; to: number } {
    const centre = ZONE_CENTRE + this.reach * Math.sin((this.time / this.period + this.phase) * Math.PI * 2);
    return { from: centre - ZONE_WIDTH / 2, to: centre + ZONE_WIDTH / 2 };
  }

  get state(): 'cold' | 'good' | 'hot' {
    const { from, to } = this.zone;
    if (this.temperature < from) return 'cold';
    return this.temperature > to ? 'hot' : 'good';
  }

  /** From 0 to 1, how close the potion is to burning. */
  get burn(): number {
    return Math.min(1, this.hot / BURN_SECONDS);
  }

  get done(): boolean {
    return this.held >= HOLD_SECONDS || this.timeLeft <= 0 || this.burn >= 1;
  }

  /** Nothing usable is left in the pot. */
  get ruined(): boolean {
    return this.burn >= 1 || this.score < RUINED_BELOW;
  }

  /** From 0 to 100. Time out of the zone and time missing both lower it. */
  get score(): number {
    return Math.round((100 * this.held) / (HOLD_SECONDS + this.lost * LOST_WEIGHT));
  }

  stir(turns: number): void {
    if (!this.done) this.temperature = Math.min(1, this.temperature + turns * HEAT_PER_TURN);
  }

  /** Advances by real seconds. */
  update(dt: number): void {
    if (this.done) return;
    this.time += dt;
    this.temperature *= Math.exp(-COOLING * dt);
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    const { state } = this;
    if (state === 'hot') this.hot += dt;
    if (state === 'good') this.held = Math.min(HOLD_SECONDS, this.held + dt);
    else if (this.held > 0) this.lost += dt;
  }
}
