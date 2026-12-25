import { describe, expect, it } from 'vitest';
import { capacity, collect, craft, craftBlock, discard, drink, lockedBy, slotsUsed } from '../../src/core/inventory';
import { chooseClass, createSession, currentMap, grantXp, maxHp, travel, type Session } from '../../src/core/session';
import { armorClass, Combat, monsterFighter, playerFighter } from '../../src/rules/combat';
import { Brew, HOLD_SECONDS, hitsToBreak, qualityOf, rollLoot, variant } from '../../src/rules/crafting';
import { seededRng } from '../../src/rules/dice';
import { GridMap } from '../../src/rules/world';
import { data } from './data';

const recipes = Object.values(data.recipes);
const potions = recipes.filter((r) => r.minigame_type === 'alchemy');
const minor = data.recipes.recipe_minor_healing_potion;

function hero(id = 'warrior'): Session {
  const s = createSession(data, seededRng(3));
  grantXp(s, data, 150);
  chooseClass(s, data, id);
  return s;
}

/** Plays a brew, choosing the pace in turns per second at every frame. */
function play(recipe: typeof minor, pace: (brew: Brew) => number, dt = 1 / 60, phase = 0): Brew {
  const brew = new Brew(recipe, phase);
  while (!brew.done) {
    brew.stir(pace(brew) * dt);
    brew.update(dt);
  }
  return brew;
}
/** Follows the zone without delay. */
const skilled = (b: Brew): number => Math.max(0, 0.9 + ((b.zone.from + b.zone.to) / 2 - b.temperature) * 6);
const PHASES = [0, 0.25, 0.5, 0.75];

describe('gathering', () => {
  it('refers only to known items, nodes and tiles', () => {
    const tables = [...Object.values(data.nodes).map((n) => n.loot), ...Object.values(data.monsters).map((m) => m.loot_table), ...Object.values(data.biomes).map((b) => b.grass_forage ?? [])];
    for (const l of tables.flat()) {
      expect(data.items, l.item_id).toHaveProperty(l.item_id);
      expect(l.min).toBeGreaterThan(0);
      expect(l.max).toBeGreaterThanOrEqual(l.min);
    }
    const legends = [...Object.values(data.maps).map((m) => m.legend), ...Object.values(data.biomes).flatMap((b) => (b.generator ? [b.generator.legend] : []))];
    for (const legend of legends) for (const tile of Object.values(legend).filter((t) => t.node)) {
      expect(data.nodes).toHaveProperty(tile.node!);
      expect(legend[tile.leaves!]).toMatchObject({ tile: 'grass' });
      expect(legend[tile.leaves!].blocked ?? false).toBe(false);
      // What needs blows must stand in the way, or the hero would walk over it.
      if (data.nodes[tile.node!].toughness) expect(tile.blocked).toBe(true);
    }
  });

  it('offers in the open biomes everything the recipes need', () => {
    const s = hero();
    const found = new Set<string>();
    const visit = (map = currentMap(s, data)) => {
      const grid = new GridMap(map);
      map.rows.forEach((row, y) => [...row].forEach((_, x) => {
        const node = grid.nodeAt(x, y);
        if (node) for (const l of data.nodes[node].loot) found.add(l.item_id);
      }));
    };
    visit();
    travel(s, data, 'whispering_woods');
    visit();
    travel(s, data, 'sunlit_meadows');
    visit();
    for (const m of Object.values(data.monsters)) for (const l of m.loot_table) found.add(l.item_id);
    for (const i of recipes.flatMap((r) => r.ingredients)) expect(found, i.item_id).toContain(i.item_id);
  });

  it('takes fewer blows from strong arms, and never none', () => {
    expect([-1, 0, 1, 3, 9].map((mod) => hitsToBreak(4, mod))).toEqual([4, 4, 2, 1, 1]);
  });

  it('empties a node until the next visit', () => {
    const s = hero();
    const [y, x] = ((rows) => { const r = rows.findIndex((row) => row.includes('h')); return [r, rows[r].indexOf('h')]; })(currentMap(s, data).rows);
    s.gathered.push(`${x},${y}`);
    expect(new GridMap(currentMap(s, data)).nodeAt(x, y)).toBeUndefined();
    expect(data.maps.oakhaven.rows[y][x]).toBe('h');
    travel(s, data, 'village_outskirts');
    expect(new GridMap(currentMap(s, data)).nodeAt(x, y)).toBe('red_flower');
  });

  it('leaves behind what does not fit, but always takes coins', () => {
    const s = hero();
    s.inventory = { iron_ore: capacity(s, data) * 10 - 10, red_herb: 9 };
    s.coins = 0;
    const drops = [{ item: 'red_herb', qty: 1 }, { item: 'flint', qty: 1 }, { item: 'gold_coin', qty: 3 }];
    expect(collect(s, data, drops)).toEqual({ taken: [drops[0], drops[2]], left: [drops[1]] });
    expect(s).toMatchObject({ coins: 3, inventory: { red_herb: 10 } });
    expect(s.inventory.flint ?? 0).toBe(0);
    discard(s, data.items.red_herb);
    expect(slotsUsed(s, data)).toBe(capacity(s, data) - 1);
  });

  it('rolls quantities within the table', () => {
    const rng = seededRng(4);
    const rolls = Array.from({ length: 300 }, () => rollLoot(data.monsters.wolf.loot_table, rng)).flat().filter((d) => d.item === 'wolf_pelt');
    expect([...new Set(rolls.map((d) => d.qty))].sort()).toEqual([1, 2]);
    expect(rolls.length / 300).toBeCloseTo(0.8, 1);
  });
});

