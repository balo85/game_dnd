import { describe, expect, it } from 'vitest';
import { buy, equip, payDeath, sell, suits, unequip } from '../../src/core/inventory';
import { readSave, SAVE_VERSION, sessionText } from '../../src/core/save-file';
import { completeBiome, createSession, currentMap, gearOf, resourceShare, respawn, travel, type Session } from '../../src/core/session';
import { classKit, Combat, HEALTHY, monsterFighter, playerFighter } from '../../src/rules/combat';
import { seededRng } from '../../src/rules/dice';
import { GridMap, pickWeighted } from '../../src/rules/world';
import { data } from './data';
import { heroAt, winFight } from './journey';

const CLASSES = ['warrior', 'wizard', 'cleric'];
const wild = Object.values(data.biomes).filter((b) => b.level);

/** SRD 5.2.1, "Combat Encounter Difficulty": XP budget for each character, by level. The game has one character. */
const BUDGET: Record<number, { medium: number; hard: number }> = {
  1: { medium: 75, hard: 100 }, 2: { medium: 150, hard: 200 }, 3: { medium: 225, hard: 400 }, 4: { medium: 375, hard: 500 },
  5: { medium: 750, hard: 1100 }, 6: { medium: 1000, hard: 1400 }, 7: { medium: 1300, hard: 1700 }, 8: { medium: 1700, hard: 2100 },
};
const pools = (b: (typeof wild)[number]) => [b.generator!.spawn_pool, b.grass_encounters!.pool];
const averageXp = (pool: { monster: string; weight: number }[]): number =>
  pool.reduce((sum, m) => sum + m.weight * data.monsters[m.monster].xp_reward, 0) / pool.reduce((sum, m) => sum + m.weight, 0);

describe('budget of a fight for one hero', () => {
  it.each(wild.map((b) => [b.id, b] as const))('is respected in %s', (_id, b) => {
    const { medium, hard } = BUDGET[b.level!];
    for (const pool of pools(b)) {
      for (const m of pool) expect(data.monsters[m.monster].xp_reward, m.monster).toBeLessThanOrEqual(hard);
      expect(averageXp(pool)).toBeLessThanOrEqual(medium);
    }
    if (b.boss) expect(data.monsters[b.boss].xp_reward).toBeLessThanOrEqual(hard);
  });

  it('takes the hero to each biome at its level without farming', () => {
    let xp = data.levels[1];
    for (const b of wild) {
      expect(xp, b.id).toBeGreaterThanOrEqual(data.levels[b.level!]);
      // Every monster in sight, and a couple more hidden in the grass.
      xp += (b.generator!.monsters + 2) * averageXp(b.generator!.spawn_pool);
    }
  });
});

describe.each(wild.map((b) => [b.id, b] as const))('a lone hero in %s', (_id, b) => {
  it.each(CLASSES)('wins often enough as a %s, with starting gear and a few potions', (cls) => {
    const rng = seededRng(7), runs = 600, level = b.level!;
    const share = (test: () => boolean) => Array.from({ length: runs }, test).filter(Boolean).length / runs;
    const hero = (): Session => {
      const s = heroAt(rng, cls, level);
      Object.assign(s.inventory, level < 3 ? { minor_healing_potion: 3 } : { minor_healing_potion: 3, greater_healing_potion: level < 6 ? 1 : 2, antidote: 1 });
      return s;
    };
    const next = () => pickWeighted(b.generator!.spawn_pool, rng).monster;
    expect(share(() => winFight(hero(), next(), rng))).toBeGreaterThan(0.85);
    expect(share(() => { const s = hero(); return [1, 2, 3].every(() => winFight(s, next(), rng)); })).toBeGreaterThan(0.55);
    if (b.boss) expect(share(() => {
      const s = hero();
      Object.assign(s.equipment, { warrior: { weapon: 'greatsword', chest: 'splint' }, wizard: { chest: 'apprentice_robe' }, cleric: { chest: 'half_plate' } }[cls]);
      s.inventory.greater_healing_potion = 4;
      return winFight(s, b.boss!, rng);
    })).toBeGreaterThan(0.5);
  });
});

