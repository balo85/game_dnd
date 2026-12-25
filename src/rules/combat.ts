import type { AbilityDef, AbilityScores, BossPhase, ClassDef, EncounterCondition, ItemDef, MonsterDef } from './data';
import { abilityModifier, parseDice, rollDice, rollDie, type DiceSpec, type Rng, type Roll } from './dice';

export type Side = 'player' | 'enemy' | 'pet';
/** Who a cure can reach. */
export type Ally = 'player' | 'pet';
export type Phase = 'INIT' | 'PLAYER_TURN' | 'RESOLVE_ACTION' | 'PET_TURN' | 'ENEMY_TURN' | 'CHECK_OUTCOME' | 'END';
export type Outcome = 'victory' | 'defeat' | 'fled' | 'tamed';
export type PlayerAction = { type: 'attack' } | { type: 'ability'; ability: AbilityDef; damageType?: string; target?: Ally } | { type: 'item'; item: ItemDef; target?: Ally } | { type: 'tame' } | { type: 'flee' };

export interface Attack { nameKey: string; toHit: number; dice: string; bonus: number; damageType: string; extraDice?: string; poisonDc?: number; drain?: boolean }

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
  /** Added to Constitution saves. */
  conMod: number;
  tamable: boolean;
  /** Stages of a boss still to come. */
  phases: { def: BossPhase; attacks: Attack[] }[];
}

const PLAIN = { critFrom: 20, strikes: 1, weaknessMultiplier: 1.5, acBonus: 0, fleeBonus: 0, spellBonus: 0, conMod: 0, tamable: false };
/** A monster in good shape. */
export const HEALTHY: EncounterCondition = { hp_factor: 1, exhaustion: 0, ac_modifier: 0 };

export type CombatEvent =
  | { type: 'initiative'; player: number; enemy: number; first: 'player' | 'enemy' }
  | { type: 'ability'; nameKey: string }
  | { type: 'armor'; ac: number }
  /** Something to tell that has no numbers of its own. */
  | { type: 'notice'; textKey: string }
  | { type: 'attack'; side: Side; target: Side; nameKey: string; damageType: string; spell: boolean; d20: number; bonus: number; total: number; ac: number; result: 'critical' | 'fumble' | 'hit' | 'miss' }
  | { type: 'damage'; target: Side; damageType: string; roll: Roll; extra?: Roll; multiplier: number; amount: number; hp: number }
  | { type: 'item'; nameKey: string }
  | { type: 'heal'; target: Side; /** Null when the healing is complete. */ roll: Roll | null; multiplier: number; amount: number; hp: number }
  | { type: 'flee'; d20: number; bonus: number; total: number; dc: number; success: boolean }
  /** Constitution save against poison. */
  | { type: 'save'; d20: number; bonus: number; total: number; dc: number; success: boolean }
  | { type: 'poisoned'; on: boolean }
  | { type: 'tame'; d20: number; bonus: number; total: number; dc: number; success: boolean }
  /** The pet is gone for good. */
  | { type: 'pet_lost' }
  | { type: 'phase'; def: BossPhase; hp: number; ac: number }
  | { type: 'outcome'; outcome: Outcome };

export const RESISTANCE_MULTIPLIER = 0.5;
const DOUBLE_DAMAGE = 2;
const UNARMORED_AC = 10;
const FLEE_BASE_DC = 10;
/** Taming difficulty of a monster about to fall, and what full health adds to it. */
const TAME_BASE_DC = 8;
const TAME_HEALTH_DC = 12;
/** How often a monster turns on the pet instead of the hero. */
const PET_TARGET_CHANCE = 0.35;
const POISON_DICE = '1d4';

/** What the player's class brings to a fight. */
export interface Kit { level: number; stats: AbilityScores; proficiency: number; abilities: AbilityDef[]; /** Monster types the class can tame. */ tameTypes: string[]; /** Once-per-visit abilities already used. */ spent: string[] }

