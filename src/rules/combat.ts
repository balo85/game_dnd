import type { AbilityDef, AbilityScores, ClassDef, EncounterCondition, ItemDef, MonsterDef } from './data';
import { abilityModifier, parseDice, rollDice, rollDie, type DiceSpec, type Rng, type Roll } from './dice';

export type Side = 'player' | 'enemy';
export type Phase = 'INIT' | 'PLAYER_TURN' | 'RESOLVE_ACTION' | 'PET_TURN' | 'ENEMY_TURN' | 'CHECK_OUTCOME' | 'END';
export type Outcome = 'victory' | 'defeat' | 'fled';
export type PlayerAction = { type: 'attack' } | { type: 'ability'; ability: AbilityDef; damageType?: string } | { type: 'item'; item: ItemDef } | { type: 'flee' };

export interface Attack { nameKey: string; toHit: number; dice: string; bonus: number; damageType: string; extraDice?: string }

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
  /** Lowest d20 that is a critical hit with a weapon. */
  critFrom: number;
  /** Strikes of a basic attack. */
  strikes: number;
  weaknessMultiplier: number;
  /** Armor class from caps and rings, which also counts on top of magical armor. */
  acBonus: number;
  fleeBonus: number;
  /** Added to attack and damage rolls of spells. */
  spellBonus: number;
}

const PLAIN = { critFrom: 20, strikes: 1, weaknessMultiplier: 1.5, acBonus: 0, fleeBonus: 0, spellBonus: 0 };
/** A monster in good shape. */
export const HEALTHY: EncounterCondition = { hp_factor: 1, exhaustion: 0, ac_modifier: 0 };

export type CombatEvent =
  | { type: 'initiative'; player: number; enemy: number; first: Side }
  | { type: 'ability'; nameKey: string }
  | { type: 'armor'; ac: number }
  /** Something to tell that has no numbers of its own. */
  | { type: 'notice'; textKey: string }
  | { type: 'attack'; side: Side; nameKey: string; damageType: string; spell: boolean; d20: number; bonus: number; total: number; ac: number; result: 'critical' | 'fumble' | 'hit' | 'miss' }
  | { type: 'damage'; target: Side; damageType: string; roll: Roll; extra?: Roll; multiplier: number; amount: number; hp: number }
  | { type: 'item'; nameKey: string }
  | { type: 'heal'; target: Side; /** Null when the healing is complete. */ roll: Roll | null; multiplier: number; amount: number; hp: number }
  | { type: 'flee'; d20: number; bonus: number; total: number; dc: number; success: boolean }
  | { type: 'outcome'; outcome: Outcome };

export const RESISTANCE_MULTIPLIER = 0.5;
const DOUBLE_DAMAGE = 2;
const UNARMORED_AC = 10;
const FLEE_BASE_DC = 10;

/** What the player's class brings to a fight. */
export interface Kit { level: number; stats: AbilityScores; proficiency: number; abilities: AbilityDef[]; /** Once-per-visit abilities already used. */ spent: string[] }

/** One choice of the ability menu. An ability with several damage types gives one choice each. */
export interface AbilityOption { ability: AbilityDef; damageType?: string; ready: boolean; usesLeft: number | null; /** False when the monster is of a type the ability cannot affect. */ suits: boolean }

/** SRD: the bonus grows by 1 every four levels. */
export const proficiencyBonus = (cls: ClassDef, level: number): number => cls.proficiency + Math.floor((Math.max(1, level) - 1) / 4);

export function classKit(cls: ClassDef, level: number, spent: string[] = []): Kit {
  return { level, stats: cls.stats, proficiency: proficiencyBonus(cls, level), abilities: cls.abilities.filter((a) => a.level <= level && a.effect.kind !== 'passive'), spent };
}

/** Hit points from a healing roll. */
export const healed = (total: number, multiplier = 1): number => Math.max(1, Math.round(total * multiplier));

