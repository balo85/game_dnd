import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chooseClass, completeBiome, createSession, grantXp, maxHp, neighbour, respawn, rest, travel, travelBlock, type GameData, type Session } from '../../src/core/session';
import { seededRng } from '../../src/rules/dice';
import { GridMap, rollGrassEncounter, STEP } from '../../src/rules/world';

const read = (f: string) => JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8'));
const byId = (f: string) => Object.fromEntries(read(f).map((r: { id: string }) => [r.id, r]));
const data: GameData = { classes: byId('classes'), items: byId('items'), monsters: byId('monsters'), biomes: byId('biomes'), maps: { oakhaven: read('maps/oakhaven'), dawn_shrine: read('maps/dawn_shrine') }, dialogue: read('dialogue'), places: read('world_map'), levels: read('levels').xp };

/** A hero who has just walked from the woods to the shrine. */
function pilgrim(): Session {
  const s = createSession(data, seededRng(1));
  grantXp(s, data, 150);
  chooseClass(s, data, 'cleric');
  travel(s, data, 'whispering_woods');
  s.visited.push('whispering_woods');
  completeBiome(s, data);
  travel(s, data, neighbour(s, data, 'next')!);
  s.visited.push('dawn_shrine');
  return s;
}

describe('Dawn Shrine', () => {
  const map = new GridMap(data.maps.dawn_shrine);
  const { start, end, wake, rest: altar, exits, spawns } = map.def;

  it('is a safe, closed place where everything can be reached', () => {
    const queue = [[start.x, start.y]];
    const seen = new Set([queue[0].join()]);
    for (const [x, y] of queue) for (const [dx, dy] of Object.values(STEP)) {
      const next = [x + dx, y + dy];
      if (map.blocked(next[0], next[1]) || seen.has(next.join())) continue;
      seen.add(next.join());
      queue.push(next);
    }
    for (const p of [end, wake!, ...exits]) expect(seen.has(`${p.x},${p.y}`)).toBe(true);
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      if (x === 0 || y === 0 || x === map.width - 1 || y === map.height - 1) expect(map.blocked(x, y)).toBe(!map.exitAt(x, y));
    }
    expect(spawns).toEqual([]);
    expect(rollGrassEncounter(data.biomes.dawn_shrine, () => 0)).toBeNull();
  });

  it('offers a rest right where a defeated hero wakes up', () => {
    const [dx, dy] = STEP[wake!.facing];
    expect(map.restsAt(wake!.x + dx, wake!.y + dy)).toBe(true);
    expect(map.blocked(altar!.x, altar!.y)).toBe(true);
    expect(map.restsAt(start.x, start.y)).toBe(false);
  });
});

describe('safe places', () => {
  it('lies between the woods and the meadows, and reveals the road ahead', () => {
    const s = pilgrim();
    expect(s.position.biome).toBe('dawn_shrine');
    expect(s.knownPlaces).toEqual(['village_outskirts', 'whispering_woods', 'dawn_shrine', 'sunlit_meadows']);
  });

  it('restores hit points and once-per-visit powers', () => {
    const s = pilgrim();
    Object.assign(s, { hp: 1, spentPowers: ['divine_intervention'] });
    rest(s, data);
    expect(s).toMatchObject({ hp: maxHp(s, data), spentPowers: [] });
  });

  it('wakes a defeated hero in the last safe place entered', () => {
    const s = pilgrim();
    travel(s, data, 'whispering_woods', 'end');
    respawn(s, data);
    expect(s).toMatchObject({ position: { biome: 'dawn_shrine', x: 7, y: 10 }, generated: null });
    travel(s, data, 'village_outskirts');
    travel(s, data, 'whispering_woods');
    respawn(s, data);
    expect(s.position).toMatchObject({ biome: 'village_outskirts' });
  });

  it('lets the hero travel only to visited places', () => {
    const s = pilgrim();
    expect(['village_outskirts', 'whispering_woods', 'dawn_shrine', 'sunlit_meadows'].map((id) => travelBlock(s, id))).toEqual([null, null, 'here', 'unvisited']);
  });
});
