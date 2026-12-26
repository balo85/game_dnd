import type { ItemDef, MonsterDef } from '../rules/data';
import type { GameData, Session } from './session';

/** Fancy names and epitaphs to pick from. Their texts are `ui.graves.name.N` and `ui.graves.epitaph.N`, from 1. */
export const PET_NAMES = 24;
export const EPITAPHS = 16;
/** The oldest graves make room after this many, so a saved game stays small. */
export const MOST_GRAVES = 200;

/** A pet that fell in battle, as its gravestone in the village remembers it. */
export interface Grave {
  monster: string;
  /** Numbers of its texts. */
  name: number;
  epitaph: number;
  /** Place of the last fight, and who won it. */
  biome: string;
  foe: string;
}

/** Number from 1 to `count` that the last graves do not use, as long as there is one. */
function unused(count: number, taken: number[], s: Session): number {
  const recent = new Set(taken.slice(1 - count));
  const free = Array.from({ length: count }, (_, i) => i + 1).filter((n) => !recent.has(n));
  return free[Math.floor(s.rng() * free.length)];
}

/** Takes the fallen pet away for good and gives it a gravestone. */
export function bury(s: Session, foe: string): void {
  if (!s.pet) return;
  const { graves } = s;
  s.graves = [...graves, {
    monster: s.pet.monster, name: unused(PET_NAMES, graves.map((g) => g.name), s), epitaph: unused(EPITAPHS, graves.map((g) => g.epitaph), s), biome: s.position.biome, foe,
  }].slice(-MOST_GRAVES);
  s.pet = null;
}

/** Number of a biome along the journey. Safe places on the road have none. */
export function biomeNumber(data: GameData, id: string): number {
  return data.places.filter((p, i) => i === 0 || data.biomes[p.id].quest_item).findIndex((p) => p.id === id) + 1;
}

/** Notes where a monster was met for the first time, and opens its page of the bestiary. */
export function meet(s: Session, monster: MonsterDef): void {
  if (s.unlockedBestiary.includes(monster.id)) return;
  s.unlockedBestiary.push(monster.id);
  s.metIn[monster.id] = s.position.biome;
}

/** Biome where a monster was first met. Games saved without this note get the first of its lands that the hero has seen. */
export const metAt = (s: Session, monster: MonsterDef): string => s.metIn[monster.id] ?? monster.biome.find((id) => s.visited.includes(id)) ?? monster.biome[0];

/** Every relic of the journey, in order, with the biome that keeps it. */
export function relics(data: GameData): { item: ItemDef; biome: string }[] {
  return data.places.flatMap(({ id }) => {
    const { quest_item: item } = data.biomes[id];
    return item ? [{ item: data.items[item], biome: id }] : [];
  });
}
