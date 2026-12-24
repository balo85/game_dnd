import { describe, expect, it } from 'vitest';
import { chooseClass, completeBiome, createSession, exitLocked, gearOf, grantXp, respawn, travel, type Session } from '../../src/core/session';
import { classKit, Combat, HEALTHY, monsterFighter, playerFighter } from '../../src/rules/combat';
import { seededRng, type Rng } from '../../src/rules/dice';
import { pickWeighted } from '../../src/rules/world';
import { data } from './data';

const meadows = data.biomes.sunlit_meadows;
const hero = (rng: Rng, id = 'warrior', level = 2): Session => {
  const s = createSession(data, rng);
  grantXp(s, data, data.levels[1]);
  chooseClass(s, data, id);
  grantXp(s, data, data.levels[level] - s.xp);
  return s;
};

describe('across biomes', () => {
  it('keeps completed biomes and key items apart, through travel and defeat', () => {
    const s = hero(seededRng(2));
    travel(s, data, 'whispering_woods');
    s.questItems.push('sunwood_emblem');
    completeBiome(s, data);
    travel(s, data, 'dawn_shrine');
    travel(s, data, 'sunlit_meadows');
    // The emblem opens the woods, not the meadows.
    expect(exitLocked(s, data)).toBe(true);
    expect(s.generated!.quest_item?.item).toBe('brass_astrolabe');

    travel(s, data, 'whispering_woods');
    expect(s.generated!.quest_item).toBeUndefined();
    expect(exitLocked(s, data)).toBe(false);

    travel(s, data, 'sunlit_meadows');
    s.questItems.push('brass_astrolabe');
    completeBiome(s, data);
    respawn(s, data);
    expect(s.position.biome).toBe('dawn_shrine');
    expect(s.completedBiomes).toEqual(['whispering_woods', 'sunlit_meadows']);
    expect(s.knownPlaces.at(-1)).toBe('mire_of_sighs');
    for (const id of s.completedBiomes) {
      travel(s, data, id);
      expect(s.generated!.quest_item).toBeUndefined();
    }
  });
});

describe('meadow monsters', () => {
  it('are all healthy', () => {
    expect([...meadows.generator!.spawn_pool, ...meadows.grass_encounters!.pool].some((m) => m.weakened)).toBe(false);
  });

  it('gives the wasp sting its venom on top of the damage', () => {
    const die = (value: number, sides: number): number => (value - 0.5) / sides;
    const rolls = [die(1, 20), die(20, 20), 0, die(18, 20), die(3, 6), die(2, 4), die(4, 4)];
    const cls = data.classes.warrior;
    const c = new Combat(playerFighter(cls, gearOf(hero(seededRng(1)), data), 20, 2), monsterFighter(data.monsters.giant_wasp, HEALTHY), () => rolls.shift()!, classKit(cls, 2));
    expect(c.start().find((e) => e.type === 'damage')).toMatchObject({ amount: 11, hp: 9, extra: { rolls: [2, 4] } });
  });

  it.each([['warrior', 0.7], ['wizard', 0.35], ['cleric', 0.45]])('lets a level 2 %s survive three fights often enough', (id, least) => {
    const rng = seededRng(11);
    const cls = data.classes[id];
    const runs = 800;
    let survived = 0;
    for (let i = 0; i < runs; i++) {
      const s = hero(rng, id);
      let alive = true;
      for (let f = 0; f < 3 && alive; f++) {
        const monster = data.monsters[pickWeighted(meadows.grass_encounters!.pool, rng).monster];
        const c = new Combat(playerFighter(cls, gearOf(s, data), s.hp, s.level), monsterFighter(monster, HEALTHY), rng, classKit(cls, s.level));
        c.start();
        while (!c.outcome) {
          const ready = c.options().filter((o) => o.ready);
          const of = (kind: string) => ready.find((o) => o.ability.effect.kind === kind);
          const low = c.player.hp <= Math.max(6, c.player.maxHp * 0.4);
          const heal = of('heal');
          const attack = of('spell_attack') ?? ready.find((o) => o.ability.id === 'action_surge');
          if (low && heal) c.act({ type: 'ability', ability: heal.ability });
          else if (low && s.inventory.minor_healing_potion > 0) {
            s.inventory.minor_healing_potion--;
            c.act({ type: 'item', item: data.items.minor_healing_potion });
          } else if (attack) c.act({ type: 'ability', ability: attack.ability, damageType: attack.damageType });
          else c.act({ type: 'attack' });
        }
        alive = c.outcome === 'victory';
        s.hp = c.player.hp;
        if (alive) grantXp(s, data, monster.xp_reward);
      }
      if (alive) survived++;
    }
    expect(survived / runs).toBeGreaterThan(least);
  });
});
