import { describe, expect, it } from 'vitest';
import { biomeNumber, bury, EPITAPHS, meet, metAt, MOST_GRAVES, relics } from '../../src/core/memorial';
import { createSession, chooseClass, currentMap, grantXp, newRepairs, adopt, type Session } from '../../src/core/session';
import { readSave, SAVE_VERSION } from '../../src/core/save-file';
import { seededRng } from '../../src/rules/dice';
import { GridMap } from '../../src/rules/world';
import { data } from './data';

function hero(): Session {
  const s = createSession(data, seededRng(5));
  grantXp(s, data, 150);
  chooseClass(s, data, 'warrior');
  return s;
}

describe('cemetery', () => {
  it('remembers each fallen pet with its place and its foe', () => {
    const s = hero();
    bury(s, 'giant_rat');
    expect(s.graves).toEqual([]);
    adopt(s, data, 'wolf', 1);
    s.position.biome = 'cursed_graveyard';
    bury(s, 'ghoul');
    expect(s.pet).toBeNull();
    expect(s.graves).toMatchObject([{ monster: 'wolf', biome: 'cursed_graveyard', foe: 'ghoul' }]);
  });

  it('does not repeat an epitaph until all were used, and keeps the newest graves', () => {
    const s = hero();
    for (let i = 0; i < MOST_GRAVES + 5; i++) {
      adopt(s, data, i ? 'wolf' : 'giant_rat', 1);
      bury(s, 'yeti');
    }
    expect(new Set(s.graves.slice(0, EPITAPHS).map((g) => g.epitaph)).size).toBe(EPITAPHS);
    expect(s.graves).toHaveLength(MOST_GRAVES);
    expect(s.graves.every((g) => g.monster === 'wolf')).toBe(true);
    expect(JSON.stringify(s.graves).length).toBeLessThan(20_000);
  });

  it('counts the biomes of the journey from the village to the citadel', () => {
    expect([...relics(data).map((r) => r.biome)].map((id) => biomeNumber(data, id))).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(biomeNumber(data, 'village_outskirts')).toBe(1);
  });
});

describe('bestiary', () => {
  it('keeps the first place where a monster was met', () => {
    const s = hero();
    const { wolf } = data.monsters;
    expect(metAt(s, wolf)).toBe('village_outskirts');
    s.position.biome = 'whispering_woods';
    meet(s, wolf);
    s.position.biome = 'village_outskirts';
    meet(s, wolf);
    expect(metAt(s, wolf)).toBe('whispering_woods');
    expect(s.unlockedBestiary).toEqual(['wolf']);
  });
});

describe('village', () => {
  const finish = (s: Session, n: number): void => { s.completedBiomes = relics(data).slice(0, n).map((r) => r.biome); };
  const art = (s: Session): string[] => currentMap(s, data).objects.map((o) => o.key);

  it('repairs one thing for each completed biome, until nothing is burnt', () => {
    const s = hero();
    const burnt = (): number => art(s).filter((k) => /^house_[a-z]+$|^temple$|^well$/.test(k)).length;
    expect(art(s).some((k) => k.startsWith('flame'))).toBe(false);
    expect(burnt()).toBe(8);
    const looks = relics(data).map((_, i) => {
      finish(s, i + 1);
      const map = currentMap(s, data);
      return JSON.stringify([map.objects, map.rows, map.examine]);
    });
    expect(new Set(looks).size).toBe(relics(data).length);
    expect(burnt()).toBe(0);
    expect(art(s)).toContain('temple_whole');
    expect(currentMap(s, data).rows.join('')).not.toContain('s');
    expect(data.maps.oakhaven.repairs).toHaveLength(relics(data).length);
  });

  it('keeps the same number of buildings and walkable tiles at every stage', () => {
    const s = hero();
    const shape = (): string => {
      const map = new GridMap(currentMap(s, data));
      const tiles = map.def.rows.map((r, y) => [...r].map((_, x) => Number(map.blocked(x, y))).join('')).join('\n');
      return `${art(s).filter((k) => /^(house|temple)/.test(k)).length}\n${tiles}`;
    };
    const first = shape();
    for (let n = 1; n <= relics(data).length; n++) {
      finish(s, n);
      expect(shape()).toBe(first);
    }
  });

  it('tells each repair once', () => {
    const s = hero();
    finish(s, 2);
    expect(newRepairs(s, currentMap(s, data))).toEqual(['world.repaired.shop', 'world.repaired.inn']);
    expect(newRepairs(s, currentMap(s, data))).toEqual([]);
  });
});

describe('saved games', () => {
  it('from before the cemetery open with no graves', () => {
    const { graves: _g, metIn: _m, repairsSeen: _r, ...old } = hero();
    expect(readSave(JSON.stringify({ session: old, build: 0 }), SAVE_VERSION, data)!.session).toMatchObject({ graves: [], metIn: {}, repairsSeen: 0 });
  });
});
