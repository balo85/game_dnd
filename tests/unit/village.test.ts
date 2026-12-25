import { describe, expect, it } from 'vitest';
import { BASE_SLOTS, buy, buyPrice, capacity, drink, equip, sell, sellPrice, slotsUsed, suits, unequip } from '../../src/core/inventory';
import { biomeNow, chooseClass, createSession, currentMap, gearOf, grantXp, maxHp, respawn, rest, travel, type Session } from '../../src/core/session';
import { armorClass } from '../../src/rules/combat';
import { rollLoot } from '../../src/rules/crafting';
import { seededRng } from '../../src/rules/dice';
import { GridMap, STEP } from '../../src/rules/world';
import { data } from './data';

const { items } = data;
function hero(id = 'warrior', coins = 1000): Session {
  const s = createSession(data, seededRng(3));
  grantXp(s, data, 150);
  chooseClass(s, data, id);
  s.coins = coins;
  return s;
}
const merchant = data.maps.oakhaven.npcs.find((n) => n.service === 'shop')!;

describe('bag', () => {
  it('counts stacks, not pieces, and leaves worn gear out', () => {
    const s = hero();
    s.inventory = { minor_healing_potion: 11, dagger: 2 };
    expect(slotsUsed(s, data)).toBe(4);
    expect(capacity(s, data)).toBe(BASE_SLOTS + 6);
    expect(capacity(createSession(data), data)).toBe(16);
    s.inventory = { red_herb: 14 };
    expect(slotsUsed(s, data)).toBe(2);
  });

  it('refuses what does not fit, and changes nothing', () => {
    const s = hero();
    s.inventory = { dagger: 22 };
    const bag = s.inventory;
    expect(buy(s, data, items.dagger)).toBe('full');
    expect(unequip(s, data, 'chest')).toBe('full');
    // Without the satchel there would be 23 things for 16 slots.
    expect(unequip(s, data, 'backpack')).toBe('full');
    expect(s).toMatchObject({ coins: 1000, inventory: { dagger: 22 }, equipment: { chest: 'chain_mail', backpack: 'adventurers_satchel' } });
    expect(s.inventory).toBe(bag);
  });

  it('wears one backpack at a time, and a bigger one adds room', () => {
    const s = hero();
    s.inventory = { dagger: 21, adventurers_pack: 1 };
    expect(equip(s, data, items.adventurers_pack)).toBeNull();
    expect(s.equipment.backpack).toBe('adventurers_pack');
    expect(s.inventory).toEqual({ dagger: 21, adventurers_satchel: 1 });
    expect(capacity(s, data)).toBe(BASE_SLOTS + 12);
    s.inventory.dagger = 24;
    expect(equip(s, data, items.adventurers_satchel)).toBe('full');
  });

  it('swaps gear, updates armor class and always keeps a weapon', () => {
    const s = hero();
    buy(s, data, items.splint);
    expect(equip(s, data, items.splint)).toBeNull();
    expect(armorClass(data.classes.warrior, gearOf(s, data))).toBe(17);
    expect(s.inventory.chain_mail).toBe(1);
    expect(unequip(s, data, 'weapon')).toBe('weapon');
    const wizard = hero('wizard');
    wizard.inventory.splint = 1;
    expect(equip(wizard, data, items.splint)).toBe('unsuited');
  });

  it('drinks potions only when hurt, up to the maximum', () => {
    const s = hero();
    s.inventory.greater_healing_potion = 2;
    expect(drink(s, data, items.greater_healing_potion)).toBe(0);
    s.hp = maxHp(s, data) - 3;
    expect(drink(s, data, items.greater_healing_potion)).toBe(3);
    expect(s.inventory.greater_healing_potion).toBe(1);
  });
});

