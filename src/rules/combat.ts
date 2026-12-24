import type { AbilityDef, AbilityScores, ClassDef, EncounterCondition, ItemDef, MonsterDef } from './data';
import { abilityModifier, parseDice, rollDice, rollDie, type DiceSpec, type Rng, type Roll } from './dice';

export type Side = 'player' | 'enemy';
export type Phase = 'INIT' | 'PLAYER_TURN' | 'RESOLVE_ACTION' | 'PET_TURN' | 'ENEMY_TURN' | 'CHECK_OUTCOME' | 'END';
export type Outcome = 'victory' | 'defeat' | 'fled';
export type PlayerAction = { type: 'attack' } | { type: 'ability'; ability: AbilityDef; damageType?: string } | { type: 'item'; item: ItemDef } | { type: 'flee' };

export interface Attack { nameKey: string; toHit: number; dice: string; bonus: number; damageType: string }

export interface Fighter {
  nameKey: string;
  /** Creature type, such as beast or undead. */
  type: string;
  hp: number;
  maxHp: number;
  ac: number;
  dexMod: number;
  /** Added to every d20 roll. */
  d20Modifier: number;
  attacks: Attack[];
  weaknesses: string[];
  resistances: string[];
}

export type CombatEvent =
  | { type: 'initiative'; player: number; enemy: number; first: Side }
  | { type: 'ability'; nameKey: string }
  | { type: 'armor'; ac: number }
  | { type: 'attack'; side: Side; nameKey: string; damageType: string; spell: boolean; d20: number; bonus: number; total: number; ac: number; result: 'critical' | 'fumble' | 'hit' | 'miss' }
  | { type: 'damage'; target: Side; damageType: string; roll: Roll; extra?: Roll; multiplier: number; amount: number; hp: number }
  | { type: 'item'; nameKey: string }
  | { type: 'heal'; target: Side; roll: Roll; amount: number; hp: number }
  | { type: 'flee'; d20: number; bonus: number; total: number; dc: number; success: boolean }
  | { type: 'outcome'; outcome: Outcome };

export const WEAKNESS_MULTIPLIER = 1.5;
export const RESISTANCE_MULTIPLIER = 0.5;
const DOUBLE_DAMAGE = 2;
const UNARMORED_AC = 10;
const FLEE_BASE_DC = 10;

/** What the player's class brings to a fight. */
export interface Kit { level: number; stats: AbilityScores; proficiency: number; abilities: AbilityDef[] }

/** One choice of the ability menu. An ability with several damage types gives one choice each. */
export interface AbilityOption { ability: AbilityDef; damageType?: string; ready: boolean; usesLeft: number | null }

export function classKit(cls: ClassDef, level: number): Kit {
  return { level, stats: cls.stats, proficiency: cls.proficiency, abilities: cls.abilities.filter((a) => a.level <= level && a.effect) };
}

export function armorClass(cls: ClassDef, gear: ItemDef[]): number {
  const dex = abilityModifier(cls.stats.dex);
  const armor = gear.find((i) => i.armor)?.armor;
  return armor ? armor.base + Math.min(dex, armor.dex_cap) : cls.base_ac + dex;
}

export function playerFighter(cls: ClassDef, gear: ItemDef[], hp: number): Fighter {
  const weapon = gear.find((i) => i.slot === 'weapon');
  if (!weapon) throw new Error(`${cls.id} has no weapon`);
  const mod = abilityModifier(cls.stats[weapon.ability ?? 'str']);
  return {
    nameKey: cls.name_key, type: 'humanoid', hp, maxHp: classMaxHp(cls), ac: armorClass(cls, gear), dexMod: abilityModifier(cls.stats.dex), d20Modifier: 0,
    attacks: [{ nameKey: weapon.name_key, toHit: mod + cls.proficiency, dice: weapon.damage_dice!, bonus: mod, damageType: weapon.damage_type! }],
    weaknesses: [], resistances: [],
  };
}

/** First hit die at its maximum plus the Constitution modifier. */
export function classMaxHp(cls: ClassDef): number {
  return cls.hit_die + abilityModifier(cls.stats.con);
}

export function monsterFighter(m: MonsterDef, condition: EncounterCondition): Fighter {
  const maxHp = m.stats.hp;
  return {
    nameKey: m.name_key, type: m.type, hp: Math.max(1, Math.floor(maxHp * condition.hp_factor)), maxHp, ac: m.stats.ac + condition.ac_modifier, dexMod: abilityModifier(m.stats.dex), d20Modifier: -2 * condition.exhaustion,
    attacks: m.attacks.map((a) => ({ nameKey: a.name_key, toHit: a.to_hit_bonus, dice: a.damage_dice, bonus: a.damage_bonus, damageType: a.type })),
    weaknesses: m.weaknesses, resistances: m.resistances,
  };
}

