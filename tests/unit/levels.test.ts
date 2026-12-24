import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { armorClass, classKit, classMaxHp, Combat, HEALTHY, monsterFighter, playerFighter, proficiencyBonus, type CombatEvent, type Fighter } from '../../src/rules/combat';
import { chooseClass, createSession, grantXp, maxHp, nextLevelXp, type GameData } from '../../src/core/session';
import type { Rng } from '../../src/rules/dice';

const read = (f: string) => JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8'));
const byId = (f: string) => Object.fromEntries(read(f).map((r: { id: string }) => [r.id, r]));
const data: GameData = { classes: byId('classes'), items: byId('items'), monsters: byId('monsters'), biomes: byId('biomes'), maps: { oakhaven: read('maps/oakhaven'), dawn_shrine: read('maps/dawn_shrine') }, dialogue: read('dialogue'), places: read('world_map'), levels: read('levels').xp };

const die = (value: number, sides: number): number => (value - 0.5) / sides;
const script = (...values: number[]): Rng => () => {
  if (!values.length) throw new Error('Unexpected roll');
  return values.shift()!;
};
const PICK = 0;
/** The player acts first. */
const FIRST = [die(20, 20), die(1, 20)];
/** The goblin's turn, spent missing. */
const MISS = [PICK, die(1, 20)];
const goblin = (extra: Partial<Fighter> = {}): Fighter => ({ ...monsterFighter(data.monsters.goblin_scavenger, HEALTHY), hp: 60, maxHp: 60, ...extra });

function duel(id: string, level: number, rolls: number[], enemy = goblin(), hp?: number, spent: string[] = []) {
  const cls = data.classes[id];
  const c = new Combat(playerFighter(cls, Object.values(cls.equipment).map((i) => data.items[i]), hp ?? classMaxHp(cls, level), level), enemy, script(...FIRST, ...rolls), classKit(cls, level, spent));
  c.start();
  return c;
}
const use = (c: Combat, id: string, damageType?: string) => c.act({ type: 'ability', ability: data.classes[classOf(id)].abilities.find((a) => a.id === id)!, damageType });
const classOf = (ability: string) => Object.values(data.classes).find((c) => c.abilities.some((a) => a.id === ability))!.id;
const count = (events: CombatEvent[], type: CombatEvent['type']) => events.filter((e) => e.type === type).length;
const amounts = (events: CombatEvent[]) => events.flatMap((e) => (e.type === 'damage' && e.target === 'enemy' ? [e.amount] : []));

describe('levels', () => {
  it('follows the SRD tables after level 1', () => {
    const cls = data.classes.warrior;
    expect(data.levels).toHaveLength(21);
    expect(data.levels.slice(2, 6)).toEqual([300, 900, 2700, 6500]);
    expect([1, 2, 5].map((l) => classMaxHp(cls, l))).toEqual([12, 20, 44]);
    expect([1, 4, 5, 9, 13, 17, 20].map((l) => proficiencyBonus(cls, l))).toEqual([2, 2, 3, 4, 5, 6, 6]);
  });

  it('waits for a class at level 1, then climbs to 20, several levels at once if earned', () => {
    const s = createSession(data);
    grantXp(s, data, 9999);
    expect([s.level, s.xp, nextLevelXp(s, data)]).toEqual([1, 150, null]);
    chooseClass(s, data, 'wizard');
    expect(grantXp(s, data, 149)).toBe(false);
    s.hp = 1;
    expect(grantXp(s, data, 1)).toBe(true);
    expect([s.level, s.hp]).toEqual([2, 12]);
    grantXp(s, data, 2500);
    expect(s.level).toBe(4);
    grantXp(s, data, 1e6);
    expect([s.level, s.xp, nextLevelXp(s, data)]).toEqual([20, 355000, null]);
    expect(s.hp).toBe(maxHp(s, data));
  });
});

