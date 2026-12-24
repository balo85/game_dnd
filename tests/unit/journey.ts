import { chooseClass, createSession, gearOf, grantXp, petFighter, type Session } from '../../src/core/session';
import { classKit, Combat, HEALTHY, monsterFighter, playerFighter, type PlayerAction } from '../../src/rules/combat';
import type { Rng } from '../../src/rules/dice';
import { data } from './data';

/** A hero of the given class and level, with starting gear. */
export function heroAt(rng: Rng, classId: string, level: number): Session {
  const s = createSession(data, rng);
  grantXp(s, data, data.levels[1]);
  chooseClass(s, data, classId);
  if (level > 1) grantXp(s, data, data.levels[level] - s.xp);
  return s;
}

/** The next move of a sensible player. */
export function sensible(c: Combat, s: Session): PlayerAction {
  const ready = c.options().filter((o) => o.ready);
  const of = (kind: string) => ready.find((o) => o.ability.effect.kind === kind);
  const use = (o: (typeof ready)[number]): PlayerAction => ({ type: 'ability', ability: o.ability, damageType: o.damageType });
  const potion = ['greater_healing_potion', 'minor_healing_potion'].find((id) => s.inventory[id] > 0);
  if (c.poisoned && s.inventory.antidote > 0) {
    s.inventory.antidote--;
    return { type: 'item', item: data.items.antidote };
  }
  if (c.player.hp <= c.player.maxHp * 0.4) {
    const cure = of('heal') ?? of('intervention');
    if (cure) return use(cure);
    if (potion) {
      s.inventory[potion]--;
      return { type: 'item', item: data.items[potion] };
    }
  }
  const help = of('stun') ?? of('aura') ?? of('buff') ?? of('ward');
  if (help) return use(help);
  const spells = ready.filter((o) => o.ability.effect.kind === 'spell_attack');
  const spell = spells.find((o) => c.enemy.weaknesses.includes(o.damageType ?? '')) ?? spells.find((o) => !c.enemy.resistances.includes(o.damageType ?? '')) ?? spells[0];
  const surge = ready.find((o) => o.ability.id === 'action_surge');
  if (spell ?? surge) return use((spell ?? surge)!);
  return { type: 'attack' };
}

/** Plays a whole fight and updates the session. Returns true on a victory. */
export function winFight(s: Session, monster: string, rng: Rng): boolean {
  const cls = data.classes[s.classId];
  const c = new Combat(playerFighter(cls, gearOf(s, data), s.hp, s.level), monsterFighter(data.monsters[monster], HEALTHY), rng, classKit(cls, s.level, s.spentPowers), petFighter(s, data));
  c.start();
  while (!c.outcome) c.act(sensible(c, s));
  s.hp = c.player.hp;
  s.spentPowers = c.spent;
  if (s.pet) s.pet = c.pet && { ...s.pet, hp: c.pet.hp };
  return c.outcome === 'victory';
}
