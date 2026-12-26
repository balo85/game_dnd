import { classMaxHp, HEALTHY, monsterFighter, type Fighter } from '../rules/combat';
import { generateMap, WILD_PREFIX } from '../rules/generate';
import type { BiomeDef, ClassDef, Equipment, ItemDef, Line, MapDef, MonsterDef, NodeDef, PatternDef, PlaceDef, RecipeDef, Timed } from '../rules/data';
import { sample, seededRng, type Rng } from '../rules/dice';
import type { Direction } from './input';
import type { Grave } from './memorial';
import { readShortcuts } from './shortcuts';

/** Content tables, indexed by id. */
export interface GameData {
  classes: Record<string, ClassDef>;
  items: Record<string, ItemDef>;
  monsters: Record<string, MonsterDef>;
  biomes: Record<string, BiomeDef>;
  maps: Record<string, MapDef>;
  recipes: Record<string, RecipeDef>;
  nodes: Record<string, NodeDef>;
  patterns: Record<string, PatternDef>;
  dialogue: Record<string, Line[]>;
  places: PlaceDef[];
  /** Total XP needed for each level, starting from level 0. */
  levels: number[];
}

export interface Position { biome: string; x: number; y: number; facing: Direction }

/** The one tamed monster that fights beside the hero. */
export interface Pet { monster: string; hp: number }

/** The game being played. It lives in memory, and `save-file.ts` turns it into text. */
export interface Session {
  rng: Rng;
  classId: string;
  level: number;
  xp: number;
  hp: number;
  inventory: Record<string, number>;
  coins: number;
  pet: Pet | null;
  equipment: Equipment;
  position: Position;
  lastSafeHub: Position;
  /** Map of the current visit, for biomes that are generated. */
  generated: MapDef | null;
  /** Tiles, as "x,y", whose gathering node was used up during the current visit. */
  gathered: string[];
  /** Once-per-visit abilities already used. */
  spentPowers: string[];
  questItems: string[];
  completedBiomes: string[];
  /** Times a place was entered again since its key item was brought out. Missing until then. */
  returns: Record<string, number>;
  visited: string[];
  /** Ids of map monsters already beaten. */
  defeated: string[];
  /** Monster ids met at least once. */
  unlockedBestiary: string[];
  /** Repairs of the village the hero has already been told about. */
  repairsSeen: number;
  /** Biome where each monster was met first. */
  metIn: Record<string, string>;
  /** Pets that fell in battle, oldest first. */
  graves: Grave[];
  /** Monster ids beaten at least once, which reveals all their weaknesses. */
  beaten: string[];
  /** Weaknesses found by hitting them, per monster id. */
  foundWeaknesses: Record<string, string[]>;
  /** World map places the player knows about. */
  knownPlaces: string[];
  introSeen: boolean;
  summonsSeen: boolean;
  endingSeen: boolean;
  /** Set when the player wakes up after a defeat. */
  justRespawned: boolean;
}

export function createSession(data: GameData, rng: Rng = Math.random): Session {
  const cls = data.classes.commoner;
  const biome = data.biomes.village_outskirts;
  const start: Position = { biome: biome.id, ...data.maps[biome.map!].wake! };
  return {
    rng, classId: cls.id, level: 0, xp: 0, hp: classMaxHp(cls), inventory: { ...cls.inventory }, coins: 0, pet: null, equipment: { ...cls.equipment },
    position: { ...start }, lastSafeHub: { ...start }, generated: null, gathered: [], spentPowers: [], questItems: [], completedBiomes: [], returns: {}, visited: [biome.id], defeated: [], unlockedBestiary: [], repairsSeen: 0, metIn: {}, graves: [], beaten: [], foundWeaknesses: {},
    knownPlaces: [biome.id], introSeen: false, summonsSeen: false, endingSeen: false, justRespawned: false,
  };
}

export const maxHp = (s: Session, data: GameData): number => classMaxHp(data.classes[s.classId], s.level);

/** Total XP of the next level. Null at the last one, and at level 1 until a class is chosen. */
export function nextLevelXp(s: Session, data: GameData): number | null {
  return s.level >= 1 && !hasClass(s) ? null : (data.levels[s.level + 1] ?? null);
}

export const hasClass = (s: Session): boolean => s.classId !== 'commoner';

export const gearOf = (s: Session, data: GameData): ItemDef[] => Object.values(s.equipment).map((id) => data.items[id]);

export const petFighter = (s: Session, data: GameData): Fighter | null => (s.pet ? { ...monsterFighter(data.monsters[s.pet.monster], HEALTHY), hp: s.pet.hp } : null);

/** Takes a tamed monster as the only pet. The one before goes back to the wild. */
export function adopt(s: Session, data: GameData, monster: string, hp: number): void {
  // Fear leaves it, so it recovers up to half of its hit points.
  s.pet = { monster, hp: Math.max(hp, Math.ceil(data.monsters[monster].stats.hp / 2)) };
}