/** One choice of the ability menu. An ability with several damage types gives one choice each. */
export interface AbilityOption { ability: AbilityDef; damageType?: string; ready: boolean; usesLeft: number | null; /** False when the monster is of a type the ability cannot affect. */ suits: boolean }

/** SRD: the bonus grows by 1 every four levels. */
export const proficiencyBonus = (cls: ClassDef, level: number): number => cls.proficiency + Math.floor((Math.max(1, level) - 1) / 4);

export function classKit(cls: ClassDef, level: number, spent: string[] = []): Kit {
  return { level, stats: cls.stats, proficiency: proficiencyBonus(cls, level), abilities: cls.abilities.filter((a) => a.level <= level && a.effect.kind !== 'passive'), tameTypes: cls.tame_types, spent };
}

/** Hit points from a healing roll. */
export const healed = (total: number, multiplier = 1): number => Math.max(1, Math.round(total * multiplier));

export function armorClass(cls: ClassDef, gear: ItemDef[]): number {
  const dex = abilityModifier(cls.stats.dex);
  const armor = gear.find((i) => i.armor)?.armor;
  return (armor ? armor.base + Math.min(dex, armor.dex_cap) : cls.base_ac + dex) + total(gear, 'ac_bonus');
}

const total = (gear: ItemDef[], key: 'ac_bonus' | 'flee_bonus' | 'spell_bonus' | 'bonus'): number => gear.reduce((sum, i) => sum + (i[key] ?? 0), 0);

export function playerFighter(cls: ClassDef, gear: ItemDef[], hp: number, level = 1): Fighter {
  const weapon = gear.find((i) => i.slot === 'weapon');
  if (!weapon) throw new Error(`${cls.id} has no weapon`);
  const mod = abilityModifier(cls.stats[weapon.ability ?? 'str']);
  const bonus = total(gear, 'bonus');
  const talents = { ...PLAIN, conMod: abilityModifier(cls.stats.con), acBonus: total(gear, 'ac_bonus'), fleeBonus: total(gear, 'flee_bonus'), spellBonus: total(gear, 'spell_bonus') };
  for (const { level: from, effect } of cls.abilities) if (from <= level && effect.kind === 'passive') {
    talents.critFrom = effect.crit_from ?? talents.critFrom;
    talents.strikes = effect.strikes ?? talents.strikes;
    talents.weaknessMultiplier = effect.weakness_multiplier ?? talents.weaknessMultiplier;
  }
  return {
    ...talents, nameKey: cls.name_key, type: 'humanoid', hp, maxHp: classMaxHp(cls, level), ac: armorClass(cls, gear), dexMod: abilityModifier(cls.stats.dex), d20Modifier: 0,
    attacks: [{ nameKey: weapon.name_key, toHit: mod + proficiencyBonus(cls, level) + bonus, dice: weapon.damage_dice!, bonus: mod + bonus, damageType: weapon.damage_type! }],
    weaknesses: [], resistances: [], phases: [],
  };
}

/** SRD hit points: the whole hit die at level 1, its fixed average at every later level, plus Constitution each time. */
export function classMaxHp(cls: ClassDef, level = 1): number {
  const con = abilityModifier(cls.stats.con);
  return cls.hit_die + con + (Math.max(1, level) - 1) * (cls.hit_die / 2 + 1 + con);
}

export function monsterFighter(m: MonsterDef, condition: EncounterCondition): Fighter {
  const maxHp = m.stats.hp;
  const attacks = m.attacks.map((a) => ({ id: a.id, nameKey: a.name_key, toHit: a.to_hit_bonus, dice: a.damage_dice, bonus: a.damage_bonus, damageType: a.type, extraDice: a.extra_dice, poisonDc: a.poison_dc, drain: a.drain }));
  const [first, ...later] = (m.phases ?? []).map((def) => ({ def, attacks: attacks.filter((a) => def.attacks.includes(a.id)) }));
  return {
    ...PLAIN, strikes: first?.def.strikes ?? 1, conMod: abilityModifier(m.stats.con), tamable: m.tamable, phases: later, nameKey: m.name_key, type: m.type, hp: Math.max(1, Math.floor(maxHp * condition.hp_factor)), maxHp, ac: m.stats.ac + condition.ac_modifier, dexMod: abilityModifier(m.stats.dex), d20Modifier: -2 * condition.exhaustion,
    attacks: first?.attacks ?? attacks,
    weaknesses: m.weaknesses, resistances: m.resistances,
  };
}