describe('class limits', () => {
  it('name real classes on every weapon and piece of armor', () => {
    for (const i of Object.values(data.items)) {
      if (['weapon', 'armor', 'focus'].includes(i.type)) expect(i.classes?.length, i.id).toBeGreaterThan(0);
      for (const c of i.classes ?? []) expect(data.classes, i.id).toHaveProperty(c);
    }
    for (const c of Object.values(data.classes)) for (const id of Object.values(c.equipment)) expect(data.items[id].classes ?? [c.id], id).toContain(c.id);
  });

  it.each(CLASSES)('leave a %s several weapons and armors, some of them its own', (cls) => {
    const s = heroAt(seededRng(1), cls, 1);
    const gear = Object.values(data.items).filter((i) => !i.quality && suits(s, i));
    for (const slot of ['weapon', 'chest']) expect(gear.filter((i) => i.slot === slot).length, slot).toBeGreaterThanOrEqual(3);
    expect(gear.some((i) => i.classes?.length === 1)).toBe(true);
    // Something in every tier, and something minor in every shop.
    const made = (trade: string[], tier: string) => Object.values(data.recipes).some((r) => trade.includes(r.minigame_type) && r.tier === tier && suits(s, data.items[r.result_item_id]));
    const trades = ['tailoring', 'forging', 'enchanting'];
    for (const tier of ['minor', 'major', 'epic']) expect(made(trades, tier), tier).toBe(true);
    for (const trade of trades) expect(made([trade], 'minor'), trade).toBe(true);
  });
});

describe('things to use in a fight', () => {
  const fight = (use: string) => {
    const cls = data.classes.warrior, s = heroAt(seededRng(1), 'warrior', 5);
    const troll = { ...data.monsters.cave_troll, stats: { ...data.monsters.cave_troll.stats, hp: 900 } };
    const c = new Combat({ ...playerFighter(cls, gearOf(s, data), 900, 5), maxHp: 900 }, monsterFighter(troll, HEALTHY), seededRng(4), classKit(cls, 5));
    c.start();
    const ac = c.player.ac;
    return { c, ac, events: c.act({ type: 'item', item: data.items[use] }) };
  };
  const bonus = (c: Combat) => { const e = c.act({ type: 'attack' }).find((x) => x.type === 'attack')!; return e.type === 'attack' ? e.bonus : NaN; };

  it('a flask always hurts, and a masterwork hurts more', () => {
    const { events } = fight('fire_flask');
    expect(events.find((e) => e.type === 'damage' && e.target === 'enemy')).toMatchObject({ damageType: 'fire', multiplier: 1.5 });
    expect(data.items['fire_flask@masterwork'].throw!.dice).toBe('2d6+2');
    expect(data.items['fire_flask@flawed'].throw!.dice).toBe('2d6-2');
  });

  it('a draught helps for its turns and then ends', () => {
    const { c, ac } = fight('bark_draught');
    expect(c.player.ac).toBe(ac + 2);
    for (let i = 0; i < 3; i++) c.act({ type: 'attack' });
    expect(c.player.ac).toBe(ac);
    const plain = bonus(fight('antidote').c);
    expect(bonus(fight('giants_elixir').c)).toBe(plain + 3);
  });

  it('a war rune helps the blows', () => {
    const { warrior } = data.classes, { longsword, war_rune: rune } = data.items;
    const [bare, helped] = [[longsword], [longsword, rune]].map((g) => playerFighter(warrior, g, 10).attacks[0]);
    expect(helped).toMatchObject({ toHit: bare.toHit + 1, bonus: bare.bonus + 1 });
  });
});

describe('the tribute to Death', () => {
  it('is 60% of the pieces in the bag, and never what is worn, coins or key items', () => {
    const s = heroAt(seededRng(4), 'warrior', 2);
    s.inventory = { red_herb: 14, minor_healing_potion: 5, dagger: 1 };
    s.coins = 33;
    s.questItems = ['sunwood_emblem'];
    const worn = { ...s.equipment };
    const taken = payDeath(s);
    const count = (list: number[]) => list.reduce((a, b) => a + b, 0);
    expect(count(taken.map((d) => d.qty))).toBe(12);
    expect(count(Object.values(s.inventory))).toBe(8);
    expect(s).toMatchObject({ equipment: worn, coins: 33, questItems: ['sunwood_emblem'] });
  });

  it('picks single pieces, so a stack is thinned instead of lost whole', () => {
    const left = Array.from({ length: 200 }, (_, seed) => {
      const s = heroAt(seededRng(seed), 'warrior', 2);
      s.inventory = { red_herb: 10, pure_water: 10 };
      payDeath(s);
      return s.inventory.red_herb ?? 0;
    });
    expect(new Set(left).size).toBeGreaterThan(4);
    expect(left.reduce((a, b) => a + b, 0) / left.length).toBeCloseTo(4, 0);
  });

  it('takes nothing from an empty bag, nor a single thing', () => {
    const s = createSession(data, seededRng(1));
    s.inventory = {};
    expect(payDeath(s)).toEqual([]);
    s.inventory = { dagger: 1 };
    expect(payDeath(s)).toEqual([]);
  });
});

