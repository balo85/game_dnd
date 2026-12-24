import { describe, expect, it } from 'vitest';
import { chooseClass, completeBiome, createSession, currentMap, exitLocked, gearOf, grantXp, neighbour, respawn, travel, type Session } from '../../src/core/session';
import { classKit, Combat, HEALTHY, monsterFighter, playerFighter } from '../../src/rules/combat';
import type { MapDef } from '../../src/rules/data';
import { seededRng } from '../../src/rules/dice';
import { BOSS_SPAWN, generateMap } from '../../src/rules/generate';
import { GridMap, pickWeighted, STEP } from '../../src/rules/world';
import { data } from './data';

const woods = data.biomes.whispering_woods;
const SEEDS = 400;

function reachable(def: MapDef, avoid: (x: number, y: number) => boolean = () => false): Set<string> {
  const map = new GridMap(def);
  const queue = [[def.start.x, def.start.y]];
  const seen = new Set([queue[0].join()]);
  for (const [x, y] of queue) for (const [dx, dy] of Object.values(STEP)) {
    const next = [x + dx, y + dy];
    if (map.blocked(next[0], next[1]) || seen.has(next.join()) || avoid(next[0], next[1])) continue;
    seen.add(next.join());
    queue.push(next);
  }
  return seen;
}
const hero = (rng = seededRng(1), id = 'warrior'): Session => {
  const s = createSession(data, rng);
  grantXp(s, data, 150);
  chooseClass(s, data, id);
  return s;
};

describe.each(Object.values(data.biomes).filter((b) => b.generator).map((b) => [b.id, b] as const))('%s generator', (_id, { generator, quest_item, boss }) => {
  const def0 = generator!;
  it(`joins entrance, goal and exits on ${SEEDS} random maps`, () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const def = generateMap(def0, seededRng(seed), { questItem: boss ? null : quest_item, boss });
      const map = new GridMap(def);
      const seen = reachable(def);
      const item = def.quest_item;
      expect(Boolean(item)).toBe(!boss);
      for (const p of [def.end, ...(item ? [item] : []), ...def.exits, ...def.spawns]) expect(seen.has(`${p.x},${p.y}`), `seed ${seed}: ${p.x},${p.y}`).toBe(true);
      for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
        if (!map.blocked(x, y)) expect(seen.has(`${x},${y}`), `seed ${seed}: ${x},${y}`).toBe(true);
        const border = x === 0 || y === 0 || x === map.width - 1 || y === map.height - 1;
        if (border) expect(map.blocked(x, y), `seed ${seed}: ${x},${y}`).toBe(!map.exitAt(x, y));
      }
      expect(def.rows.map((r) => r.length)).toEqual(Array(def0.height).fill(def0.width));
      expect(def.spawns).toHaveLength(def0.monsters + (boss ? 1 : 0));
      expect(def.spawns.filter((s) => s.weakened)).toHaveLength(def0.spawn_pool.some((m) => m.weakened) ? def.spawns.length / 2 : 0);
      for (const s of def.spawns) expect(Math.abs(s.x - def.start.x) + Math.abs(s.y - def.start.y)).toBeGreaterThan(4);
      // A boss waits at the end of the trail, in front of its throne, and no road leaves the map.
      if (boss) expect(def.spawns.find((s) => s.id === BOSS_SPAWN)).toMatchObject({ monster: boss, x: def.end.x, y: def.end.y });
      expect(def.exits.some((e) => e.to === 'next')).toBe(!boss);
      if (!item) continue;
      // The exit can be reached without stepping on the item, so finding it takes a detour.
      expect(reachable(def, (x, y) => x === item.x && y === item.y).has(`${def.end.x},${def.end.y}`)).toBe(true);
      expect(map.cell(item.x, item.y)!.tile).toBe('grass');
    }
  });

  it('repeats a map for a seed and changes it for another', () => {
    const rows = (seed: number) => generateMap(def0, seededRng(seed)).rows.join();
    expect(rows(5)).toBe(rows(5));
    expect(new Set(Array.from({ length: 50 }, (_, i) => rows(i))).size).toBe(50);
  });
});