describe('merchant', () => {
  it('sells for coins and buys back at half price', () => {
    const s = hero('warrior', 45);
    expect(buy(s, data, items.splint)).toBeNull();
    expect(s.coins).toBe(5);
    expect(buy(s, data, items.splint)).toBe('poor');
    sell(s, data, items.splint);
    expect(s.coins).toBe(25);
    expect(s.inventory.splint).toBeUndefined();
    expect(() => sell(s, data, items.splint)).toThrow();
  });

  it('gives better prices to a charismatic hero, never a profit', () => {
    const [warrior, cleric] = [hero(), hero('cleric')];
    expect(buyPrice(cleric, data, items.greater_healing_potion)).toBe(38);
    expect(sellPrice(cleric, data, items.greater_healing_potion)).toBe(21);
    for (const s of [warrior, cleric]) for (const i of Object.values(items)) if (i.price) expect(sellPrice(s, data, i)!, i.id).toBeLessThanOrEqual(buyPrice(s, data, i));
    expect(sellPrice(warrior, data, items.sunwood_emblem)).toBeNull();
  });

  it('stocks known goods with a price, and something for every class', () => {
    for (const id of merchant.stock!) expect(items[id]?.price, id).toBeGreaterThan(0);
    for (const id of ['warrior', 'wizard', 'cleric']) {
      const s = hero(id);
      const kinds = new Set(merchant.stock!.map((i) => items[i]).filter((i) => suits(s, i)).map((i) => i.type));
      for (const kind of ['consumable', 'weapon', 'armor', 'backpack']) expect(kinds, id).toContain(kind);
    }
  });

  it('gets its coins from the monsters', () => {
    const rng = seededRng(5);
    for (const m of Object.values(data.monsters)) {
      const coins = m.loot_table.find((l) => l.item_id === 'gold_coin');
      // Beasts with a hide leave that instead.
      if (!coins) {
        expect(m.loot_table.length, m.id).toBeGreaterThan(0);
        continue;
      }
      const rolls = Array.from({ length: 400 }, () => rollLoot(m.loot_table, rng).find((d) => d.item === 'gold_coin')?.qty ?? 0);
      const { min, max } = coins;
      expect([...new Set(rolls)].filter((n) => n && (n < min || n > max)), m.id).toEqual([]);
      expect(rolls).toContain(max);
    }
  });
});

describe('village after the class choice', () => {
  it('puts the fires out, sends the monsters away and opens the services', () => {
    const before = currentMap(createSession(data), data);
    expect(before.spawns.length).toBeGreaterThan(0);
    expect(before.npcs.map((n) => n.id)).toEqual(['elder_aldous']);
    const s = hero();
    const after = currentMap(s, data);
    expect(after.spawns).toEqual([]);
    expect(after.objects.some((o) => o.key.startsWith('flame'))).toBe(false);
    expect(after.npcs.map((n) => n.service)).toEqual([undefined, 'shop', 'inn', 'craft', 'craft', 'craft', 'craft']);
    expect(after.npcs.flatMap((n) => n.trade ?? [])).toEqual(['alchemy', 'tailoring', 'forging', 'enchanting']);
    expect(biomeNow(s, data).bgm).toBe('village');
    const map = new GridMap(after);
    // Villagers never close a way: every tile open without them can still be reached around them.
    const closed = new Set(after.npcs.map((n) => `${n.x},${n.y}`));
    const flood = (walls: Set<string>): Set<string> => {
      const seen = new Set([`${after.start.x},${after.start.y}`]);
      for (const at of seen) {
        const [x, y] = at.split(',').map(Number);
        for (const [dx, dy] of Object.values(STEP)) if (!map.blocked(x + dx, y + dy) && !walls.has(`${x + dx},${y + dy}`)) seen.add(`${x + dx},${y + dy}`);
      }
      return seen;
    };
    expect(flood(closed).size).toBe(flood(new Set()).size - closed.size);
    for (const n of after.npcs) expect(flood(closed), n.id).toContain(`${n.x},${n.y + 1}`);
  });

  it('wakes a defeated hero at the inn, or at the last shrine entered', () => {
    const { inn } = data.maps.oakhaven;
    const s = hero();
    travel(s, data, 'whispering_woods');
    respawn(s, data);
    expect(s.position).toEqual({ biome: 'village_outskirts', ...inn });
    travel(s, data, 'dawn_shrine');
    travel(s, data, 'sunlit_meadows');
    respawn(s, data);
    expect(s.position.biome).toBe('dawn_shrine');
    travel(s, data, 'village_outskirts');
    s.hp = 1;
    rest(s, data);
    expect(s).toMatchObject({ hp: maxHp(s, data), lastSafeHub: { biome: 'village_outskirts', ...inn } });
    expect(currentMap(s, data).npcs.find((n) => n.service === 'inn')).toMatchObject({ x: inn!.x, y: inn!.y - 1 });
  });
});
