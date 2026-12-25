import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chooseClass, createSession, gearOf, grantXp, knownWeaknesses, respawn, type GameData, type Session } from '../../src/core/session';
import { armorClass, classKit, classMaxHp, Combat, monsterFighter, playerFighter, type CombatEvent, type Fighter } from '../../src/rules/combat';
import type { BiomeDef, ClassDef, ItemDef, MapDef, MonsterDef, NodeDef, PlaceDef, RecipeDef } from '../../src/rules/data';
import { abilityModifier, parseDice, rollDice, seededRng, type Rng } from '../../src/rules/dice';
import { GridMap, rollGrassEncounter, STEP } from '../../src/rules/world';

const read = <T>(f: string): T => JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8')) as T;
const byId = <T extends { id: string }>(f: string): Record<string, T> => Object.fromEntries(read<T[]>(f).map((r) => [r.id, r]));
const data: GameData = { recipes: byId<RecipeDef>('recipes'), nodes: byId<NodeDef>('nodes'), patterns: {}, classes: byId<ClassDef>('classes'), items: byId<ItemDef>('items'), monsters: byId<MonsterDef>('monsters'), biomes: byId<BiomeDef>('biomes'), maps: { oakhaven: read<MapDef>('maps/oakhaven'), dawn_shrine: read<MapDef>('maps/dawn_shrine') }, dialogue: read<GameData['dialogue']>('dialogue'), places: read<PlaceDef[]>('world_map'), levels: read<{ xp: number[] }>('levels').xp };
const { commoner } = data.classes;
const outskirts = data.biomes.village_outskirts;

/** Feeds exact die results: die(14, 20) is a 14 on a d20. */
const die = (value: number, sides: number): number => (value - 0.5) / sides;
const script = (...values: number[]): Rng => () => {
  if (!values.length) throw new Error('Unexpected roll');
  return values.shift()!;
};
const PICK = 0;
const FIRST = [die(20, 20), die(1, 20)];
const fresh = { hp_factor: 1, exhaustion: 0, ac_modifier: 0 };
const hero = (hp = 8): Fighter => playerFighter(commoner, [data.items.pitchfork], hp);
const foe = (id = 'goblin_scavenger', condition = fresh): Fighter => monsterFighter(data.monsters[id], condition);
const find = <T extends CombatEvent['type']>(events: CombatEvent[], type: T) => events.filter((e) => e.type === type) as Extract<CombatEvent, { type: T }>[];

describe('dice', () => {
  it('parses, rolls within range and doubles only the dice on a critical', () => {
    expect(parseDice('2d4+2')).toEqual({ count: 2, sides: 4, bonus: 2 });
    expect(() => parseDice('d20')).toThrow();
    const rng = seededRng(1);
    for (let i = 0; i < 500; i++) expect(rollDice(parseDice('1d6'), rng).total).toSatisfy((n: number) => n >= 1 && n <= 6);
    expect(rollDice(parseDice('1d6+2'), script(die(3, 6), die(5, 6)), 2).total).toBe(10);
    expect([8, 10, 11, 16].map(abilityModifier)).toEqual([-1, 0, 0, 3]);
  });
});