describe('fading resources', () => {
  const nodes = (s: Session): number => {
    const map = new GridMap(currentMap(s, data));
    return map.def.rows.reduce((sum, row, y) => sum + [...row].filter((_, x) => map.nodeAt(x, y)).length, 0);
  };
  const monsters = (s: Session): number => currentMap(s, data).spawns.length;

  it('keep a biome full until its key item is brought out', () => {
    const s = heroAt(seededRng(6), 'warrior', 1);
    for (let i = 0; i < 3; i++) {
      travel(s, data, 'whispering_woods');
      expect([monsters(s), resourceShare(s)]).toEqual([10, 1]);
      if (i % 2) respawn(s, data);
      else travel(s, data, 'village_outskirts');
    }
    // Falling with the item in hand is not leaving with it.
    travel(s, data, 'whispering_woods');
    s.questItems.push('sunwood_emblem');
    respawn(s, data);
    travel(s, data, 'whispering_woods');
    expect(monsters(s)).toBe(10);
  });

  it('take a fifth of the first number away at every return, down to nothing', () => {
    const s = heroAt(seededRng(6), 'warrior', 1);
    travel(s, data, 'whispering_woods');
    const full = nodes(s);
    s.questItems.push('sunwood_emblem');
    completeBiome(s, data);
    const seen = Array.from({ length: 6 }, () => {
      travel(s, data, 'dawn_shrine');
      travel(s, data, 'whispering_woods');
      return [monsters(s), Math.abs(nodes(s) - full * resourceShare(s)) < 3];
    });
    expect(seen).toEqual([8, 6, 4, 2, 0, 0].map((n) => [n, true]));
    expect(nodes(s)).toBe(0);
    // The road stays open on an empty map.
    expect(currentMap(s, data).exits.length).toBe(2);
  });

  it('never touch the village, however often the hero comes back or falls', () => {
    const s = heroAt(seededRng(6), 'warrior', 1);
    const full = nodes(s);
    expect(full).toBeGreaterThan(0);
    for (let i = 0; i < 7; i++) {
      travel(s, data, 'whispering_woods');
      if (i % 2) respawn(s, data);
      else travel(s, data, 'village_outskirts');
      expect([s.position.biome, nodes(s), resourceShare(s)]).toEqual(['village_outskirts', full, 1]);
    }
  });

  it('are kept in a saved game, and loading does not count as an entry', () => {
    const s = heroAt(seededRng(6), 'warrior', 1);
    travel(s, data, 'whispering_woods');
    s.questItems.push('sunwood_emblem');
    completeBiome(s, data);
    travel(s, data, 'dawn_shrine');
    travel(s, data, 'whispering_woods');
    const load = (state: object) => readSave(JSON.stringify({ session: state }), SAVE_VERSION, data)!.session;
    const state = JSON.parse(sessionText(s));
    expect([monsters(load(state)), resourceShare(load(state))]).toEqual([8, 0.8]);
    // A game saved before the count existed starts it at the next entry.
    const { returns: _, ...old } = state;
    const loaded = load(old);
    expect(resourceShare(loaded)).toBe(1);
    travel(loaded, data, 'dawn_shrine');
    travel(loaded, data, 'whispering_woods');
    expect(monsters(loaded)).toBe(8);
  });
});

describe('rare goods', () => {
  const { stock } = Object.values(data.maps.oakhaven.npcs).find((n) => n.service === 'shop')!;
  const rare = Object.values(data.items).filter((i) => i.rarity);

  it('come only from the merchant, and have something for every class', () => {
    const made = Object.values(data.recipes).map((r) => r.result_item_id);
    const dropped = Object.values(data.monsters).flatMap((m) => m.loot_table.map((d) => d.item_id));
    for (const i of rare) {
      expect(stock, i.id).toContain(i.id);
      expect([...made, ...dropped], i.id).not.toContain(i.id);
    }
    for (const cls of CLASSES) for (const rarity of ['rare', 'unique'])
      expect(rare.filter((i) => i.rarity === rarity && suits(heroAt(seededRng(1), cls, 1), i)).length, `${cls} ${rarity}`).toBeGreaterThanOrEqual(2);
  });

  it('a unique piece is sold once, and comes back when the hero loses it', () => {
    const s = heroAt(seededRng(1), 'warrior', 1);
    const { fate_coin: coin, steel_helm: helm } = data.items;
    s.coins = 5000;
    expect([buy(s, data, helm), buy(s, data, helm), buy(s, data, coin), buy(s, data, coin)]).toEqual([null, null, null, 'owned']);
    equip(s, data, coin);
    expect(buy(s, data, coin)).toBe('owned');
    unequip(s, data, 'ring');
    sell(s, data, coin);
    expect(buy(s, data, coin)).toBeNull();
  });
});
