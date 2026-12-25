import { describe, expect, it } from 'vitest';
import { capacity, craft, equip } from '../../src/core/inventory';
import { chooseClass, createSession, gearOf, grantXp, type Session } from '../../src/core/session';
import { armorClass, classKit, Combat, HEALTHY, monsterFighter, playerFighter } from '../../src/rules/combat';
import { qualityOf, variant } from '../../src/rules/crafting';
import type { RecipeDef } from '../../src/rules/data';
import { seededRng } from '../../src/rules/dice';
import { Forge, Runes, Stitch, type Point } from '../../src/rules/minigames';
import { data } from './data';

const of = (type: RecipeDef['minigame_type']) => Object.values(data.recipes).filter((r) => r.minigame_type === type);
const FRAME = 1 / 60;
const PHASES = [0, 0.3, 0.6, 0.9];
const outline = (r: RecipeDef) => data.patterns[r.pattern!].points;

/** Follows the outline at an even pace, away from the line by a fixed distance. */
function trace(r: RecipeDef, { away = 0, phase = 0, share = 0.7, dt = FRAME } = {}): Stitch {
  const work = new Stitch(outline(r), r, phase);
  let time = 0;
  while (!work.done) {
    const i = Math.min(work.line.length - 1, Math.floor((time / (r.time_limit_sec * share)) * (work.line.length - 1)));
    const [x, y] = work.line[i];
    const [dx, dy] = work.offset;
    work.touch(x + dx + away, y + dy);
    work.update(dt);
    time += dt;
  }
  return work;
}

/** Steers back to the line, or pushes always the same way. */
function steer(r: RecipeDef, push: (w: Stitch) => Point, phase = 0): Stitch {
  const work = new Stitch(outline(r), r, phase);
  while (!work.done) {
    work.update(FRAME);
    work.steer(FRAME, push(work));
  }
  return work;
}
const PUSHES: Point[] = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
const back = (w: Stitch): Point => {
  const [nx, ny] = w.needle;
  const [x, y] = w.line[w.at];
  return PUSHES.reduce((best, p) => (p[0] * (x - nx) + p[1] * (y - ny) > best[0] * (x - nx) + best[1] * (y - ny) ? p : best));
};

/** Strikes with a fixed error, as a share of the ring. */
function hammer(r: RecipeDef, error: number, seed = 1): Forge {
  const work = new Forge(r, seededRng(seed));
  while (!work.done) {
    work.update(1 / 240);
    if (work.spot && work.spot.gap <= -error) work.strike();
  }
  return work;
}

describe('recipes', () => {
  it('give each shop four minor, two major and two epic items', () => {
    const recipes = Object.values(data.recipes);
    const trades = Object.values(data.maps.oakhaven.npcs).flatMap((n) => n.trade ?? []);
    expect(new Set(recipes.map((r) => r.minigame_type))).toEqual(new Set(trades));
    for (const trade of trades) expect(of(trade).map((r) => r.tier), trade).toEqual(['minor', 'minor', 'minor', 'minor', 'major', 'major', 'epic', 'epic']);
    expect(new Set(recipes.map((r) => r.result_item_id)).size).toBe(32);
  });

  it('name a known item and outline', () => {
    const recipes = Object.values(data.recipes);
    for (const r of recipes) {
      expect(data.items).toHaveProperty(r.result_item_id);
      if (r.minigame_type === 'tailoring') expect(data.patterns, r.id).toHaveProperty(r.pattern!);
      expect(r.time_limit_sec).toBeGreaterThan(5);
    }
  });
});