describe('combat', () => {
  it('starts from the numbers of the class and the monster', () => {
    expect(classMaxHp(commoner)).toBe(8);
    expect(hero()).toMatchObject({ ac: 10, attacks: [{ toHit: 2, dice: '1d8', bonus: 0 }] });
    expect(foe('goblin_scavenger', outskirts.condition!)).toMatchObject({ hp: 3, maxHp: 6, ac: 9, d20Modifier: -6 });
  });

  it('hits when the total reaches the armor class', () => {
    const c = new Combat(hero(), foe(), script(...FIRST, PICK, die(10, 20), die(7, 8)));
    c.start();
    const events = c.act({ type: 'attack' });
    expect(find(events, 'attack')[0]).toMatchObject({ d20: 10, bonus: 2, total: 12, ac: 12, result: 'hit' });
    expect(find(events, 'damage')[0]).toMatchObject({ amount: 7, hp: 0 });
    expect(c.outcome).toBe('victory');
    expect(() => c.act({ type: 'attack' })).toThrow();
  });

  it('misses one point below, then lets the enemy act', () => {
    const c = new Combat(hero(), foe(), script(...FIRST, PICK, die(9, 20), PICK, die(8, 20), die(2, 4)));
    c.start();
    const [mine, theirs] = find(c.act({ type: 'attack' }), 'attack');
    expect(mine.result).toBe('miss');
    expect(theirs).toMatchObject({ side: 'enemy', total: 10, result: 'hit' });
    expect(c.player.hp).toBe(5);
    expect(c.phase).toBe('PLAYER_TURN');
  });

  it('doubles damage dice on a 20 and always fails on a 1', () => {
    const c = new Combat(hero(), foe('wolf'), script(...FIRST, PICK, die(20, 20), die(4, 8), die(3, 8), PICK, die(1, 20)));
    c.start();
    const events = c.act({ type: 'attack' });
    expect(find(events, 'attack').map((e) => e.result)).toEqual(['critical', 'fumble']);
    expect(find(events, 'damage')).toHaveLength(1);
    expect(find(events, 'damage')[0]).toMatchObject({ roll: { rolls: [4, 3] }, amount: 7, hp: 1 });
  });

  it('multiplies damage on a weakness and rounds down', () => {
    const torch: ItemDef = { ...data.items.pitchfork, damage_type: 'fire' };
    const c = new Combat(playerFighter(commoner, [torch], 8), foe(), script(...FIRST, PICK, die(15, 20), die(3, 8), PICK, die(1, 20)));
    c.start();
    expect(find(c.act({ type: 'attack' }), 'damage')[0]).toMatchObject({ multiplier: 1.5, amount: 4 });
  });

  it('includes the enemy turn when the enemy wins initiative', () => {
    const c = new Combat(hero(1), foe(), script(die(1, 20), die(20, 20), PICK, die(15, 20), die(1, 4)));
    expect(c.start().at(-1)).toEqual({ type: 'outcome', outcome: 'defeat' });
  });

  it('heals up to the maximum and spends the turn', () => {
    const c = new Combat(hero(5), foe(), script(...FIRST, die(4, 4), die(4, 4), PICK, die(1, 20)));
    c.start();
    expect(find(c.act({ type: 'item', item: data.items.minor_healing_potion }), 'heal')[0]).toMatchObject({ amount: 3, hp: 8 });
  });

  it('flees on a success, and a failure gives the monster a free turn', () => {
    const c = new Combat(hero(), foe(), script(...FIRST, die(11, 20), PICK, die(1, 20), die(12, 20)));
    c.start();
    const failed = c.act({ type: 'flee' });
    expect(find(failed, 'flee')[0]).toMatchObject({ dc: 12, success: false });
    expect(find(failed, 'attack')[0].side).toBe('enemy');
    c.act({ type: 'flee' });
    expect(c.outcome).toBe('fled');
  });
});

describe('session', () => {
  it('reaches level 1 at the threshold, once, with full HP', () => {
    const s = createSession(data);
    s.hp = 2;
    expect(grantXp(s, data, 149)).toBe(false);
    expect(grantXp(s, data, 50)).toBe(true);
    expect([s.level, s.xp, s.hp]).toEqual([1, 150, 8]);
    expect(grantXp(s, data, 500)).toBe(false);
  });

  it('wakes a defeated player at the safe place and keeps progress', () => {
    const s = createSession(data);
    Object.assign(s, { hp: 0, xp: 75, defeated: ['rat_east'] });
    s.position.x = 3;
    respawn(s, data);
    expect(s).toMatchObject({ hp: 8, xp: 75, defeated: ['rat_east'], position: data.maps.oakhaven.start });
  });

  it('is winnable: from start to level 1 with few defeats', () => {
    const rng = seededRng(42);
    const pool = data.maps.oakhaven.spawns.map((s) => s.monster);
    let defeats = 0;
    let fights = 0;
    const runs = 1500;
    for (let i = 0; i < runs; i++) {
      const s = createSession(data);
      while (s.level === 0) {
        const monster = data.monsters[pool[Math.floor(rng() * pool.length)]];
        const c = new Combat(hero(s.hp), monsterFighter(monster, outskirts.condition!), rng);
        c.start();
        fights++;
        while (!c.outcome) {
          if (c.player.hp <= 4 && s.inventory.minor_healing_potion > 0) {
            s.inventory.minor_healing_potion--;
            c.act({ type: 'item', item: data.items.minor_healing_potion });
          } else c.act({ type: 'attack' });
        }
        s.hp = c.player.hp;
        if (c.outcome === 'victory') grantXp(s, data, monster.xp_reward);
        else {
          defeats++;
          respawn(s, data);
        }
      }
    }
    // The chosen balance averages about 0.8 defeats.
    expect(defeats / runs).toBeLessThan(1);
    expect(fights / runs).toBeGreaterThan(3);
    expect(fights / runs).toBeLessThan(8);
  });
});