describe('forest monsters', () => {
  it('meets as many weakened monsters as healthy ones in the grass', () => {
    const weight = (weak: boolean) => woods.grass_encounters!.pool.filter((p) => Boolean(p.weakened) === weak).reduce((n, p) => n + p.weight, 0);
    expect(weight(true)).toBe(weight(false));
  });
});

describe('journey', () => {
  it('opens the village gate only to a hero with a class', () => {
    const [exit] = data.maps.oakhaven.exits;
    const closed = createSession(data);
    expect(new GridMap(currentMap(closed, data)).blocked(exit.x, exit.y)).toBe(true);
    expect(reachable(currentMap(hero(), data)).has(`${exit.x},${exit.y}`)).toBe(true);
  });

  it('keeps the exit closed until the key item is found, and never places it twice', () => {
    const s = hero();
    travel(s, data, neighbour(s, data, 'next')!);
    expect(s.position).toMatchObject({ biome: 'whispering_woods', y: 1, facing: 'down' });
    expect(exitLocked(s, data)).toBe(true);
    const first = s.generated!;
    expect(first.quest_item?.item).toBe('sunwood_emblem');

    s.defeated.push('wild_0', 'rat_yard');
    s.questItems.push('sunwood_emblem');
    expect(exitLocked(s, data)).toBe(false);
    travel(s, data, 'whispering_woods');
    expect(s.generated!.quest_item).toBeUndefined();

    completeBiome(s, data);
    completeBiome(s, data);
    travel(s, data, 'whispering_woods');
    expect(s.generated!.rows).not.toEqual(first.rows);
    expect(s.generated!.quest_item).toBeUndefined();
    expect(s.defeated).toEqual(['rat_yard']);
    expect(s.completedBiomes).toEqual(['whispering_woods']);
    expect(s.knownPlaces).toHaveLength(3);
    travel(s, data, 'village_outskirts', 'end');
    expect(s.position).toMatchObject({ biome: 'village_outskirts', x: 13, y: 24 });
  });

  it('sends a defeated hero back to the village with the key item', () => {
    const s = hero();
    travel(s, data, 'whispering_woods');
    s.questItems.push('sunwood_emblem');
    respawn(s, data);
    expect(s).toMatchObject({ position: { biome: 'village_outskirts' }, generated: null, questItems: ['sunwood_emblem'] });
  });

  it.each([['warrior', 0.75], ['wizard', 0.4], ['cleric', 0.6]])('lets a %s survive three forest fights often enough', (id, least) => {
    const rng = seededRng(11);
    const cls = data.classes[id];
    const runs = 800;
    let survived = 0;
    for (let i = 0; i < runs; i++) {
      const s = hero(rng, id);
      let alive = true;
      for (let f = 0; f < 3 && alive; f++) {
        const { monster, weakened } = pickWeighted(woods.grass_encounters!.pool, rng);
        const c = new Combat(playerFighter(cls, gearOf(s, data), s.hp, s.level), monsterFighter(data.monsters[monster], weakened ? woods.condition! : HEALTHY), rng, classKit(cls, s.level));
        c.start();
        while (!c.outcome) {
          const ready = c.options().filter((o) => o.ready);
          const heal = ready.find((o) => o.ability.effect!.kind === 'heal');
          const spell = ready.find((o) => o.ability.effect!.kind === 'spell_attack');
          const low = c.player.hp <= Math.max(5, c.player.maxHp * 0.4);
          if (low && heal) c.act({ type: 'ability', ability: heal.ability });
          else if (low && s.inventory.minor_healing_potion > 0) {
            s.inventory.minor_healing_potion--;
            c.act({ type: 'item', item: data.items.minor_healing_potion });
          } else if (spell) c.act({ type: 'ability', ability: spell.ability, damageType: spell.damageType });
          else c.act({ type: 'attack' });
        }
        alive = c.outcome === 'victory';
        s.hp = c.player.hp;
        if (alive) grantXp(s, data, data.monsters[monster].xp_reward);
      }
      if (alive) survived++;
    }
    expect(survived / runs).toBeGreaterThan(least);
  });
});