function healPet(s: Session, data: GameData): void {
  if (s.pet) s.pet.hp = data.monsters[s.pet.monster].stats.hp;
}

/** True once the last boss has fallen. The world stays open. */
export const gameCompleted = (s: Session, data: GameData): boolean => s.completedBiomes.some((id) => data.biomes[id].boss);

/** The permanent choice made at level 1: new gear, full HP and the next place on the map. */
export function chooseClass(s: Session, data: GameData, classId: string): void {
  const cls = data.classes[classId];
  if (!cls?.role_key) throw new Error(`${classId} is not a playable class`);
  if (s.level < 1 || hasClass(s)) throw new Error('A class can be chosen once, from level 1');
  s.classId = classId;
  s.equipment = { ...cls.equipment };
  s.coins += cls.coins ?? 0;
  s.hp = maxHp(s, data);
  markSafeHub(s, data);
  discoverNext(s, data);
}

/** Id of the place before or after the current one, if any. */
export function neighbour(s: Session, data: GameData, to: 'previous' | 'next'): string | undefined {
  return data.places[data.places.findIndex((p) => p.id === s.position.biome) + (to === 'next' ? 1 : -1)]?.id;
}

function discoverNext(s: Session, data: GameData): void {
  const next = neighbour(s, data, 'next');
  if (next && !s.knownPlaces.includes(next)) s.knownPlaces.push(next);
}

/** Works done in the village: the people finish one for each biome the hero completes. */
export const repairs = (s: Session): number => s.completedBiomes.length;

/** Texts of the works finished since the hero last saw the village, and marks them as seen. */
export function newRepairs(s: Session, map: MapDef): string[] {
  const done = repairs(s);
  const news = (map.repairs ?? []).slice(s.repairsSeen, done).map((r) => r.text_key);
  if (map.repairs) s.repairsSeen = done;
  return news;
}

/** The map the player is on. */
export function currentMap(s: Session, data: GameData): MapDef {
  const biome = data.biomes[s.position.biome];
  if (!biome.map) return harvested(s, s.generated!);
  const def = { ...data.maps[biome.map], ...(biome.legend ? { legend: biome.legend } : {}) };
  const { gate } = def;
  const now = hasClass(s) ? 'after_class' : 'before_class';
  const works = repairs(s);
  const present = <T extends Timed>(list: T[]): T[] => list.filter((e) => (!e.when || e.when === now) && works >= (e.from ?? 0) && works < (e.until ?? Infinity));
  const map = { ...def, objects: present(def.objects), examine: present(def.examine), places: present(def.places ?? []), spawns: present(def.spawns), npcs: present(def.npcs) };
  if (!hasClass(s)) return harvested(s, map);
  const patch = (row: string, y: number): string => (def.patches ?? []).filter((p) => p.y === y && works >= p.from).reduce((r, p) => r.slice(0, p.x) + p.tile + r.slice(p.x + 1), row);
  return harvested(s, { ...map, wake: def.inn ?? def.wake, rows: def.rows.map((r, y) => patch(gate ? r.replaceAll(gate.tile, gate.open) : r, y)) });
}

/** The map without the gathering nodes already used up. */
function harvested(s: Session, map: MapDef): MapDef {
  if (!s.gathered.length) return map;
  const rows = map.rows.map((r) => [...r]);
  for (const at of s.gathered) {
    const [x, y] = at.split(',').map(Number);
    rows[y][x] = map.legend[rows[y][x]].leaves!;
  }
  return { ...map, rows: rows.map((r) => r.join('')) };
}

/** A biome as it is now. The village changes once the player has a class. */
export function biomeNow(s: Session, data: GameData, id = s.position.biome): BiomeDef {
  const biome = data.biomes[id];
  return hasClass(s) ? { ...biome, ...biome.after_class } : biome;
}

/** Makes the current safe place the one where a defeated hero wakes up. */
function markSafeHub(s: Session, data: GameData): void {
  s.lastSafeHub = { biome: s.position.biome, ...currentMap(s, data).wake! };
}

/** Share of the first monsters and gathering nodes that each new entry in a finished place takes away. */
const FADING = 0.2;

/** Share of monsters and gathering nodes left in the current place, from 1 to 0. */
export const resourceShare = (s: Session): number => Math.max(0, 1 - FADING * (s.returns[s.position.biome] ?? 0));

/** Whether the hero has found the key item of a place. Safe places have none, so they are never finished and never fade. */
const finished = (s: Session, biome: BiomeDef): boolean => biome.quest_item !== undefined && s.questItems.includes(biome.quest_item);