describe('Oakhaven map', () => {
  const map = new GridMap(data.maps.oakhaven);
  const { start, spawns, examine, rows } = map.def;
  const reached = new Set([`${start.x},${start.y}`]);
  const queue = [[start.x, start.y]];
  for (const [x, y] of queue) for (const [dx, dy] of Object.values(STEP)) {
    const key = `${x + dx},${y + dy}`;
    if (map.blocked(x + dx, y + dy) || reached.has(key)) continue;
    reached.add(key);
    queue.push([x + dx, y + dy]);
  }

  it('is a closed rectangle within the size limits', () => {
    expect(new Set(rows.map((r) => r.length)).size).toBe(1);
    expect(map.width).toBeGreaterThanOrEqual(24);
    expect(map.height).toBeLessThanOrEqual(30);
    for (let x = 0; x < map.width; x++) expect(map.blocked(x, 0) && map.blocked(x, map.height - 1)).toBe(true);
    for (let y = 0; y < map.height; y++) expect(map.blocked(0, y) && map.blocked(map.width - 1, y)).toBe(true);
    expect(map.blocked(-1, 5)).toBe(true);
  });

  it('lets the player reach every monster, tall grass and text', () => {
    for (const s of spawns) {
      expect(reached.has(`${s.x},${s.y}`), s.id).toBe(true);
      expect(data.monsters).toHaveProperty(s.monster);
      expect(Math.abs(s.x - start.x) + Math.abs(s.y - start.y), s.id).toBeGreaterThan(3);
    }
    rows.forEach((row, y) => [...row].forEach((_, x) => { if (map.hidesMonsters(x, y)) expect(reached.has(`${x},${y}`), `${x},${y}`).toBe(true); }));
    for (const e of examine) {
      const near = [...Array(e.w).keys()].some((i) => [...Array(e.h).keys()].some((j) => Object.values(STEP).some(([dx, dy]) => reached.has(`${e.x + i + dx},${e.y + j + dy}`))));
      expect(near, e.text_key).toBe(true);
    }
  });

  it('holds enough visible monsters to reach level 1', () => {
    expect(spawns.reduce((xp, s) => xp + data.monsters[s.monster].xp_reward, 0)).toBeGreaterThanOrEqual(data.levels[1]);
  });

  it('draws grass encounters by weight', () => {
    expect(rollGrassEncounter(outskirts, script(0.9))).toBeNull();
    expect(rollGrassEncounter(outskirts, script(0, 0))?.monster).toBe('giant_rat');
    expect(rollGrassEncounter(outskirts, script(0, 0.99))?.monster).toBe('goblin_scavenger');
  });
});

