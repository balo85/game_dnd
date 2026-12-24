import type { ClassDef, EncounterCondition, ItemDef, MonsterDef } from './data';
import { abilityModifier, parseDice, rollDice, rollDie, type Rng, type Roll } from './dice';

export type Side = 'player' | 'enemy';
export type Phase = 'INIT' | 'PLAYER_TURN' | 'RESOLVE_ACTION' | 'PET_TURN' | 'ENEMY_TURN' | 'CHECK_OUTCOME' | 'END';
export type Outcome = 'victory' | 'defeat' | 'fled';
export type PlayerAction = { type: 'attack' } | { type: 'item'; item: ItemDef } | { type: 'flee' };

export interface Attack { nameKey: string; toHit: number; dice: string; bonus: number; damageType: string }

export interface Fighter {
  nameKey: string;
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
  | { type: 'attack'; side: Side; nameKey: string; d20: number; bonus: number; total: number; ac: number; result: 'critical' | 'fumble' | 'hit' | 'miss' }
  | { type: 'damage'; target: Side; roll: Roll; multiplier: number; amount: number; hp: number }
  | { type: 'heal'; target: Side; itemId: string; roll: Roll; amount: number; hp: number }
  | { type: 'flee'; d20: number; bonus: number; total: number; dc: number; success: boolean }
  | { type: 'outcome'; outcome: Outcome };

export const WEAKNESS_MULTIPLIER = 1.5;
export const RESISTANCE_MULTIPLIER = 0.5;
const FLEE_BASE_DC = 10;

export function playerFighter(cls: ClassDef, weapon: ItemDef, hp: number): Fighter {
  const mod = abilityModifier(cls.stats[weapon.ability ?? 'str']);
  return {
    nameKey: cls.name_key, hp, maxHp: classMaxHp(cls), ac: cls.base_ac + abilityModifier(cls.stats.dex), dexMod: abilityModifier(cls.stats.dex), d20Modifier: 0,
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
    nameKey: m.name_key, hp: Math.max(1, Math.floor(maxHp * condition.hp_factor)), maxHp, ac: m.stats.ac, dexMod: abilityModifier(m.stats.dex), d20Modifier: -2 * condition.exhaustion,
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

  constructor(player: Fighter, enemy: Fighter, rng: Rng) {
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

  act(action: PlayerAction): CombatEvent[] {
    if (this.phase !== 'PLAYER_TURN') throw new Error(`No player action in ${this.phase}`);
    this.phase = 'RESOLVE_ACTION';
    const events: CombatEvent[] = [];
    if (action.type === 'attack') this.attack('player', events);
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
    if (!this.checkOutcome(events)) this.phase = 'PLAYER_TURN';
  }

  private attack(side: Side, events: CombatEvent[]): void {
    const attacker = this[side];
    const target: Side = side === 'player' ? 'enemy' : 'player';
    const defender = this[target];
    const attack = attacker.attacks[Math.floor(this.rng() * attacker.attacks.length)];
    const d20 = this.d20();
    const bonus = attack.toHit + attacker.d20Modifier;
    const total = d20 + bonus;
    const result = d20 === 20 ? 'critical' : d20 === 1 ? 'fumble' : total >= defender.ac ? 'hit' : 'miss';
    events.push({ type: 'attack', side, nameKey: attack.nameKey, d20, bonus, total, ac: defender.ac, result });
    if (result === 'fumble' || result === 'miss') return;

    const spec = parseDice(attack.dice);
    const roll = rollDice({ ...spec, bonus: spec.bonus + attack.bonus }, this.rng, result === 'critical' ? 2 : 1);
    const multiplier = (defender.weaknesses.includes(attack.damageType) ? WEAKNESS_MULTIPLIER : 1) * (defender.resistances.includes(attack.damageType) ? RESISTANCE_MULTIPLIER : 1);
    const amount = Math.max(1, Math.floor(roll.total * multiplier));
    defender.hp = Math.max(0, defender.hp - amount);
    events.push({ type: 'damage', target, roll, multiplier, amount, hp: defender.hp });
  }

  private useItem(item: ItemDef, events: CombatEvent[]): void {
    if (!item.heal_dice) throw new Error(`${item.id} cannot be used in combat`);
    const roll = rollDice(parseDice(item.heal_dice), this.rng);
    const before = this.player.hp;
    this.player.hp = Math.min(this.player.maxHp, before + roll.total);
    events.push({ type: 'heal', target: 'player', itemId: item.id, roll, amount: this.player.hp - before, hp: this.player.hp });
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