/** Takes monsters and gathering nodes away from a place the hero keeps coming back to. */
function thinOut(s: Session, data: GameData): void {
  const share = resourceShare(s);
  if (share === 1) return;
  const lost = <T>(list: T[]): T[] => sample(list, list.length - Math.round(list.length * share), s.rng);
  const { map, legend } = data.biomes[s.position.biome];
  const def = s.generated ?? data.maps[map!];
  const nodes = def.rows.flatMap((row, y) => [...row].flatMap((c, x) => ((legend ?? def.legend)[c].node ? [`${x},${y}`] : [])));
  s.gathered = lost(nodes);
  if (!s.generated) return;
  const gone = lost(s.generated.spawns);
  s.generated = { ...s.generated, spawns: s.generated.spawns.filter((m) => !gone.includes(m)) };
}

/** Enters a biome. A generated one gets a new map, and its key item only if never found. Finished ones get emptier at every entry. */
export function travel(s: Session, data: GameData, biomeId: string, arrival: 'start' | 'end' = 'start'): void {
  const biome = data.biomes[biomeId];
  const { quest_item: item, generator, boss } = biome;
  if (finished(s, data.biomes[s.position.biome])) s.returns[s.position.biome] ??= 0;
  if (s.returns[biomeId] !== undefined) s.returns[biomeId]++;
  s.defeated = s.defeated.filter((id) => !id.startsWith(WILD_PREFIX));
  const found = s.completedBiomes.includes(biomeId) || (item !== undefined && s.questItems.includes(item));
  s.spentPowers = [];
  s.gathered = [];
  s.generated = generator ? generateMap(generator, s.rng, found ? {} : { questItem: item, boss }) : null;
  const map = s.generated ?? data.maps[biome.map!];
  s.position = { biome: biomeId, ...map[arrival] };
  thinOut(s, data);
  if (!biome.hub) return;
  markSafeHub(s, data);
  discoverNext(s, data);
}

/** A rest in a safe place brings back hit points and every ability, and makes it the place to wake up in. */
export function rest(s: Session, data: GameData): void {
  s.hp = maxHp(s, data);
  healPet(s, data);
  s.spentPowers = [];
  markSafeHub(s, data);
}

/** Why the player cannot travel to a known place from the map, or null. */
export function travelBlock(s: Session, placeId: string): 'here' | 'unvisited' | null {
  if (placeId === s.position.biome) return 'here';
  return s.visited.includes(placeId) ? null : 'unvisited';
}

/** True when the far exit of the current biome is still closed. */
export function exitLocked(s: Session, data: GameData): boolean {
  const { id, quest_item: item } = data.biomes[s.position.biome];
  return item !== undefined && !s.questItems.includes(item) && !s.completedBiomes.includes(id);
}

export function completeBiome(s: Session, data: GameData): void {
  const { biome } = s.position;
  if (!s.completedBiomes.includes(biome)) s.completedBiomes.push(biome);
  discoverNext(s, data);
}

/** Weaknesses the player knows, and whether some may be missing. */
export function knownWeaknesses(s: Session, monster: MonsterDef): { types: string[]; complete: boolean } {
  if (s.beaten.includes(monster.id)) return { types: monster.weaknesses, complete: true };
  return { types: s.foundWeaknesses[monster.id] ?? [], complete: false };
}

/** Adds experience. Returns true on a level up, which also restores HP. */
export function grantXp(s: Session, data: GameData, amount: number): boolean {
  const before = s.level;
  if (nextLevelXp(s, data) === null) return false;
  s.xp += amount;
  for (let next = nextLevelXp(s, data); next !== null && s.xp >= next; next = nextLevelXp(s, data)) s.level += 1;
  // Experience past the last reachable level is not kept.
  if (nextLevelXp(s, data) === null) s.xp = data.levels[s.level];
  if (s.level === before) return false;
  s.hp = maxHp(s, data);
  return true;
}

/** Brings a defeated hero back to the last safe place, with full HP. */
export function respawn(s: Session, data: GameData): void {
  s.hp = maxHp(s, data);
  healPet(s, data);
  s.position = { ...s.lastSafeHub };
  s.generated = null;
  s.gathered = [];
  s.spentPowers = [];
  thinOut(s, data);
  s.justRespawned = true;
}

let session: Session | null = null;

export function startSession(data: GameData): Session {
  // ?seed=N makes the dice repeatable, to reproduce a fight.
  const params = readShortcuts();
  const seed = params.get('seed');
  session = createSession(data, seed === null ? Math.random : seededRng(Number(seed)));
  // ?xp=N starts with that much experience, to test later chapters.
  grantXp(session, data, Number(params.get('xp')) || 0);
  return session;
}

export function endSession(): void {
  session = null;
}

/** Continues a game read from a save. */
export function setSession(next: Session): void {
  session = next;
}

export const activeSession = (): Session | null => session;

export function currentSession(): Session {
  if (!session) throw new Error('No active session');
  return session;
}