export function armorClass(cls: ClassDef, gear: ItemDef[]): number {
  const dex = abilityModifier(cls.stats.dex);
  const armor = gear.find((i) => i.armor)?.armor;
  return (armor ? armor.base + Math.min(dex, armor.dex_cap) : cls.base_ac + dex) + total(gear, 'ac_bonus');
}

const total = (gear: ItemDef[], key: 'ac_bonus' | 'flee_bonus' | 'spell_bonus'): number => gear.reduce((sum, i) => sum + (i[key] ?? 0), 0);

export function playerFighter(cls: ClassDef, gear: ItemDef[], hp: number, level = 1): Fighter {
  const weapon = gear.find((i) => i.slot === 'weapon');
  if (!weapon) throw new Error(`${cls.id} has no weapon`);
  const mod = abilityModifier(cls.stats[weapon.ability ?? 'str']);
  const bonus = weapon.bonus ?? 0;
  const talents = { ...PLAIN, acBonus: total(gear, 'ac_bonus'), fleeBonus: total(gear, 'flee_bonus'), spellBonus: total(gear, 'spell_bonus') };
  for (const { level: from, effect } of cls.abilities) if (from <= level && effect.kind === 'passive') {
    talents.critFrom = effect.crit_from ?? talents.critFrom;
    talents.strikes = effect.strikes ?? talents.strikes;
    talents.weaknessMultiplier = effect.weakness_multiplier ?? talents.weaknessMultiplier;
  }
  return {
    ...talents, nameKey: cls.name_key, type: 'humanoid', hp, maxHp: classMaxHp(cls, level), ac: armorClass(cls, gear), dexMod: abilityModifier(cls.stats.dex), d20Modifier: 0,
    attacks: [{ nameKey: weapon.name_key, toHit: mod + proficiencyBonus(cls, level) + bonus, dice: weapon.damage_dice!, bonus: mod + bonus, damageType: weapon.damage_type! }],
    weaknesses: [], resistances: [],
  };
}

/** SRD hit points: the whole hit die at level 1, its fixed average at every later level, plus Constitution each time. */
export function classMaxHp(cls: ClassDef, level = 1): number {
  const con = abilityModifier(cls.stats.con);
  return cls.hit_die + con + (Math.max(1, level) - 1) * (cls.hit_die / 2 + 1 + con);
}

