import type { Slot } from '../rules/data';
import type { Rng } from '../rules/dice';
import { GridMap } from '../rules/world';
import { suits } from './inventory';
import { createSession, currentMap, maxHp, type GameData, type Position, type Session } from './session';
import type { Settings } from './settings';

/** Raise it when an older game can no longer read what this one writes. */
export const SAVE_VERSION = 1;

/** When this version of the game was built. It tells a device with an older one that it has to update. */
export const BUILD = __BUILD_TIME__;

/** Settings that follow the player. Touch controls stay out, because they depend on the device. */
type SavedSettings = Omit<Settings, 'touch'>;
export interface LoadedGame { session: Session; settings: Partial<SavedSettings> }

/** The session as text. The dice are left out, because a function cannot be stored. */
export function sessionText(s: Session): string {
  const { rng: _, ...state } = s;
  return JSON.stringify(state);
}

export function writeSave(session: string, { touch: _, ...settings }: Readonly<Settings>): string {
  return `{"session":${session},"settings":${JSON.stringify(settings)},"build":${BUILD}}`;
}

/** Whether a save needs a newer version of the game: opening it with this one would throw away content that it does not know. */
export function needsUpdate(text: string, version: number, data: GameData): boolean {
  if (version > SAVE_VERSION) return true;
  try {
    const { session: s, build = 0 } = JSON.parse(text) as { session: Partial<Session>; build?: number };
    if (build <= BUILD) return false;
    const { items, biomes, monsters, classes } = data;
    const known = (table: object, ids: (string | undefined)[]): boolean => ids.every((id) => id === undefined || id in table);
    return !(known(items, [...Object.keys(s.inventory ?? {}), ...Object.values(s.equipment ?? {}), ...(s.questItems ?? [])])
      && known(biomes, [s.position?.biome, s.lastSafeHub?.biome, ...(s.visited ?? []), ...(s.knownPlaces ?? []), ...(s.graves ?? []).map((g) => g.biome)])
      && known(monsters, [s.pet?.monster, ...(s.graves ?? []).flatMap((g) => [g.monster, g.foe]), ...(s.unlockedBestiary ?? [])]) && known(classes, [s.classId]) && data.levels[s.level ?? 0] !== undefined);
  } catch {
    return false;
  }
}

/**
 * Reads a saved game, or returns null when this game cannot use it. Fields added after the save take
 * their starting value, and content that no longer exists is dropped.
 */
export function readSave(text: string, version: number, data: GameData, rng: Rng = Math.random): LoadedGame | null {
  if (needsUpdate(text, version, data)) return null;
  try {
    const { session: state, settings = {} } = JSON.parse(text) as { session: Partial<Session>; settings?: Partial<SavedSettings> };
    if (!state?.classId || !state.position) return null;
    const s: Session = { ...createSession(data, rng), ...state, rng };
    if (!data.classes[s.classId] || !data.biomes[s.position.biome] || !data.biomes[s.lastSafeHub.biome]?.map || data.levels[s.level] === undefined) return null;
    s.inventory = Object.fromEntries(Object.entries(s.inventory).filter(([id]) => data.items[id]));
    s.equipment = Object.fromEntries(Object.entries(s.equipment).filter(([, id]) => data.items[id])) as Session['equipment'];
    // Each class has its own gear: what does not suit the hero goes from the body to the bag.
    for (const [slot, id] of Object.entries(s.equipment) as [Slot, string][]) if (!suits(s, data.items[id])) {
      delete s.equipment[slot];
      s.inventory[id] = (s.inventory[id] ?? 0) + 1;
    }
    // Completed places without a count start to fade at the next entry.
    s.returns = { ...Object.fromEntries(s.completedBiomes.map((id) => [id, 0])), ...s.returns };
    s.equipment.weapon ??= data.classes[s.classId].equipment.weapon;
    if (s.pet && !data.monsters[s.pet.monster]) s.pet = null;
    s.graves = s.graves.filter((g) => data.monsters[g.monster] && data.monsters[g.foe] && data.biomes[g.biome]);
    s.hp = Math.min(Math.max(1, s.hp), maxHp(s, data));
    if (!stands(s, data)) {
      s.position = { ...s.lastSafeHub } satisfies Position;
      s.generated = null;
      s.gathered = [];
    }
    return { session: s, settings };
  } catch (e) {
    console.warn('Unreadable saved game', e);
    return null;
  }
}

/** Whether the hero is on a free tile. A map can change after the game was saved. */
function stands(s: Session, data: GameData): boolean {
  if (!data.biomes[s.position.biome].map && !s.generated) return false;
  return !new GridMap(currentMap(s, data)).blocked(s.position.x, s.position.y);
}