/**
 * Turn-based fight as a state machine. It knows nothing about the screen: every call
 * returns the events that happened, and the scene plays them back.
 */
export class Combat {
  phase: Phase = 'INIT';
  outcome: Outcome | null = null;
  readonly player: Fighter;
  readonly enemy: Fighter;
  private rng: Rng;
  private kit: Kit | null;
  private turn = 1;
  private used = new Map<string, number>();
  /** First player turn when an option can be used again. */
  private readyAt = new Map<string, number>();

  constructor(player: Fighter, enemy: Fighter, rng: Rng, kit: Kit | null = null) {
    this.kit = kit;
    this.player = player;
    this.enemy = enemy;
    this.rng = rng;
  }

  /** Rolls initiative. If the enemy wins, its first turn is included. */
  start(): CombatEvent[] {
    if (this.phase !== 'INIT') throw new Error('Combat already started');
    const player = this.d20() + this.player.dexMod + this.player.d20Modifier;
    const enemy = this.d20() + this.enemy.dexMod + this.enemy.d20Modifier;
    const first: Side = player >= enemy ? 'player' : 'enemy';
    const events: CombatEvent[] = [{ type: 'initiative', player, enemy, first }];
    if (first === 'enemy') this.enemyTurn(events);
    else this.phase = 'PLAYER_TURN';
    return events;
  }

  /** Everything the ability menu can offer this turn. */
  options(): AbilityOption[] {
    return (this.kit?.abilities ?? []).flatMap((ability) => {
      const types = ability.effect?.kind === 'spell_attack' && ability.effect.damage_types.length > 1 ? ability.effect.damage_types : [undefined];
      const usesLeft = ability.uses === undefined ? null : ability.uses - (this.used.get(ability.id) ?? 0);
      return types.map((damageType) => ({ ability, damageType, usesLeft, ready: usesLeft !== 0 && this.turn >= (this.readyAt.get(optionKey(ability, damageType)) ?? 0) }));
    });
  }

  act(action: PlayerAction): CombatEvent[] {
    if (this.phase !== 'PLAYER_TURN') throw new Error(`No player action in ${this.phase}`);
    this.phase = 'RESOLVE_ACTION';
    const events: CombatEvent[] = [];
    if (action.type === 'ability') {
      this.useAbility(action.ability, action.damageType, events);
      if (action.ability.bonus_action) {
        this.phase = 'PLAYER_TURN';
        return events;
      }
    } else if (action.type === 'attack') this.attack('player', events);
    else if (action.type === 'item') this.useItem(action.item, events);
    else if (this.flee(events)) return this.end('fled', events);
    if (this.checkOutcome(events)) return events;
    // Pets join in a later milestone; the phase keeps their place in the turn order.
    this.phase = 'PET_TURN';
    this.enemyTurn(events);
    return events;
  }

  private enemyTurn(events: CombatEvent[]): void {
    this.phase = 'ENEMY_TURN';
    this.attack('enemy', events);
    if (this.checkOutcome(events)) return;
    this.turn++;
    this.phase = 'PLAYER_TURN';
  }

  private useAbility(ability: AbilityDef, damageType: string | undefined, events: CombatEvent[]): void {
    const option = this.options().find((o) => o.ability.id === ability.id && o.damageType === damageType);
    if (!option?.ready || !this.kit) {
      this.phase = 'PLAYER_TURN';
      throw new Error(`${ability.id} is not ready`);
    }
    this.used.set(ability.id, (this.used.get(ability.id) ?? 0) + 1);
    if (ability.cooldown) this.readyAt.set(optionKey(ability, damageType), this.turn + ability.cooldown + 1);
    const { stats, level, proficiency } = this.kit;
    const effect = ability.effect!;
    if (effect.kind === 'weapon_attack') {
      const weapon = this.player.attacks[0];
      this.strike('player', { ...weapon, nameKey: ability.name_key, toHit: weapon.toHit + effect.to_hit }, events, { extraDice: effect.extra_dice });
    } else if (effect.kind === 'spell_attack') {
      const mod = abilityModifier(stats[effect.ability]);
      const attack = { nameKey: ability.name_key, toHit: mod + proficiency, dice: effect.dice, bonus: mod, damageType: damageType ?? effect.damage_types[0] };
      this.strike('player', attack, events, { spell: true, ignoresArmor: effect.ignores_armor, doubleVs: effect.double_vs });
    } else {
      events.push({ type: 'ability', nameKey: ability.name_key });
      if (effect.kind === 'heal') this.heal({ ...parseDice(effect.dice), bonus: effect.add === 'level' ? level : abilityModifier(stats[effect.add]) }, events);
      else {
        this.player.ac = Math.max(this.player.ac, effect.base + this.player.dexMod);
        events.push({ type: 'armor', ac: this.player.ac });
      }
    }
  }