export function monsterFighter(m: MonsterDef, condition: EncounterCondition): Fighter {
  const maxHp = m.stats.hp;
  return {
    ...PLAIN, nameKey: m.name_key, type: m.type, hp: Math.max(1, Math.floor(maxHp * condition.hp_factor)), maxHp, ac: m.stats.ac + condition.ac_modifier, dexMod: abilityModifier(m.stats.dex), d20Modifier: -2 * condition.exhaustion,
    attacks: m.attacks.map((a) => ({ nameKey: a.name_key, toHit: a.to_hit_bonus, dice: a.damage_dice, bonus: a.damage_bonus, damageType: a.type, extraDice: a.extra_dice })),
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
  /** Timed bonuses, each with the first turn it no longer covers. */
  private buffs: { ac: number; toHit: number; until: number }[] = [];
  private aura: { dice: string; damageType: string; turns: number } | null = null;
  private stunned = 0;
  private warded = false;

  constructor(player: Fighter, enemy: Fighter, rng: Rng, kit: Kit | null = null) {
    this.kit = kit;
    for (const id of kit?.spent ?? []) this.used.set(id, 1);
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

  /** Once-per-visit abilities used so far. */
  get spent(): string[] {
    return (this.kit?.abilities ?? []).filter((a) => a.per_visit && this.used.has(a.id)).map((a) => a.id);
  }

  /** Everything the ability menu can offer this turn. */
  options(): AbilityOption[] {
    return (this.kit?.abilities ?? []).flatMap((ability) => {
      const types = ability.effect.kind === 'spell_attack' && ability.effect.damage_types.length > 1 ? ability.effect.damage_types : [undefined];
      const usesLeft = ability.uses === undefined ? null : ability.uses - (this.used.get(ability.id) ?? 0);
      const suits = ability.effect.kind !== 'stun' || ability.effect.types.includes(this.enemy.type);
      return types.map((damageType) => ({ ability, damageType, usesLeft, suits, ready: suits && usesLeft !== 0 && this.turn >= (this.readyAt.get(optionKey(ability, damageType)) ?? 0) }));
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
    } else if (action.type === 'attack') this.repeat(this.player.strikes, () => this.attack('player', events));
    else if (action.type === 'item') this.useItem(action.item, events);
    else if (this.flee(events)) return this.end('fled', events);
    if (this.checkOutcome(events)) return events;
    if (this.auraTick(events) && this.checkOutcome(events)) return events;
    // Pets join in a later milestone; the phase keeps their place in the turn order.
    this.phase = 'PET_TURN';
    this.enemyTurn(events);
    return events;
  }

  private enemyTurn(events: CombatEvent[]): void {
    this.phase = 'ENEMY_TURN';
    if (this.stunned > 0) {
      this.stunned--;
      events.push({ type: 'notice', textKey: 'combat.effect.stunned' });
    } else if (this.warded) {
      this.warded = false;
      events.push({ type: 'notice', textKey: 'combat.effect.blocked' });
    } else this.attack('enemy', events);
    if (this.checkOutcome(events)) return;
    this.turn++;
    this.expireBuffs(events);
    this.phase = 'PLAYER_TURN';
  }

  /** Repeats a blow while the enemy still stands. */
  private repeat(times: number, blow: () => void): void {
    for (let i = 0; i < times && this.enemy.hp > 0; i++) blow();
  }

  private auraTick(events: CombatEvent[]): boolean {
    if (!this.aura) return false;
    const { dice, damageType } = this.aura;
    events.push({ type: 'notice', textKey: 'combat.effect.guardians' });
    this.damage('enemy', damageType, rollDice(parseDice(dice), this.rng), events);
    if (--this.aura.turns === 0) this.aura = null;
    return true;
  }

  private expireBuffs(events: CombatEvent[]): void {
    const over = this.buffs.filter((b) => b.until <= this.turn);
    this.buffs = this.buffs.filter((b) => b.until > this.turn);
    for (const b of over) {
      this.player.ac -= b.ac;
      events.push(b.ac ? { type: 'armor', ac: this.player.ac } : { type: 'notice', textKey: 'combat.effect.blessing_over' });
    }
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
    const { effect } = ability;
    if (effect.kind === 'weapon_attack') {
      const weapon = this.player.attacks[0];
      this.repeat(effect.strikes ?? 1, () => this.strike('player', { ...weapon, nameKey: ability.name_key, toHit: weapon.toHit + effect.to_hit }, events, { extraDice: effect.extra_dice }));
    } else if (effect.kind === 'spell_attack') {
      const mod = abilityModifier(stats[effect.ability]);
      const { spellBonus } = this.player;
      const attack = { nameKey: ability.name_key, toHit: mod + proficiency + spellBonus, dice: effect.dice, bonus: (effect.flat ? 0 : mod) + spellBonus, damageType: damageType ?? effect.damage_types[0] };
      this.strike('player', attack, events, { spell: true, ignoresArmor: effect.ignores_armor, doubleVs: effect.double_vs });
    } else {
      events.push({ type: 'ability', nameKey: ability.name_key });
      if (effect.kind === 'heal') this.heal({ ...parseDice(effect.dice), bonus: effect.add === 'level' ? level : abilityModifier(stats[effect.add]) }, events);
      else if (effect.kind === 'armor') {
        this.player.ac = Math.max(this.player.ac, effect.base + this.player.dexMod + this.player.acBonus);
        events.push({ type: 'armor', ac: this.player.ac });
      } else if (effect.kind === 'buff') {
        const { ac = 0, to_hit: toHit = 0, turns } = effect;
        this.buffs.push({ ac, toHit, until: this.turn + turns });
        this.player.ac += ac;
        events.push(ac ? { type: 'armor', ac: this.player.ac } : { type: 'notice', textKey: 'combat.effect.blessed' });
      } else if (effect.kind === 'recover') {
        for (const a of this.kit.abilities) if (a.id !== ability.id && !a.per_visit) this.used.delete(a.id);
        this.readyAt.clear();
        events.push({ type: 'notice', textKey: 'combat.effect.recovered' });
      } else if (effect.kind === 'ward') {
        this.warded = true;
        events.push({ type: 'notice', textKey: 'combat.effect.warded' });
      } else if (effect.kind === 'stun') this.stunned = effect.turns;
      else if (effect.kind === 'aura') this.aura = { dice: effect.dice, damageType: effect.damage_type, turns: effect.turns };
      else if (effect.kind === 'intervention') {
        const amount = this.player.maxHp - this.player.hp;
        this.player.hp = this.player.maxHp;
        if (amount) events.push({ type: 'heal', target: 'player', roll: null, multiplier: 1, amount, hp: this.player.hp });
        this.damage('enemy', effect.damage_type, rollDice(parseDice(effect.dice), this.rng), events);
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
    const blessing = side === 'player' ? this.buffs.reduce((sum, b) => sum + b.toHit, 0) : 0;
    const bonus = attack.toHit + this[side].d20Modifier + blessing;
    const total = d20 + bonus;
    const result = d20 >= (extra.spell ? PLAIN.critFrom : this[side].critFrom) ? 'critical' : d20 === 1 ? 'fumble' : total >= ac ? 'hit' : 'miss';
    events.push({ type: 'attack', side, nameKey: attack.nameKey, damageType, spell: extra.spell ?? false, d20, bonus, total, ac, result });
    if (result === 'fumble' || result === 'miss') return;

    const times = result === 'critical' ? 2 : 1;
    const spec = parseDice(attack.dice);
    const roll = rollDice({ ...spec, bonus: spec.bonus + attack.bonus }, this.rng, times);
    const extraDice = extra.extraDice ?? attack.extraDice;
    const extraRoll = extraDice ? rollDice(parseDice(extraDice), this.rng, times) : undefined;
    this.damage(target, damageType, roll, events, extraRoll, extra.doubleVs);
  }

  private damage(target: Side, damageType: string, roll: Roll, events: CombatEvent[], extraRoll?: Roll, doubleVs?: string[]): void {
    const defender = this[target];
    const { weaknessMultiplier } = this[target === 'enemy' ? 'player' : 'enemy'];
    const boost = Math.max(defender.weaknesses.includes(damageType) ? weaknessMultiplier : 1, doubleVs?.includes(defender.type) ? DOUBLE_DAMAGE : 1);
    const multiplier = boost * (defender.resistances.includes(damageType) ? RESISTANCE_MULTIPLIER : 1);
    const amount = Math.max(1, Math.floor((roll.total + (extraRoll?.total ?? 0)) * multiplier));
    defender.hp = Math.max(0, defender.hp - amount);
    events.push({ type: 'damage', target, damageType, roll, extra: extraRoll, multiplier, amount, hp: defender.hp });
  }

  private useItem(item: ItemDef, events: CombatEvent[]): void {
    if (!item.heal_dice) throw new Error(`${item.id} cannot be used in combat`);
    events.push({ type: 'item', nameKey: item.name_key });
    this.heal(parseDice(item.heal_dice), events, item.heal_multiplier);
  }

  private heal(spec: DiceSpec, events: CombatEvent[], multiplier = 1): void {
    const roll = rollDice(spec, this.rng);
    const before = this.player.hp;
    this.player.hp = Math.min(this.player.maxHp, before + healed(roll.total, multiplier));
    events.push({ type: 'heal', target: 'player', roll, multiplier, amount: this.player.hp - before, hp: this.player.hp });
  }

  private flee(events: CombatEvent[]): boolean {
    const d20 = this.d20();
    const bonus = this.player.dexMod + this.player.d20Modifier + this.player.fleeBonus;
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