describe('potion minigame', () => {
  it('rewards who follows the zone, at every difficulty and frame rate', () => {
    for (const r of potions) for (const phase of PHASES) for (const dt of [1 / 120, 1 / 60, 1 / 30]) {
      const brew = play(r, skilled, dt, phase);
      expect(brew.held).toBe(HOLD_SECONDS);
      expect(brew.ruined).toBe(false);
      expect(qualityOf(brew.score), `${r.id} ${phase} ${dt}`).toBe('masterwork');
    }
  });

  it('can give a good potion with the button alone', () => {
    for (const r of potions) for (const phase of PHASES) {
      let wait = 0;
      // At most six presses per second.
      const brew = play(r, (b) => (wait-- <= 0 && b.temperature < (b.zone.from + b.zone.to) / 2 ? ((wait = 9), 0.2 * 60) : 0), 1 / 60, phase);
      expect(qualityOf(brew.score), `${r.id} ${phase}`).not.toBe('flawed');
    }
  });

  it('keeps the zone still for minor items and moves it for major ones, with the same width', () => {
    const { recipe_greater_healing_potion: major } = data.recipes;
    const zones = (r: typeof minor) => {
      const seen: { from: number; to: number }[] = [];
      play(r, (b) => (seen.push(b.zone), skilled(b)));
      return seen;
    };
    const [still, moving] = [zones(minor), zones(major)];
    expect(new Set(still.map((z) => z.from)).size).toBe(1);
    expect(Math.max(...moving.map((z) => z.from)) - Math.min(...moving.map((z) => z.from))).toBeGreaterThan(0.2);
    for (const z of moving) expect(z.to - z.from).toBeCloseTo(still[0].to - still[0].from);
  });

  it('rewards the right steady pace on a still zone, and no other', () => {
    expect(qualityOf(play(minor, () => 0.93).score)).toBe('masterwork');
    for (const pace of [0.7, 1.2]) expect(play(minor, () => pace).ruined, String(pace)).toBe(true);
  });

  it('never rewards a steady pace on a moving zone', () => {
    for (const r of potions.filter((x) => x.tier !== 'minor')) for (const phase of PHASES) for (const pace of [0.8, 0.9, 1, 1.1]) {
      const brew = play(r, () => pace, 1 / 60, phase);
      expect(brew.ruined || qualityOf(brew.score) === 'flawed', `${r.id} ${phase} ${pace}`).toBe(true);
    }
  });

  it('is ruined by idle and by frantic hands', () => {
    for (const r of potions) for (const phase of PHASES) {
      const raw = play(r, () => 0, 1 / 60, phase);
      expect(raw).toMatchObject({ ruined: true, burn: 0, timeLeft: 0 });
      const burnt = play(r, () => 4, 1 / 60, phase);
      expect(burnt).toMatchObject({ ruined: true, burn: 1 });
      expect(burnt.timeLeft).toBeGreaterThan(5);
    }
  });

  it('gets worse with every second out of the zone', () => {
    const scores = [0, 0.7, 2].map((pause) => {
      let rest = pause;
      return play(minor, (b) => (b.held > 2 && (rest -= 1 / 60) > 0 ? 0 : skilled(b))).score;
    });
    expect(scores[0]).toBeGreaterThan(scores[1]);
    expect(scores[1]).toBeGreaterThan(scores[2]);
    expect(qualityOf(scores[2])).toBe('flawed');
  });
});

