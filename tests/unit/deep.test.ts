import { describe, expect, it } from 'vitest';
import { levelFor, walkThere } from '../../src/core/shortcuts';
import { adopt, completeBiome, exitLocked, gameCompleted, gearOf, petFighter, respawn, travel } from '../../src/core/session';
import { drink, woundedAllies } from '../../src/core/inventory';
import { canTame, classKit, Combat, HEALTHY, monsterFighter, playerFighter, type CombatEvent, type Fighter } from '../../src/rules/combat';
import type { MonsterDef } from '../../src/rules/data';
import { seededRng, type Rng } from '../../src/rules/dice';
import { pickWeighted } from '../../src/rules/world';
import { data } from './data';
import { heroAt, winFight } from './journey';

const deep = Object.values(data.biomes).filter((b) => b.level! >= 3);
const ally = (id: string): Fighter => ({ ...monsterFighter(data.monsters[id], HEALTHY) });
/** Always rolls the highest face. */
const HIGH: Rng = () => 0.999;
const versus = (monster: MonsterDef, rng: Rng, classId = 'warrior', pet: Fighter | null = null, level = 5) => {
  const cls = data.classes[classId], s = heroAt(seededRng(1), classId, level);
  return new Combat(playerFighter(cls, gearOf(s, data), s.hp, level), monsterFighter(monster, HEALTHY), rng, classKit(cls, level), pet);
};
const kinds = (events: CombatEvent[]) => events.map((e) => e.type);

describe('taming', () => {
  const by = (id: string) => Object.values(data.monsters).filter((m) => canTame(data.classes[id], m)).map((m) => m.type);

  it('follows the affinity of each class', () => {
    expect(new Set(by('warrior'))).toEqual(new Set(['beast', 'construct']));
    expect(new Set(by('wizard'))).toEqual(new Set(['beast', 'elemental']));
    expect(new Set(by('cleric'))).toEqual(new Set(['beast', 'undead']));
    expect(by('commoner')).toEqual([]);
  });

  it('gets easier as the monster weakens', () => {
    const c = versus(data.monsters.wolf, seededRng(1));
    const fresh = c.tameOdds()!;
    c.enemy.hp = 1;
    expect(c.tameOdds()!.dc).toBeLessThan(fresh.dc);
    expect(versus(data.monsters.malakor, seededRng(1)).tameOdds()).toBeNull();
    expect(versus(data.monsters.skeleton, seededRng(1)).tameOdds()).toBeNull();
  });

  it('ends the fight on a success', () => {
    const c = versus(data.monsters.wolf, HIGH);
    c.start();
    const events = c.act({ type: 'tame' });
    expect(events.find((e) => e.type === 'tame')).toMatchObject({ success: true });
    expect(c.outcome).toBe('tamed');
  });
});

describe('pets', () => {
  it('act after the player and before the enemy', () => {
    const c = versus({ ...data.monsters.yeti, stats: { ...data.monsters.yeti.stats, hp: 900 } }, seededRng(4), 'warrior', ally('wolf'));
    c.start();
    const who = c.act({ type: 'attack' }).flatMap((e) => (e.type === 'attack' ? [e.side] : []));
    expect(who.filter((x, i) => x !== who[i - 1])).toEqual(['player', 'pet', 'enemy']);
  });

  it('leave for good at 0 hit points, and the fight goes on', () => {
    const rng = seededRng(9);
    const seen = Array.from({ length: 60 }, () => {
      const c = versus({ ...data.monsters.cave_troll, stats: { ...data.monsters.cave_troll.stats, hp: 900 } }, rng, 'warrior', { ...ally('giant_rat'), hp: 1 });
      const events = c.start();
      for (let i = 0; i < 6 && !c.outcome; i++) events.push(...c.act({ type: 'attack' }));
      return { lost: kinds(events).includes('pet_lost'), pet: c.pet };
    });
    expect(seen.some((s) => s.lost)).toBe(true);
    for (const s of seen) expect(s.pet === null).toBe(s.lost);
  });

  it('join one at a time, heal with rest and drink potions', () => {
    const s = heroAt(seededRng(2), 'cleric', 4);
    adopt(s, data, 'wolf', 1);
    const half = Math.ceil(data.monsters.wolf.stats.hp / 2);
    expect(s.pet).toEqual({ monster: 'wolf', hp: half });
    expect(woundedAllies(s, data)).toEqual(['pet']);
    s.inventory.greater_healing_potion = 1;
    expect(drink(s, data, data.items.greater_healing_potion, 'pet')).toBeGreaterThan(0);
    adopt(s, data, 'skeleton', 1);
    expect(s.pet!.monster).toBe('skeleton');
    respawn(s, data);
    expect(petFighter(s, data)).toMatchObject({ hp: data.monsters.skeleton.stats.hp });
  });
});