/** True when the class knows how to tame this monster. */
export const canTame = (cls: ClassDef, m: MonsterDef): boolean => m.tamable && cls.tame_types.includes(m.type) && (!m.tame_required_class.length || m.tame_required_class.includes(cls.id));

/** Things that do something during a fight. */
export const usableInFight = (item: ItemDef): boolean => Boolean(item.heal_dice || item.cure_chance || item.throw || item.buff);

/** What a cure can do for a fighter. */
const hurt = (f: Fighter | null): f is Fighter => f !== null && f.hp > 0 && f.hp < f.maxHp;

/**
 * Turn-based fight as a state machine. It knows nothing about the screen: every call
 * returns the events that happened, and the scene plays them back.
 */
export class Combat {
  phase: Phase = 'INIT';
  outcome: Outcome | null = null;
  readonly player: Fighter;
  readonly enemy: Fighter;
  /** Null without a pet, and once it falls. */
  pet: Fighter | null;
  poisoned = false;
  readonly boss: boolean;
  private rng: Rng;
  private kit: Kit | null;
  private turn = 1;
  private used = new Map<string, number>();
  /** First player turn when an option can be used again. */
  private readyAt = new Map<string, number>();
  /** Timed bonuses, each with the first turn it no longer covers. */
  private buffs: { ac: number; toHit: number; until: number; /** Told when a bonus to attack rolls ends. */ overKey: string }[] = [];
  private aura: { dice: string; damageType: string; turns: number } | null = null;
  private stunned = 0;
  private warded = false;
  private immune = false;
  private tameBonus = 0;

  constructor(player: Fighter, enemy: Fighter, rng: Rng, kit: Kit | null = null, pet: Fighter | null = null) {
    this.kit = kit;
    for (const id of kit?.spent ?? []) this.used.set(id, 1);
    this.player = player;
    this.enemy = enemy;
    this.pet = pet;
    this.boss = enemy.phases.length > 0;
    this.rng = rng;
  }

