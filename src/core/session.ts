import { classMaxHp } from '../rules/combat';
import type { BiomeDef, ClassDef, Equipment, ItemDef, Line, MapDef, MonsterDef, PlaceDef } from '../rules/data';
import { seededRng, type Rng } from '../rules/dice';
import type { Direction } from './input';
import { readShortcuts } from './shortcuts';

/** Highest level that exists so far. */
export const MAX_LEVEL = 1;

/** Content tables, indexed by id. */
export interface GameData {
  classes: Record<string, ClassDef>;
  items: Record<string, ItemDef>;
  monsters: Record<string, MonsterDef>;
  biomes: Record<string, BiomeDef>;
  maps: Record<string, MapDef>;
  dialogue: Record<string, Line[]>;
  places: PlaceDef[];
}

export interface Position { biome: string; x: number; y: number; facing: Direction }

/** Player session. Guest is the only mode, and it lives in memory. */
export interface Session {
  mode: 'guest';
  rng: Rng;
  classId: string;
  level: number;
  xp: number;
  hp: number;
  inventory: Record<string, number>;
  equipment: Equipment;
  position: Position;
  lastSafeHub: Position;
  /** Ids of map monsters already beaten. */
  defeated: string[];
  /** Monster ids met at least once. */
  unlockedBestiary: string[];
  /** Monster ids beaten at least once, which reveals all their weaknesses. */
  beaten: string[];
  /** Weaknesses found by hitting them, per monster id. */
  foundWeaknesses: Record<string, string[]>;
  /** World map places the player knows about. */
  knownPlaces: string[];
  introSeen: boolean;
  summonsSeen: boolean;
  /** Set when the player wakes up after a defeat. */
  justRespawned: boolean;
}

export function createSession(data: GameData, rng: Rng = Math.random): Session {
  const cls = data.classes.commoner;
  const biome = data.biomes.village_outskirts;
  const start: Position = { biome: biome.id, ...data.maps[biome.map].start };
  return {
    mode: 'guest', rng, classId: cls.id, level: 0, xp: 0, hp: classMaxHp(cls), inventory: { ...cls.inventory }, equipment: { ...cls.equipment },
    position: { ...start }, lastSafeHub: { ...start }, defeated: [], unlockedBestiary: [], beaten: [], foundWeaknesses: {},
    knownPlaces: [biome.id], introSeen: false, summonsSeen: false, justRespawned: false,
  };
}

export const hasClass = (s: Session): boolean => s.classId !== 'commoner';

export const gearOf = (s: Session, data: GameData): ItemDef[] => Object.values(s.equipment).map((id) => data.items[id]);

/** The permanent choice made at level 1: new gear, full HP and the next place on the map. */
export function chooseClass(s: Session, data: GameData, classId: string): void {
  const cls = data.classes[classId];
  if (!cls?.role_key) throw new Error(`${classId} is not a playable class`);
  if (s.level < 1 || hasClass(s)) throw new Error('A class can be chosen once, from level 1');
  s.classId = classId;
  s.equipment = { ...cls.equipment };
  s.hp = classMaxHp(cls);
  const next = data.places[data.places.findIndex((p) => p.id === s.position.biome) + 1];
  if (next && !s.knownPlaces.includes(next.id)) s.knownPlaces.push(next.id);
}

/** Weaknesses the player knows, and whether some may be missing. */
export function knownWeaknesses(s: Session, monster: MonsterDef): { types: string[]; complete: boolean } {
  if (s.beaten.includes(monster.id)) return { types: monster.weaknesses, complete: true };
  return { types: s.foundWeaknesses[monster.id] ?? [], complete: false };
}

/** Adds experience up to the level cap. Returns true on a level up, which also restores HP. */
export function grantXp(s: Session, cls: ClassDef, amount: number): boolean {
  if (s.level >= MAX_LEVEL || cls.xp_to_next === undefined) return false;
  s.xp = Math.min(cls.xp_to_next, s.xp + amount);
  if (s.xp < cls.xp_to_next) return false;
  s.level += 1;
  s.hp = classMaxHp(cls);
  return true;
}

/** Defeat costs nothing but the walk back: full HP at the last safe place. */
export function respawn(s: Session, cls: ClassDef): void {
  s.hp = classMaxHp(cls);
  s.position = { ...s.lastSafeHub };
  s.justRespawned = true;
}

let session: Session | null = null;

const warnBeforeUnload = (e: BeforeUnloadEvent): void => e.preventDefault();

export function startGuestSession(data: GameData): Session {
  // ?seed=N makes the dice repeatable, to reproduce a fight.
  const params = readShortcuts();
  const seed = params.get('seed');
  session = createSession(data, seed === null ? Math.random : seededRng(Number(seed)));
  // ?xp=N starts with that much experience, to test later chapters.
  grantXp(session, data.classes.commoner, Number(params.get('xp')) || 0);
  window.addEventListener('beforeunload', warnBeforeUnload);
  return session;
}

export function endSession(): void {
  session = null;
  window.removeEventListener('beforeunload', warnBeforeUnload);
}

export function currentSession(): Session {
  if (!session) throw new Error('No active session');
  return session;
}