  private attack(side: Side, events: CombatEvent[]): void {
    const { attacks } = this[side];
    this.strike(side, attacks[Math.floor(this.rng() * attacks.length)], events);
  }

  private strike(side: Side, attack: Attack, events: CombatEvent[], extra: { extraDice?: string; spell?: boolean; ignoresArmor?: boolean; doubleVs?: string[] } = {}): void {
    const target: Side = side === 'player' ? 'enemy' : 'player';
    const defender = this[target];
    const { damageType } = attack;
    const ac = extra.ignoresArmor ? Math.min(defender.ac, UNARMORED_AC + defender.dexMod) : defender.ac;
    const d20 = this.d20();
    const bonus = attack.toHit + this[side].d20Modifier;
    const total = d20 + bonus;
    const result = d20 === 20 ? 'critical' : d20 === 1 ? 'fumble' : total >= ac ? 'hit' : 'miss';
    events.push({ type: 'attack', side, nameKey: attack.nameKey, damageType, spell: extra.spell ?? false, d20, bonus, total, ac, result });
    if (result === 'fumble' || result === 'miss') return;

    const times = result === 'critical' ? 2 : 1;
    const spec = parseDice(attack.dice);
    const roll = rollDice({ ...spec, bonus: spec.bonus + attack.bonus }, this.rng, times);
    const extraRoll = extra.extraDice ? rollDice(parseDice(extra.extraDice), this.rng, times) : undefined;
    const boost = Math.max(defender.weaknesses.includes(damageType) ? WEAKNESS_MULTIPLIER : 1, extra.doubleVs?.includes(defender.type) ? DOUBLE_DAMAGE : 1);
    const multiplier = boost * (defender.resistances.includes(damageType) ? RESISTANCE_MULTIPLIER : 1);
    const amount = Math.max(1, Math.floor((roll.total + (extraRoll?.total ?? 0)) * multiplier));
    defender.hp = Math.max(0, defender.hp - amount);
    events.push({ type: 'damage', target, damageType, roll, extra: extraRoll, multiplier, amount, hp: defender.hp });
  }

  private useItem(item: ItemDef, events: CombatEvent[]): void {
    if (!item.heal_dice) throw new Error(`${item.id} cannot be used in combat`);
    events.push({ type: 'item', nameKey: item.name_key });
    this.heal(parseDice(item.heal_dice), events);
  }

  private heal(spec: DiceSpec, events: CombatEvent[]): void {
    const roll = rollDice(spec, this.rng);
    const before = this.player.hp;
    this.player.hp = Math.min(this.player.maxHp, before + roll.total);
    events.push({ type: 'heal', target: 'player', roll, amount: this.player.hp - before, hp: this.player.hp });
  }

  private flee(events: CombatEvent[]): boolean {
    const d20 = this.d20();
    const bonus = this.player.dexMod + this.player.d20Modifier;
    const dc = FLEE_BASE_DC + this.enemy.dexMod;
    const success = d20 + bonus >= dc;
    events.push({ type: 'flee', d20, bonus, total: d20 + bonus, dc, success });
    return success;
  }

  private checkOutcome(events: CombatEvent[]): boolean {
    this.phase = 'CHECK_OUTCOME';
    if (this.enemy.hp <= 0) this.end('victory', events);
    else if (this.player.hp <= 0) this.end('defeat', events);
    return this.outcome !== null;
  }

  private end(outcome: Outcome, events: CombatEvent[]): CombatEvent[] {
    this.phase = 'END';
    this.outcome = outcome;
    events.push({ type: 'outcome', outcome });
    return events;
  }

  private d20(): number {
    return rollDie(20, this.rng);
  }
}

const optionKey = (ability: AbilityDef, damageType?: string): string => `${ability.id}:${damageType ?? ''}`;