  /** Rolls initiative. If the enemy wins, its first turn is included. */
  start(): CombatEvent[] {
    if (this.phase !== 'INIT') throw new Error('Combat already started');
    const player = this.d20() + this.player.dexMod + this.player.d20Modifier;
    const enemy = this.d20() + this.enemy.dexMod + this.enemy.d20Modifier;
    const first = player >= enemy ? 'player' : 'enemy';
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

  /** Terms of a taming attempt, or null when this hero cannot tame this monster. */
  tameOdds(): { bonus: number; dc: number; /** Lowest d20 that works. */ needs: number } | null {
    if (!this.kit || !this.enemy.tamable || !this.kit.tameTypes.includes(this.enemy.type)) return null;
    const { wis, cha } = this.kit.stats;
    const bonus = abilityModifier(Math.max(wis, cha)) + this.tameBonus;
    const dc = TAME_BASE_DC + Math.ceil((TAME_HEALTH_DC * this.enemy.hp) / this.enemy.maxHp);
    return { bonus, dc, needs: Math.min(20, Math.max(2, dc - bonus)) };
  }

  /** Allies that a cure would help. */
  get wounded(): Ally[] {
    return (['player', 'pet'] as const).filter((side) => hurt(this[side]));
  }

  act(action: PlayerAction): CombatEvent[] {
    if (this.phase !== 'PLAYER_TURN') throw new Error(`No player action in ${this.phase}`);
    this.phase = 'RESOLVE_ACTION';
    const events: CombatEvent[] = [];
    if (action.type === 'ability') {
      this.useAbility(action, events);
      if (action.ability.bonus_action) {
        this.phase = 'PLAYER_TURN';
        return events;
      }
    } else if (action.type === 'attack') this.repeat(this.player.strikes, () => this.attack('player', 'enemy', events));
    else if (action.type === 'item') this.useItem(action.item, action.target, events);
    else if (action.type === 'tame') {
      if (this.tame(events)) return this.end('tamed', events);
    } else if (this.flee(events)) return this.end('fled', events);
    if (this.checkOutcome(events)) return events;
    if (this.auraTick(events) && this.checkOutcome(events)) return events;
    if (this.poisoned) {
      this.damage('player', 'poison', rollDice(parseDice(POISON_DICE), this.rng), events);
      if (this.checkOutcome(events)) return events;
    }
    this.phase = 'PET_TURN';
    if (this.pet) {
      this.attack('pet', 'enemy', events);
      if (this.checkOutcome(events)) return events;
    }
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
    } else for (let i = 0; i < this.enemy.strikes && this.player.hp > 0; i++) {
      this.attack('enemy', this.pet && this.rng() < PET_TARGET_CHANCE ? 'pet' : 'player', events);
    }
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
      if (b.ac) events.push({ type: 'armor', ac: this.player.ac });
      if (b.toHit) events.push({ type: 'notice', textKey: b.overKey });
    }
  }

  private addBuff({ ac = 0, to_hit: toHit = 0, turns }: { ac?: number; to_hit?: number; turns: number }, onKey: string, overKey: string, events: CombatEvent[]): void {
    this.buffs.push({ ac, toHit, until: this.turn + turns, overKey });
    this.player.ac += ac;
    if (ac) events.push({ type: 'armor', ac: this.player.ac });
    if (toHit) events.push({ type: 'notice', textKey: onKey });
  }

  private useAbility({ ability, damageType, target }: Extract<PlayerAction, { type: 'ability' }>, events: CombatEvent[]): void {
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
      this.repeat(effect.strikes ?? 1, () => this.strike('player', 'enemy', { ...weapon, nameKey: ability.name_key, toHit: weapon.toHit + effect.to_hit }, events, { extraDice: effect.extra_dice }));
    } else if (effect.kind === 'spell_attack') {
      const mod = abilityModifier(stats[effect.ability]);
      const { spellBonus } = this.player;
      const attack = { nameKey: ability.name_key, toHit: mod + proficiency + spellBonus, dice: effect.dice, bonus: (effect.flat ? 0 : mod) + spellBonus, damageType: damageType ?? effect.damage_types[0] };
      this.strike('player', 'enemy', attack, events, { spell: true, times: level >= (effect.double_from ?? Infinity) ? 2 : 1, ignoresArmor: effect.ignores_armor, doubleVs: effect.double_vs });
    } else {
      events.push({ type: 'ability', nameKey: ability.name_key });
      if (effect.kind === 'heal') this.heal({ ...parseDice(effect.dice), bonus: effect.add === 'level' ? level : abilityModifier(stats[effect.add]) }, target, events);
      else if (effect.kind === 'armor') {
        this.player.ac = Math.max(this.player.ac, effect.base + this.player.dexMod + this.player.acBonus);
        events.push({ type: 'armor', ac: this.player.ac });
      } else if (effect.kind === 'buff') this.addBuff(effect, 'combat.effect.blessed', 'combat.effect.blessing_over', events);
      else if (effect.kind === 'recover') {
        for (const a of this.kit.abilities) if (a.id !== ability.id && !a.per_visit) this.used.delete(a.id);
        this.readyAt.clear();
        events.push({ type: 'notice', textKey: 'combat.effect.recovered' });
      } else if (effect.kind === 'ward') {
        this.warded = true;
        events.push({ type: 'notice', textKey: 'combat.effect.warded' });
      } else if (effect.kind === 'stun') {
        this.stunned = effect.turns;
        this.tameBonus = effect.tame_bonus ?? 0;
      }
      else if (effect.kind === 'aura') this.aura = { dice: effect.dice, damageType: effect.damage_type, turns: effect.turns };
      else if (effect.kind === 'intervention') {
        this.relieve(1, events);
        this.damage('enemy', effect.damage_type, rollDice(parseDice(effect.dice), this.rng), events);
      }
    }
  }

  /** Gives hero and pet back a share of their hit points, without a roll. */
  private relieve(share: number, events: CombatEvent[]): void {
    for (const target of this.wounded) {
      const f = this[target]!;
      const amount = Math.min(f.maxHp - f.hp, Math.ceil(f.maxHp * share));
      f.hp += amount;
      events.push({ type: 'heal', target, roll: null, multiplier: 1, amount, hp: f.hp });
    }
  }

  private attack(side: Side, target: Side, events: CombatEvent[]): void {
    const { attacks } = this[side]!;
    this.strike(side, target, attacks[Math.floor(this.rng() * attacks.length)], events);
  }

  private strike(side: Side, target: Side, attack: Attack, events: CombatEvent[], extra: { extraDice?: string; times?: number; spell?: boolean; ignoresArmor?: boolean; doubleVs?: string[] } = {}): void {
    const attacker = this[side]!;
    const defender = this[target]!;
    const { damageType } = attack;
    const ac = extra.ignoresArmor ? Math.min(defender.ac, UNARMORED_AC + defender.dexMod) : defender.ac;
    const d20 = this.d20();
    const blessing = side === 'player' ? this.buffs.reduce((sum, b) => sum + b.toHit, 0) : 0;
    const bonus = attack.toHit + attacker.d20Modifier + blessing;
    const total = d20 + bonus;
    const result = d20 >= (extra.spell ? PLAIN.critFrom : attacker.critFrom) ? 'critical' : d20 === 1 ? 'fumble' : total >= ac ? 'hit' : 'miss';
    events.push({ type: 'attack', side, target, nameKey: attack.nameKey, damageType, spell: extra.spell ?? false, d20, bonus, total, ac, result });
    if (result === 'fumble' || result === 'miss') return;

    const times = (result === 'critical' ? 2 : 1) * (extra.times ?? 1);
    const spec = parseDice(attack.dice);
    const roll = rollDice({ ...spec, bonus: spec.bonus + attack.bonus }, this.rng, times);
    const extraDice = extra.extraDice ?? attack.extraDice;
    const extraRoll = extraDice ? rollDice(parseDice(extraDice), this.rng, times) : undefined;
    const amount = this.damage(target, damageType, roll, events, extraRoll, extra.doubleVs);
    if (attack.drain && attacker.hp < attacker.maxHp) {
      const gained = Math.min(attacker.maxHp - attacker.hp, Math.ceil(amount / 2));
      attacker.hp += gained;
      events.push({ type: 'heal', target: side, roll: null, multiplier: 1, amount: gained, hp: attacker.hp });
    }
    if (attack.poisonDc && target === 'player' && !this.poisoned && !this.immune && defender.hp > 0) this.savePoison(attack.poisonDc, events);
  }

  private savePoison(dc: number, events: CombatEvent[]): void {
    const d20 = this.d20();
    const bonus = this.player.conMod;
    const success = d20 + bonus >= dc;
    events.push({ type: 'save', d20, bonus, total: d20 + bonus, dc, success });
    if (success) return;
    this.poisoned = true;
    events.push({ type: 'poisoned', on: true });
  }

  private damage(target: Side, damageType: string, roll: Roll, events: CombatEvent[], extraRoll?: Roll, doubleVs?: string[]): number {
    const defender = this[target]!;
    const { weaknessMultiplier } = target === 'enemy' ? this.player : PLAIN;
    const boost = Math.max(defender.weaknesses.includes(damageType) ? weaknessMultiplier : 1, doubleVs?.includes(defender.type) ? DOUBLE_DAMAGE : 1);
    const multiplier = boost * (defender.resistances.includes(damageType) ? RESISTANCE_MULTIPLIER : 1);
    const amount = Math.max(1, Math.floor((roll.total + (extraRoll?.total ?? 0)) * multiplier));
    defender.hp = Math.max(0, defender.hp - amount);
    events.push({ type: 'damage', target, damageType, roll, extra: extraRoll, multiplier, amount, hp: defender.hp });
    if (target === 'pet' && defender.hp <= 0) {
      this.pet = null;
      events.push({ type: 'pet_lost' });
    }
    return amount;
  }

  private useItem(item: ItemDef, target: Ally | undefined, events: CombatEvent[]): void {
    if (!usableInFight(item)) throw new Error(`${item.id} cannot be used in combat`);
    events.push({ type: 'item', nameKey: item.name_key });
    if (item.heal_dice) this.heal(parseDice(item.heal_dice), target, events, item.heal_multiplier);
    if (item.throw) this.damage('enemy', item.throw.damage_type, rollDice(parseDice(item.throw.dice), this.rng), events);
    if (item.buff) this.addBuff(item.buff, 'combat.effect.empowered', 'combat.effect.empowered_over', events);
    if (!item.cure_chance) return;
    if (this.rng() >= item.cure_chance) {
      events.push({ type: 'notice', textKey: 'combat.effect.antidote_failed' });
      return;
    }
    this.immune ||= item.immunity ?? false;
    if (this.poisoned) events.push({ type: 'poisoned', on: false });
    this.poisoned = false;
  }

  private tame(events: CombatEvent[]): boolean {
    const odds = this.tameOdds();
    if (!odds) {
      this.phase = 'PLAYER_TURN';
      throw new Error('This monster cannot be tamed');
    }
    const d20 = this.d20();
    const success = d20 >= odds.needs;
    events.push({ type: 'tame', d20, bonus: odds.bonus, total: d20 + odds.bonus, dc: odds.dc, success });
    return success;
  }

  private heal(spec: DiceSpec, ally: Ally = 'player', events: CombatEvent[], multiplier = 1): void {
    const target = this[ally] ? ally : 'player';
    const f = this[target]!;
    const roll = rollDice(spec, this.rng);
    const before = f.hp;
    f.hp = Math.min(f.maxHp, before + healed(roll.total, multiplier));
    events.push({ type: 'heal', target, roll, multiplier, amount: f.hp - before, hp: f.hp });
  }

  private flee(events: CombatEvent[]): boolean {
    if (this.boss) {
      this.phase = 'PLAYER_TURN';
      throw new Error('Nobody flees from a boss');
    }
    const d20 = this.d20();
    const bonus = this.player.dexMod + this.player.d20Modifier + this.player.fleeBonus;
    const dc = FLEE_BASE_DC + this.enemy.dexMod;
    const success = d20 + bonus >= dc;
    events.push({ type: 'flee', d20, bonus, total: d20 + bonus, dc, success });
    return success;
  }

  private checkOutcome(events: CombatEvent[]): boolean {
    this.phase = 'CHECK_OUTCOME';
    if (this.player.hp <= 0) this.end('defeat', events);
    else if (this.enemy.hp <= 0 && !this.nextPhase(events)) this.end('victory', events);
    return this.outcome !== null;
  }

  /** Brings a boss back stronger. Returns false when no stage is left. */
  private nextPhase(events: CombatEvent[]): boolean {
    const next = this.enemy.phases.shift();
    if (!next) return false;
    const { def, attacks } = next;
    this.stunned = 0;
    Object.assign(this.enemy, { hp: def.hp, maxHp: def.hp, ac: def.ac, strikes: def.strikes ?? 1, attacks, weaknesses: def.weaknesses, resistances: def.resistances });
    events.push({ type: 'phase', def, hp: def.hp, ac: def.ac });
    if (def.relief) this.relieve(def.relief, events);
    return true;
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