describe('poison', () => {
  it('hurts every turn until an antidote cures it', () => {
    const c = versus({ ...data.monsters.giant_toad, stats: { ...data.monsters.giant_toad.stats, hp: 900 } }, seededRng(6), 'warrior', null, 9);
    c.start();
    for (let i = 0; i < 40 && !c.poisoned && !c.outcome; i++) c.act({ type: 'attack' });
    expect(c.poisoned).toBe(true);
    expect(c.act({ type: 'attack' }).some((e) => e.type === 'damage' && e.damageType === 'poison')).toBe(true);
    c.player.hp = c.player.maxHp;
    // The bite that follows the cure may poison again, so only the cure itself is checked.
    expect(c.act({ type: 'item', item: data.items.antidote })).toContainEqual({ type: 'poisoned', on: false });
  });
});

describe('Malakor', () => {
  it('goes through three forms and can not be fled or tamed', () => {
    const c = versus(data.monsters.malakor, seededRng(3), 'warrior', null, 9);
    c.start();
    expect(c.boss).toBe(true);
    let forms = 0;
    for (let i = 0; i < 400 && !c.outcome; i++) {
      c.player.hp = c.player.maxHp;
      forms += c.act({ type: 'attack' }).filter((e) => e.type === 'phase').length;
    }
    expect(forms).toBe(2);
    expect(c.outcome).toBe('victory');
  });
});

describe('the road to the citadel', () => {
  it('passes every place, and the shrines keep the hero safe', () => {
    const s = heroAt(seededRng(5), 'wizard', 8);
    walkThere(s, data, 'malakor_citadel');
    expect(s.position.biome).toBe('malakor_citadel');
    expect(s.visited).toHaveLength(data.places.length - 1);
    respawn(s, data);
    expect(s.position.biome).toBe('last_shrine');
    travel(s, data, 'malakor_citadel');
    expect(gameCompleted(s, data)).toBe(false);
    s.questItems.push('heart_of_aethel');
    completeBiome(s, data);
    expect(gameCompleted(s, data)).toBe(true);
    travel(s, data, 'malakor_citadel');
    expect(s.generated!.spawns.some((m) => m.monster === 'malakor')).toBe(false);
  });

  it('keeps each road closed without its key item', () => {
    for (const b of deep.filter((x) => !x.boss)) {
      const s = heroAt(seededRng(5), 'wizard', 8);
      walkThere(s, data, b.id);
      expect(exitLocked(s, data), b.id).toBe(true);
    }
  });

  it('starts a jump at the level of the place', () => {
    expect(['mire_of_sighs', 'moon_shrine', 'malakor_citadel'].map((id) => levelFor(data, id))).toEqual([3, 4, 8]);
  });
});

/** Tamed on the way, by class: warrior, wizard, cleric. */
const COMPANIONS: Record<string, string[]> = {
  mire_of_sighs: ['wolf', 'wolf', 'wolf'], cursed_graveyard: ['giant_toad', 'giant_toad', 'skeleton'], dune_sea: ['animated_bones', 'giant_toad', 'ghoul'],
  frostpeak_pass: ['giant_scorpion', 'giant_scorpion', 'mummy'], echoing_caverns: ['winter_wolf', 'winter_wolf', 'winter_wolf'], ashen_wastes: ['winter_wolf', 'winter_wolf', 'winter_wolf'], malakor_citadel: ['animated_armor', 'fire_elemental', 'mummy'],
};
const GEAR: Record<string, object> = { warrior: { weapon: 'greatsword', chest: 'splint' }, cleric: { chest: 'scale_mail', ring: 'protection_ring' }, wizard: { ring: 'protection_ring', head: 'leather_cap' } };

describe.each(deep.map((b) => [b.id, b] as const))('difficulty of %s', (id, biome) => {
  it.each(['warrior', 'wizard', 'cleric'])('lets a %s with a pet and some potions win three fights often enough', (cls) => {
    const rng = seededRng(7), runs = 300;
    const share = (test: () => boolean) => Array.from({ length: runs }, test).filter(Boolean).length / runs;
    const hero = () => {
      const s = heroAt(rng, cls, biome.level!), pet = COMPANIONS[id][['warrior', 'wizard', 'cleric'].indexOf(cls)];
      Object.assign(s.equipment, GEAR[cls]);
      Object.assign(s.inventory, { minor_healing_potion: 3, greater_healing_potion: 1, antidote: 1 });
      s.pet = { monster: pet, hp: data.monsters[pet].stats.hp };
      return s;
    };
    expect(share(() => {
      const s = hero();
      return [1, 2, 3].every(() => winFight(s, pickWeighted(biome.grass_encounters!.pool, rng).monster, rng));
    })).toBeGreaterThan(0.6);
    if (biome.boss) expect(share(() => {
      const s = hero();
      Object.assign(s.inventory, { greater_healing_potion: 4 });
      return winFight(s, biome.boss!, rng);
    })).toBeGreaterThan(0.6);
  });
});