describe('powers from level 2', () => {
  it('unlocks one power per level', () => {
    for (const id of ['warrior', 'wizard', 'cleric']) for (const level of [1, 2, 3]) expect(classKit(data.classes[id], level).abilities).toHaveLength(level + 1);
  });

  it('Action Surge strikes twice', () => {
    const c = duel('warrior', 2, [die(15, 20), die(4, 8), die(15, 20), die(5, 8), ...MISS]);
    expect(amounts(use(c, 'action_surge'))).toEqual([7, 8]);
  });

  it('Shield Wall gives +2 AC for three enemy turns', () => {
    const c = duel('warrior', 3, Array(3).fill([PICK, die(1, 20), ...MISS]).flat());
    const base = armorClass(data.classes.warrior, [data.items.chain_mail]);
    use(c, 'shield_wall');
    expect(c.phase).toBe('PLAYER_TURN');
    for (let i = 0; i < 3; i++) {
      expect(c.player.ac).toBe(base + 2);
      c.act({ type: 'attack' });
    }
    expect(c.player.ac).toBe(base);
  });

  it('Cleave makes 19 a critical, Extra Attack doubles the basic attack', () => {
    const cleave = duel('warrior', 4, [PICK, die(19, 20), die(4, 8), die(4, 8), ...MISS]);
    expect(amounts(cleave.act({ type: 'attack' }))).toEqual([11]);
    const extra = duel('warrior', 5, [PICK, die(10, 20), die(1, 8), PICK, die(10, 20), die(1, 8), ...MISS]);
    expect(count(extra.act({ type: 'attack' }), 'attack')).toBe(3);
  });

  it('Arcane Recovery readies the other spells, Fireball deals 3d6', () => {
    const c = duel('wizard', 3, [die(15, 20), die(2, 6), die(3, 6), die(4, 6), ...MISS]);
    expect(amounts(use(c, 'fireball'))).toEqual([13]); // 9 against a weakness to fire
    expect(() => use(c, 'fireball')).toThrow();
    use(c, 'arcane_recovery');
    expect(c.options().find((o) => o.ability.id === 'fireball')).toMatchObject({ ready: true, usesLeft: 1 });
    expect(c.options().find((o) => o.ability.id === 'arcane_recovery')).toMatchObject({ ready: false });
  });

  it('the Ward cancels one monster attack', () => {
    const c = duel('wizard', 4, [PICK, die(1, 20), PICK, die(1, 20), ...MISS]);
    use(c, 'counterspell');
    expect(count(c.act({ type: 'attack' }), 'attack')).toBe(1);
    expect(count(c.act({ type: 'attack' }), 'attack')).toBe(2);
  });

  it('Elemental Mastery doubles the bonus against a weakness', () => {
    const c = duel('wizard', 5, [die(10, 20), die(4, 8), ...MISS]);
    expect(amounts(use(c, 'arcane_bolt', 'fire'))).toEqual([14]);
  });

  it('Turn Undead stuns only the undead, for two turns', () => {
    expect(duel('cleric', 2, []).options().find((o) => o.ability.id === 'turn_undead')).toMatchObject({ ready: false, suits: false });
    const c = duel('cleric', 2, [PICK, die(1, 20), PICK, die(1, 20), PICK, die(1, 20), ...MISS], goblin({ type: 'undead' }));
    use(c, 'turn_undead');
    expect([1, 2, 3].map(() => count(c.act({ type: 'attack' }), 'attack'))).toEqual([1, 1, 2]);
  });

  it('Spirit Guardians hurt for three turns, even to the last hit point', () => {
    const turn = [PICK, die(1, 20)];
    const c = duel('cleric', 3, [...turn, die(3, 8), ...MISS, ...turn, die(4, 8), ...MISS, ...turn, die(5, 8), ...MISS, ...turn, ...MISS], goblin({ weaknesses: [] }));
    use(c, 'spirit_guardians');
    expect([1, 2, 3, 4].map(() => amounts(c.act({ type: 'attack' })))).toEqual([[3], [4], [5], []]);
    const last = duel('cleric', 3, [...turn, die(3, 8)], goblin({ hp: 2 }));
    use(last, 'spirit_guardians');
    last.act({ type: 'attack' });
    expect(last.outcome).toBe('victory');
  });

  it('Blessing adds 2 to attack rolls for three turns', () => {
    const c = duel('cleric', 4, Array(4).fill([PICK, die(2, 20), ...MISS]).flat());
    use(c, 'blessing');
    const bonus = () => (c.act({ type: 'attack' }).find((e) => e.type === 'attack') as { bonus: number }).bonus;
    expect([bonus(), bonus(), bonus(), bonus()]).toEqual([5, 5, 5, 3]);
  });

  it('Divine Intervention heals, strikes and stays spent for the visit', () => {
    const c = duel('cleric', 5, [...Array(6).fill(die(5, 8)), ...MISS], goblin({ weaknesses: [] }), 4);
    const events = use(c, 'divine_intervention');
    expect(c.player.hp).toBe(classMaxHp(data.classes.cleric, 5));
    expect(amounts(events)).toEqual([30]);
    expect(c.spent).toEqual(['divine_intervention']);
    expect(duel('cleric', 5, [], goblin(), 4, c.spent).options().find((o) => o.ability.id === 'divine_intervention')).toMatchObject({ ready: false, usesLeft: 0 });
  });
});