describe('tailoring', () => {
  it('gives a masterwork to who stays on the line, at any frame rate', () => {
    for (const r of of('tailoring')) for (const phase of PHASES) for (const dt of [1 / 120, 1 / 20]) expect(qualityOf(trace(r, { phase, dt }).score), `${r.id} ${phase}`).toBe('masterwork');
  });

  it('keeps the cloth still for minor items and slides it for the others', () => {
    for (const r of of('tailoring')) {
      const work = new Stitch(outline(r), r, 0.1);
      const seen = new Set<string>();
      for (let i = 0; i < 100; i++) { work.update(FRAME); seen.add(work.offset.join()); }
      expect(seen.size > 1, r.id).toBe(r.tier !== 'minor');
    }
  });

  it('lowers the quality with the distance from the line', () => {
    const [r] = of('tailoring');
    const scores = [0, 0.04, 0.07].map((away) => trace(r, { away }).score);
    expect(scores[0]).toBeGreaterThan(scores[1]);
    expect(scores[1]).toBeGreaterThan(scores[2]);
  });

  it('does not let the finger cut across the shape', () => {
    const [r] = of('tailoring');
    const work = new Stitch(outline(r), r);
    work.touch(...work.line[0]);
    work.touch(...work.line[100]);
    expect(work.at).toBeLessThan(40);
    expect(work.done).toBe(false);
  });

  it('takes points for every lift and wastes the materials of idle hands', () => {
    const [r] = of('tailoring');
    const whole = trace(r).score;
    const work = new Stitch(outline(r), r);
    work.line.forEach((p, i) => { work.touch(...p); if (i === 50 || i === 100) work.lift(); });
    expect(whole - work.score).toBeGreaterThanOrEqual(14);
    expect(steer(r, () => [0, 0]).score).toBeLessThan(85);
    const idle = new Stitch(outline(r), r);
    while (!idle.done) idle.update(FRAME);
    expect(idle).toMatchObject({ ruined: true, score: 0 });
  });

  it('can be mastered with four directions', () => {
    for (const r of of('tailoring')) for (const phase of PHASES) {
      expect(qualityOf(steer(r, back, phase).score), `${r.id} ${phase}`).toBe('masterwork');
      expect(qualityOf(steer(r, () => [0, 0], phase).score), `${r.id} ${phase}`).toBe('flawed');
    }
  });
});

describe('forging', () => {
  it('rewards the rhythm and punishes the error, early or late', () => {
    for (const r of of('forging')) for (const seed of [1, 2, 3]) {
      expect(hammer(r, 0.02, seed).score, r.id).toBe(100);
      for (const error of [-0.09, 0.09]) expect(qualityOf(hammer(r, error, seed).score), `${r.id} ${error}`).toBe('standard');
      for (const error of [-0.135, 0.135]) expect(qualityOf(hammer(r, error, seed).score), `${r.id} ${error}`).toBe('flawed');
    }
  });

  it('is ruined by mashing and by idle hands', () => {
    for (const r of of('forging')) {
      const mash = new Forge(r, seededRng(2));
      while (!mash.done) { mash.update(FRAME); mash.strike(); }
      const idle = new Forge(r, seededRng(2));
      while (!idle.done) idle.update(FRAME);
      expect([mash.ruined, idle.ruined], r.id).toEqual([true, true]);
    }
  });

  it('has still spots and an even rhythm, slower for minor items', () => {
    const rings = { minor: 0, major: 0, epic: 0 };
    for (const r of of('forging')) {
      const work = new Forge(r, seededRng(4));
      rings[r.tier] = work.ring;
      const times: number[] = [];
      let time = 0;
      let start: number | null = null;
      while (!work.done) {
        work.update(1 / 240);
        time += 1 / 240;
        if (!work.spot) continue;
        expect(work.spot.x, r.id).toBe(start ??= work.spot.x);
        if (work.spot.gap <= 0) { times.push(time); work.strike(); start = null; }
      }
      const gaps = times.slice(1).map((t, i) => t - times[i]);
      expect(Math.max(...gaps) - Math.min(...gaps), r.id).toBeLessThan(0.02);
    }
    expect(rings.minor).toBeGreaterThan(rings.major * 1.5);
    expect(rings.major).toBeGreaterThan(rings.epic);
  });

  it('shows whole rings, one at a time', () => {
    for (const r of of('forging')) {
      const work = new Forge(r, seededRng(4));
      let last: number | null = null;
      while (!work.done) {
        work.update(FRAME);
        if (work.spot && last === null) expect(work.spot.gap, r.id).toBeGreaterThan(0.95);
        last = work.spot?.gap ?? null;
        if (last !== null && last <= 0) { work.strike(); last = null; }
      }
    }
  });

  it('ignores taps elsewhere and blows long before the ring closes', () => {
    const [r] = of('forging');
    const work = new Forge(r, seededRng(5));
    expect(work.strike()).toBeNull();
    while (!work.spot) work.update(FRAME);
    expect(work.strike()).toBeNull();
    while (work.spot.gap > 0.5) work.update(FRAME);
    expect(work.strike(work.spot.x + 0.4, work.spot.y)).toBeNull();
    expect(work.strike(work.spot.x + 0.05, work.spot.y)).toBe(0);
  });
});