describe('classes', () => {
  const leveled = (): Session => {
    const s = createSession(data);
    grantXp(s, data, 150);
    return s;
  };
  const fighter = (id: string, enemy: Fighter, rng: Rng, hp?: number): Combat => {
    const s = leveled();
    chooseClass(s, data, id);
    const cls = data.classes[id];
    return new Combat(playerFighter(cls, gearOf(s, data), hp ?? s.hp), enemy, rng, classKit(cls, s.level));
  };
  const ability = (id: string) => Object.values(data.classes).flatMap((c) => c.abilities).find((a) => a.id === id)!;

  it.each([['warrior', 12, 16, 3], ['wizard', 7, 12, 3], ['cleric', 10, 13, 3]])('%s has the specified hit points, armor and main modifier', (id, hp, ac, mod) => {
    const cls = data.classes[id];
    expect(classMaxHp(cls)).toBe(hp);
    expect(armorClass(cls, Object.values(cls.equipment).map((i) => data.items[i]))).toBe(ac);
    expect(Math.max(...Object.values(cls.stats).map(abilityModifier))).toBe(mod);
    expect(cls.abilities.map((a) => a.level)).toEqual([1, 1, 2, 3, 4, 5]);
    expect(classKit(cls, 1).abilities).toHaveLength(2);
  });

  it('is chosen once, at level 1, and marks the next place', () => {
    expect(() => chooseClass(createSession(data), data, 'warrior')).toThrow();
    const s = leveled();
    expect(() => chooseClass(s, data, 'commoner')).toThrow();
    chooseClass(s, data, 'cleric');
    expect(s).toMatchObject({ classId: 'cleric', hp: 10, equipment: { weapon: 'mace', backpack: 'adventurers_satchel' }, inventory: { minor_healing_potion: 3 }, knownPlaces: ['village_outskirts', 'whispering_woods'] });
    expect(() => chooseClass(s, data, 'warrior')).toThrow();
  });

  it('Power Strike trades accuracy for a second die, then recharges for one turn', () => {
    // Attack rolls: 10 + 5 - 2 reaches 13. Then the goblin misses, and a plain attack misses.
    const c = fighter('warrior', { ...foe(), hp: 30 }, script(...FIRST, die(10, 20), die(4, 8), die(5, 6), PICK, die(1, 20), PICK, die(1, 20), PICK, die(1, 20)));
    c.start();
    const events = c.act({ type: 'ability', ability: ability('power_strike') });
    expect(find(events, 'attack')[0]).toMatchObject({ bonus: 3, total: 13, result: 'hit' });
    expect(find(events, 'damage')[0]).toMatchObject({ amount: 12, extra: { rolls: [5] } });
    expect(() => c.act({ type: 'ability', ability: ability('power_strike') })).toThrow();
    c.act({ type: 'attack' });
    expect(c.options()[0].ready).toBe(true);
  });

  it('Second Wind heals once and keeps the turn', () => {
    const c = fighter('warrior', foe(), script(...FIRST, die(6, 10)), 2);
    c.start();
    const events = c.act({ type: 'ability', ability: ability('second_wind') });
    expect(find(events, 'heal')[0]).toMatchObject({ amount: 7, hp: 9 });
    expect(find(events, 'attack')).toHaveLength(0);
    expect(c.phase).toBe('PLAYER_TURN');
    expect(c.options()[1]).toMatchObject({ ready: false, usesLeft: 0 });
  });

  it('Arcane Bolt ignores armor, uses weaknesses and recharges each element alone', () => {
    const c = fighter('wizard', { ...foe(), hp: 30 }, script(...FIRST, die(7, 20), die(4, 8), PICK, die(1, 20)));
    c.start();
    const events = c.act({ type: 'ability', ability: ability('arcane_bolt'), damageType: 'fire' });
    expect(find(events, 'attack')[0]).toMatchObject({ total: 12, ac: 12, result: 'hit', spell: true });
    expect(find(events, 'damage')[0]).toMatchObject({ multiplier: 1.5, amount: 10 });
    expect(c.options().map((o) => [o.damageType, o.ready])).toEqual([['fire', false], ['ice', true], ['lightning', true], [undefined, true]]);
  });

  it('Mage Armor lasts for the battle', () => {
    const c = fighter('wizard', foe(), script(...FIRST, PICK, die(9, 20)));
    c.start();
    const events = c.act({ type: 'ability', ability: ability('mage_armor') });
    expect(find(events, 'armor')[0].ac).toBe(15);
    expect(find(events, 'attack')[0]).toMatchObject({ total: 11, ac: 15, result: 'miss' });
  });

  it('Radiant Smite doubles against undead, and only once with a radiant weakness', () => {
    for (const weaknesses of [[], ['radiant']]) {
      const c = fighter('cleric', { ...foe(), type: 'undead', hp: 30, weaknesses }, script(...FIRST, die(10, 20), die(2, 6), PICK, die(1, 20)));
      c.start();
      expect(find(c.act({ type: 'ability', ability: ability('radiant_smite') }), 'damage')[0]).toMatchObject({ multiplier: 2, amount: 10 });
    }
  });

  it('Cure Wounds works twice per battle and spends the turn', () => {
    const c = fighter('cleric', foe(), script(...FIRST, die(2, 8), PICK, die(1, 20), die(1, 8), PICK, die(1, 20)), 1);
    c.start();
    expect(find(c.act({ type: 'ability', ability: ability('cure_wounds') }), 'heal')[0].amount).toBe(5);
    c.act({ type: 'ability', ability: ability('cure_wounds') });
    expect(c.options()[1]).toMatchObject({ usesLeft: 0, ready: false });
  });

  it('gives a commoner no abilities', () => {
    expect(new Combat(hero(), foe(), Math.random, classKit(commoner, 1)).options()).toEqual([]);
  });

  it('reveals weaknesses by hitting them, and all of them on defeat', () => {
    const s = createSession(data);
    const goblin = data.monsters.goblin_scavenger;
    expect(knownWeaknesses(s, goblin)).toEqual({ types: [], complete: false });
    s.foundWeaknesses.goblin_scavenger = ['fire'];
    expect(knownWeaknesses(s, goblin)).toEqual({ types: ['fire'], complete: false });
    s.beaten.push('goblin_scavenger');
    expect(knownWeaknesses(s, goblin)).toEqual({ types: ['radiant', 'fire'], complete: true });
  });
});

describe('world', () => {
  it('has ten biomes with shrines between them, starting from the village', () => {
    expect(data.places.filter((p) => !p.id.endsWith('_shrine'))).toHaveLength(10);
    expect(data.places[0].id).toBe('village_outskirts');
  });

  it('puts the elder where the player can talk to him', () => {
    const map = new GridMap(data.maps.oakhaven);
    const [elder] = map.def.npcs;
    expect(map.blocked(elder.x, elder.y)).toBe(false);
    expect(map.blocked(elder.x, elder.y + 1)).toBe(false);
    for (const id of ['aldous_call', 'aldous_gift', 'aldous_after', 'summons', ...Object.values(data.classes).filter((c) => c.role_key).map((c) => `aldous_${c.id}`)]) expect(data.dialogue[id]?.length, id).toBeGreaterThan(0);
  });
});