describe('tiers', () => {
  it('open with the graveyard and the frozen pass', () => {
    const open = (...done: string[]) => {
      const s = hero();
      s.completedBiomes = done;
      return new Set(recipes.filter((r) => !lockedBy(s, data, r)).map((r) => r.tier));
    };
    expect(open('whispering_woods', 'mire_of_sighs')).toEqual(new Set(['minor']));
    expect(open('cursed_graveyard')).toEqual(new Set(['minor', 'major']));
    expect(open('cursed_graveyard', 'frostpeak_pass')).toEqual(new Set(['minor', 'major', 'epic']));
  });

  it('refuse a locked recipe even with the materials', () => {
    const s = hero();
    const { recipe_warding_ring: r } = data.recipes;
    s.inventory = Object.fromEntries(r.ingredients.map((i) => [i.item_id, i.qty]));
    expect(craftBlock(s, data, r)).toBe('locked');
    expect(() => craft(s, data, r, 90)).toThrow();
    s.completedBiomes = ['cursed_graveyard'];
    expect(craftBlock(s, data, r)).toBeNull();
  });
});

describe('quality', () => {
  it('follows the score', () => {
    expect([0, 49, 50, 84, 85, 100].map(qualityOf)).toEqual(['flawed', 'flawed', 'standard', 'standard', 'masterwork', 'masterwork']);
  });

  it('spends the ingredients and gives one item of the right quality', () => {
    for (const [score, id] of [[10, 'minor_healing_potion@flawed'], [60, 'minor_healing_potion'], [90, 'minor_healing_potion@masterwork']] as const) {
      const s = hero();
      s.inventory = { red_herb: 2, pure_water: 1 };
      expect(craft(s, data, minor, score).id).toBe(id);
      expect(Object.fromEntries(Object.entries(s.inventory).filter(([, n]) => n))).toEqual({ red_herb: 1, [id]: 1 });
      expect(craftBlock(s, data, minor)).toBe('missing');
    }
  });

  it('refuses to start when the result would not fit', () => {
    const s = hero();
    s.inventory = { iron_ore: (capacity(s, data) - 2) * 10, red_herb: 2, pure_water: 2 };
    expect(craftBlock(s, data, minor)).toBe('full');
    s.inventory.red_herb = 1;
    expect(craftBlock(s, data, minor)).toBeNull();
  });

  it('changes the healing by a quarter, in the bag and in a fight', () => {
    const s = hero();
    const gained = (id: string) => {
      s.rng = seededRng(8);
      s.inventory = { [id]: 1 };
      s.hp = 1;
      return drink(s, data, data.items[id]);
    };
    const standard = gained('minor_healing_potion');
    expect(standard).toBeLessThan(maxHp(s, data) - 1);
    expect(gained('minor_healing_potion@flawed')).toBe(Math.round(standard * 0.75));
    expect(gained('minor_healing_potion@masterwork')).toBe(Math.round(standard * 1.25));

    const hurt = playerFighter(data.classes.warrior, [data.items.longsword], 1);
    hurt.maxHp = 100;
    const fight = new Combat(hurt, monsterFighter(data.monsters.wolf, { hp_factor: 1, exhaustion: 0, ac_modifier: 0 }), seededRng(2));
    fight.start();
    const events = fight.act({ type: 'item', item: data.items['minor_healing_potion@masterwork'] });
    const heal = events.find((e) => e.type === 'heal')!;
    expect(heal.amount).toBe(Math.round(heal.roll!.total * 1.25));
  });

  it('moves armor, attack and damage by one point', () => {
    const { chain_mail: mail, longsword, minor_healing_potion: potion } = data.items;
    const ac = (item: typeof mail) => armorClass(data.classes.warrior, [item]);
    expect(ac(variant(mail, 'masterwork')) - ac(mail)).toBe(1);
    expect(ac(variant(mail, 'flawed')) - ac(mail)).toBe(-1);
    const attack = (item: typeof mail) => playerFighter(data.classes.warrior, [item], 10).attacks[0];
    const plain = attack(longsword);
    expect(attack(variant(longsword, 'masterwork'))).toMatchObject({ toHit: plain.toHit + 1, bonus: plain.bonus + 1 });
    expect(attack(variant(longsword, 'flawed'))).toMatchObject({ toHit: plain.toHit - 1, bonus: plain.bonus - 1 });
    expect(variant(potion, 'masterwork').price).toBeGreaterThan(potion.price!);
  });
});