describe('enchanting', () => {
  /** Answers every sequence, missing one rune out of `miss`. */
  const answer = (r: RecipeDef, miss = Infinity, seed = 1): Runes => {
    const work = new Runes(r, seededRng(seed));
    const seen: number[] = [];
    let lit: number | null = null;
    let touches = 0;
    while (!work.done) {
      work.update(FRAME);
      if (work.lit !== null && lit === null) seen.push(work.lit);
      lit = work.lit;
      // Four touches per second.
      if (work.answering && ++touches % 15 === 0) work.touch((seen.shift()! + (touches / 15 % miss === 0 ? 1 : 0)) % 6);
    }
    return work;
  };

  it('shows every rune apart from the others, and rewards a good memory', () => {
    for (const r of of('enchanting')) for (const seed of [1, 2, 3]) expect(answer(r, Infinity, seed).score, r.id).toBe(100);
  });

  it('lowers the quality with every mistake and is ruined by idle hands', () => {
    for (const r of of('enchanting')) {
      expect(qualityOf(answer(r, 4).score), r.id).toBe('standard');
      expect(qualityOf(answer(r, 2).score), r.id).not.toBe('masterwork');
      const idle = new Runes(r, seededRng(2));
      while (!idle.done) idle.update(FRAME);
      expect(idle).toMatchObject({ ruined: true, score: 0 });
    }
  });

  it('gets longer with each sequence, faster with the tier, and turns only for epic items', () => {
    for (const r of of('enchanting')) {
      const work = answer(r);
      const [a, b, c] = work.rounds.map((x) => x.length);
      expect([b - a, c - b]).toEqual([1, 1]);
      expect(work.angle > 0, r.id).toBe(r.tier === 'epic');
      for (const round of work.rounds) round.forEach((x, i) => expect(x).not.toBe(round[i - 1]));
    }
  });

  it('takes no answer while the runes are on show, and does not spend time on it', () => {
    const [r] = of('enchanting');
    const work = new Runes(r, seededRng(1));
    work.update(1);
    expect(work.touch(0)).toBeNull();
    expect(work.timeLeft).toBe(r.time_limit_sec);
  });
});

describe('crafted gear', () => {
  const hero = (id: string): Session => {
    const s = createSession(data, seededRng(3));
    grantXp(s, data, 150);
    chooseClass(s, data, id);
    return s;
  };

  it('adds caps and rings to the armor class, also over magical armor', () => {
    const { wizard } = data.classes;
    const bare = [data.items.quarterstaff];
    const full = [...bare, data.items.leather_cap, variant(data.items.protection_ring, 'masterwork')];
    expect(armorClass(wizard, full) - armorClass(wizard, bare)).toBe(3);
    const ward = (gear: typeof bare): number => {
      const fight = new Combat(playerFighter(wizard, gear, 30, 2), monsterFighter(data.monsters.giant_rat, HEALTHY), seededRng(1), classKit(wizard, 2));
      fight.start();
      fight.act({ type: 'ability', ability: wizard.abilities.find((a) => a.effect.kind === 'armor')! });
      return fight.player.ac;
    };
    expect(ward(full) - ward(bare)).toBe(3);
  });

  it('gives the bonus of a focus to spells only', () => {
    const { wizard } = data.classes;
    const cast = (gear: string) => {
      const fight = new Combat(playerFighter(wizard, [data.items[gear]], 30), monsterFighter(data.monsters.wolf, HEALTHY), seededRng(6), classKit(wizard, 1));
      fight.start();
      const events = fight.act({ type: 'ability', ability: wizard.abilities[0], damageType: 'fire' });
      const attack = events.find((e) => e.type === 'attack' && e.side === 'player');
      return attack?.type === 'attack' ? attack.bonus : NaN;
    };
    expect(cast('oak_wand') - cast('quarterstaff')).toBe(1);
    expect(cast('oak_wand@masterwork') - cast('quarterstaff')).toBe(2);
    expect(playerFighter(wizard, [data.items['oak_wand@masterwork']], 30).attacks[0].bonus).toBe(playerFighter(wizard, [data.items.oak_wand], 30).attacks[0].bonus);
  });

  it('helps to flee and to carry more', () => {
    expect(playerFighter(data.classes.warrior, [data.items.longsword, variant(data.items.leather_boots, 'masterwork')], 10).fleeBonus).toBe(3);
    const s = hero('warrior');
    const { recipe_travelers_backpack: recipe } = data.recipes;
    s.inventory = Object.fromEntries(recipe.ingredients.map((i) => [i.item_id, i.qty]));
    const before = capacity(s, data);
    expect(equip(s, data, craft(s, data, recipe, 90))).toBeNull();
    expect(capacity(s, data) - before).toBe(4);
    expect(gearOf(s, data).some((i) => i.id === 'travelers_backpack@masterwork')).toBe(true);
  });
});
