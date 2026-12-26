import { beforeEach, describe, expect, test, vi } from 'vitest';
import { CloudError, SLOTS, type Cloud, type CloudUser, type SaveContent, type SaveSlot, type SlotId } from '../../src/core/cloud';
import { Emitter } from '../../src/core/events';
import { GUEST, MemorySaves } from '../../src/core/local-saves';
import { BUILD, needsUpdate, readSave, SAVE_VERSION, sessionText, writeSave } from '../../src/core/save-file';
import { Saves } from '../../src/core/saves';
import { adopt, currentSession, setSession, travel, type Session } from '../../src/core/session';
import { DEFAULT_SETTINGS, SettingsStore } from '../../src/core/settings';
import { walkThere } from '../../src/core/shortcuts';
import { GridMap } from '../../src/rules/world';
import { seededRng } from '../../src/rules/dice';
import { data } from './data';
import { heroAt } from './journey';

const stateOf = (s: Session) => JSON.parse(sessionText(s));
const roundTrip = (s: Session) => readSave(writeSave(sessionText(s), DEFAULT_SETTINGS), SAVE_VERSION, data)!;

/** A hero on a generated map, on a free tile. */
function explorer(place = 'whispering_woods'): Session {
  const s = heroAt(seededRng(5), 'wizard', 3);
  travel(s, data, 'whispering_woods');
  if (place !== 'whispering_woods') walkThere(s, data, place);
  return s;
}

describe('save file', () => {
  test('a game continues exactly where it was, in every place', () => {
    for (const { id } of data.places.slice(1)) {
      const s = explorer(id);
      adopt(s, data, 'wolf', 5);
      s.gathered = [];
      s.foundWeaknesses = { wolf: ['fire'] };
      expect(stateOf(roundTrip(s).session), id).toEqual(stateOf(s));
    }
  });

  test('a save stays far below the size limit of the database', () => {
    for (const { id } of data.places.slice(1)) expect(writeSave(sessionText(explorer(id)), DEFAULT_SETTINGS).length).toBeLessThan(20_000);
  });

  test('sound and speed are kept, touch controls are not', () => {
    const { settings } = readSave(writeSave(sessionText(explorer()), { ...DEFAULT_SETTINGS, speed: 2, musicOn: false, touch: 'on' }), SAVE_VERSION, data)!;
    expect(settings).toMatchObject({ speed: 2, musicOn: false });
    expect(settings).not.toHaveProperty('touch');
  });

  test('fields missing from an older save take their starting value', () => {
    const state = stateOf(explorer());
    delete state.pet;
    delete state.endingSeen;
    const { session } = readSave(JSON.stringify({ session: state }), 1, data)!;
    expect(session.pet).toBeNull();
    expect(session.endingSeen).toBe(false);
  });

  test('gear for another class moves to the bag', () => {
    const s = explorer();
    Object.assign(s.equipment, { weapon: 'greatsword', chest: 'plate' });
    const { session } = roundTrip(s);
    expect(session.equipment).toMatchObject({ weapon: data.classes.wizard.equipment.weapon });
    expect(session.equipment.chest).toBeUndefined();
    expect(session.inventory).toMatchObject({ greatsword: 1, plate: 1 });
  });

  test('content that no longer exists is dropped', () => {
    const s = explorer();
    Object.assign(s.inventory, { old_relic: 2 });
    s.equipment.weapon = 'old_sword';
    s.pet = { monster: 'old_beast', hp: 3 };
    const { session } = roundTrip(s);
    expect(session.inventory).not.toHaveProperty('old_relic');
    expect(data.items[session.equipment.weapon!]).toBeDefined();
    expect(session.pet).toBeNull();
  });

  test('a hero inside a wall goes back to the last safe place', () => {
    const s = explorer();
    const wall = new GridMap(s.generated!);
    outer: for (let y = 0; y < wall.height; y++) for (let x = 0; x < wall.width; x++) if (wall.blocked(x, y)) { Object.assign(s.position, { x, y }); break outer; }
    const { session } = roundTrip(s);
    expect(session.position).toEqual(s.lastSafeHub);
    expect(session.generated).toBeNull();
  });

  test('damaged and newer saves are refused', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const text = writeSave(sessionText(explorer()), DEFAULT_SETTINGS);
    expect(readSave(text, SAVE_VERSION + 1, data)).toBeNull();
    expect(readSave(text.slice(0, 200), 1, data)).toBeNull();
    expect(readSave('{}', 1, data)).toBeNull();
    expect(readSave(JSON.stringify({ session: { ...stateOf(explorer()), classId: 'bard' } }), 1, data)).toBeNull();
  });
});

describe('a save from a newer version of the game', () => {
  const newer = (change: (s: any) => void) => {
    const game = JSON.parse(writeSave(sessionText(explorer()), DEFAULT_SETTINGS));
    change(game.session);
    return JSON.stringify({ ...game, build: BUILD + 1 });
  };

  test('opens when this version knows everything in it', () => {
    const text = newer(() => {});
    expect(needsUpdate(text, SAVE_VERSION, data)).toBe(false);
    expect(readSave(text, SAVE_VERSION, data)).not.toBeNull();
  });

  test('asks for the update instead of losing what is new', () => {
    const changes: ((s: any) => void)[] = [
      (s) => { s.inventory.new_relic = 1; }, (s) => { s.equipment.weapon = 'new_sword'; }, (s) => { s.pet = { monster: 'new_beast', hp: 3 }; },
      (s) => { s.position.biome = 'new_place'; }, (s) => { s.classId = 'bard'; }, (s) => { s.level = 99; },
    ];
    for (const change of changes) {
      expect(needsUpdate(newer(change), SAVE_VERSION, data), change.toString()).toBe(true);
      expect(readSave(newer(change), SAVE_VERSION, data)).toBeNull();
    }
  });
});

/** The service in memory. `gate` holds back the answers. */
class MemoryCloud implements Partial<Cloud> {
  user: CloudUser | null = { id: 'ann', email: 'ann@example.com', verified: true };
  changed = new Emitter<CloudUser | null>();
  slots = new Map<SlotId, SaveSlot>();
  writes = 0;
  failure: CloudError | null = null;
  gate: Promise<void> = Promise.resolve();

  async list(): Promise<SaveSlot[]> {
    if (this.failure) throw this.failure;
    return [...this.slots.values()];
  }
  async save(slot: SlotId, content: SaveContent, seen: number | null): Promise<SaveSlot> {
    await this.gate;
    if (this.failure) throw this.failure;
    if ((this.slots.get(slot)?.savedAt ?? null) !== seen) throw new CloudError('conflict');
    const saved = { slot, ...content, savedAt: ++this.writes };
    this.slots.set(slot, saved);
    return saved;
  }
  async remove(slot: SlotId): Promise<void> {
    if (this.failure) throw this.failure;
    this.slots.delete(slot);
  }
  async signOut(): Promise<void> { this.become(null); }
  become(user: CloudUser | null): void {
    this.user = user;
    this.changed.emit(user);
  }
}

describe('saved games', () => {
  const offline = new CloudError('offline');
  const coins = (g: { state: string }): number => JSON.parse(g.state).session.coins;
  let local: MemorySaves;
  let cloud: MemoryCloud;
  let saves: Saves;
  let s: Session;
  let settings: SettingsStore;

  beforeEach(async () => {
    cloud = new MemoryCloud();
    settings = new SettingsStore();
    local = new MemorySaves(true);
    saves = new Saves(async () => cloud as unknown as Cloud, local, data, settings);
    s = explorer();
    setSession(s);
    await saves.connect();
  });

  test('nothing is saved by itself until the player picks a slot', async () => {
    saves.auto(s);
    await saves.list();
    expect(cloud.writes).toBe(0);
    expect(saves.unsaved).toBe(true);
  });

  test('after a save, progress goes to the same slot', async () => {
    await saves.save(s, '2', 'Ann', null);
    expect(saves.unsaved).toBe(false);
    s.coins += 7;
    expect(saves.unsaved).toBe(true);
    saves.auto(s);
    const { games: [slot] } = await saves.list();
    expect(slot).toMatchObject({ slot: '2', name: 'Ann' });
    expect(JSON.parse(slot.state).session.coins).toBe(s.coins);
    expect(saves.unsaved).toBe(false);
    expect(saves.takeNotices()).toEqual(['world.save.done']);
  });

  test('automatic saves waiting in line are merged into the newest', async () => {
    await saves.save(s, '1', 'Ann', null);
    let open = (): void => {};
    cloud.gate = new Promise((resolve) => { open = resolve; });
    for (let i = 0; i < 4; i++) {
      s.coins += 1;
      saves.auto(s);
      await Promise.resolve();
    }
    open();
    const { games: [slot] } = await saves.list();
    expect(JSON.parse(slot.state).session.coins).toBe(s.coins);
    expect(cloud.writes).toBeLessThanOrEqual(3);
  });

  test('a game changed on another device is never replaced without asking', async () => {
    await saves.save(s, '1', 'Ann', null);
    cloud.slots.set('1', { ...cloud.slots.get('1')!, name: 'Phone', savedAt: 99 });
    s.coins += 1;
    saves.auto(s);
    const { games: [game] } = await saves.list();
    expect(saves.takeNotices()).toEqual(['world.save.conflict']);
    expect(coins(game)).toBe(s.coins);
    expect(game.online).toMatchObject({ name: 'Phone', savedAt: 99 });
    expect(cloud.slots.get('1')!.name).toBe('Phone');

    await saves.choose(game, 'device');
    expect(coins(cloud.slots.get('1')!)).toBe(s.coins);
    expect((await saves.list()).games[0]).toMatchObject({ pending: false, online: null });
  });

  test('keeping the online version drops the one on this device', async () => {
    await saves.save(s, '1', 'Ann', null);
    cloud.slots.set('1', { ...cloud.slots.get('1')!, name: 'Phone', savedAt: 99 });
    s.coins += 1;
    saves.auto(s);
    await saves.choose((await saves.list()).games[0], 'online');
    expect((await saves.list()).games).toMatchObject([{ name: 'Phone', pending: false, online: null }]);
    expect(saves.activeSlot).toBeNull();
  });

  test('a manual save stops when the slot changed elsewhere', async () => {
    await saves.save(s, '1', 'Ann', null);
    const { games: [mine] } = await saves.list();
    cloud.slots.set('1', { ...cloud.slots.get('1')!, name: 'Phone', savedAt: 99 });
    await expect(saves.save(s, '1', 'New', mine.savedAt)).rejects.toMatchObject({ code: 'conflict' });
    expect((await saves.list()).games).toMatchObject([{ name: 'Phone', online: null }]);
  });

  test('without a network the game is saved here, and goes online later', async () => {
    cloud.failure = offline;
    expect(await saves.save(s, '1', 'Ann', null)).toBe('device');
    s.coins += 1;
    saves.auto(s);
    expect(await saves.list()).toMatchObject({ problem: 'offline', games: [{ name: 'Ann', pending: true }] });
    expect(saves.takeNotices()).toEqual(['world.save.device']);
    expect(saves.unsaved).toBe(false);
    cloud.failure = null;
    await saves.sync();
    expect(coins(cloud.slots.get('1')!)).toBe(s.coins);
    expect(await saves.list()).toMatchObject({ problem: null, games: [{ pending: false }] });
    s.coins += 1;
    saves.auto(s);
    await saves.list();
    expect(coins(cloud.slots.get('1')!)).toBe(s.coins);
    expect(saves.takeNotices()).toEqual(['world.save.done']);
  });

  test('an upload whose answer was lost is not a conflict', async () => {
    const save = cloud.save.bind(cloud);
    cloud.save = async (...args) => {
      await save(...args);
      throw offline;
    };
    await saves.save(s, '1', 'Ann', null);
    cloud.save = save;
    s.coins += 1;
    saves.auto(s);
    expect((await saves.list()).games).toMatchObject([{ pending: false, online: null }]);
    expect(coins(cloud.slots.get('1')!)).toBe(s.coins);
  });

  test('a game deleted elsewhere leaves this device, unless it has new progress', async () => {
    await saves.save(s, '1', 'Ann', null);
    await saves.save(s, '2', 'Bob', null);
    s.coins += 1;
    cloud.failure = offline;
    saves.auto(s);
    await saves.list();
    cloud.failure = null;
    cloud.slots.clear();
    expect((await saves.list()).games).toMatchObject([{ name: 'Bob', pending: false }]);
    expect([...cloud.slots.keys()]).toEqual(['2']);
  });

  test('a guest saves on this device, and the games follow into the account', async () => {
    cloud.slots.set('1', { slot: '1', name: 'Online', version: 1, state: '{}', savedAt: 5 });
    cloud.become(null);
    expect(await saves.save(s, '1', 'Guest', null)).toBe('device');
    expect(cloud.writes).toBe(0);
    expect(saves.guestGames).toBe(true);
    expect((await saves.list()).games).toMatchObject([{ owner: GUEST, pending: false }]);
    cloud.become({ id: 'ann', email: 'ann@example.com', verified: true });
    expect(saves.activeSlot).toBeNull();
    await saves.list();
    expect(await saves.adoptGuestGames()).toBe(0);
    expect(saves.guestGames).toBe(false);
    expect((await saves.list()).games.map((g) => `${g.slot} ${g.name}`).sort()).toEqual(['1 Online', '2 Guest']);
    expect(cloud.slots.get('2')!.name).toBe('Guest');
  });

  test('games of a guest wait when the account has no room', async () => {
    cloud.become(null);
    await saves.save(s, '1', 'Guest', null);
    for (const slot of SLOTS) cloud.slots.set(slot, { slot, name: 'Full', version: 1, state: '{}', savedAt: 5 });
    cloud.become({ id: 'ann', email: 'ann@example.com', verified: true });
    await saves.list();
    expect(await saves.adoptGuestGames()).toBe(1);
    expect(saves.guestGames).toBe(true);
  });

  test('signing out removes the games of the account, but never progress that is only here', async () => {
    await saves.save(s, '1', 'Ann', null);
    cloud.failure = offline;
    await saves.save(s, '2', 'Bob', null);
    await saves.signOut();
    expect((await saves.list()).games).toEqual([]);
    expect(await local.all('ann')).toMatchObject([{ name: 'Bob', pending: true }]);
    cloud.failure = null;
    cloud.become({ id: 'ann', email: 'ann@example.com', verified: true });
    expect((await saves.list()).games).toHaveLength(2);
  });

  test('a device that keeps nothing reports a failed save', async () => {
    saves = new Saves(async () => cloud as unknown as Cloud, new MemorySaves(), data, settings);
    await saves.connect();
    await saves.save(s, '1', 'Ann', null);
    cloud.failure = offline;
    s.coins += 1;
    saves.auto(s);
    await saves.list();
    expect(saves.takeNotices()).toEqual(['world.save.failed']);
    expect(saves.unsaved).toBe(true);
    cloud.failure = null;
    cloud.become(null);
    await expect(saves.save(s, '1', 'Guest', null)).rejects.toMatchObject({ code: 'storage' });
  });

  test('automatic saves can be turned off', async () => {
    await saves.save(s, '1', 'Ann', null);
    settings.set({ autoSave: false });
    s.coins += 1;
    saves.auto(s);
    await saves.list();
    expect(cloud.writes).toBe(1);
    expect(saves.unsaved).toBe(true);
    settings.set({ autoSave: true });
    saves.auto(s);
    await saves.list();
    expect(cloud.writes).toBe(2);
  });

  test('a loaded game becomes the current one, with its slot', async () => {
    await saves.save(s, '3', 'Ann', null);
    const { games: [slot] } = await saves.list();
    saves.release();
    setSession(heroAt(seededRng(1), 'cleric', 1));
    expect(saves.load(slot)).toBe(true);
    expect(currentSession().classId).toBe('wizard');
    expect(saves.activeSlot).toBe('3');
    expect(saves.unsaved).toBe(false);
  });

  test('deleting the slot in use, or signing out, stops the automatic saves', async () => {
    await saves.save(s, '1', 'Ann', null);
    await saves.remove('1');
    expect(saves.activeSlot).toBeNull();
    await saves.save(s, '2', 'Ann', null);
    const { writes } = cloud;
    await saves.signOut();
    s.coins += 1;
    saves.auto(s);
    await saves.list();
    expect(cloud.writes).toBe(writes);
    expect(saves.activeSlot).toBeNull();
  });

  test('a failed connection can be tried again', async () => {
    let broken = true;
    const later = new Saves(async () => { if (broken) throw new Error('no network'); return cloud as unknown as Cloud; }, new MemorySaves(), data, new SettingsStore());
    await expect(later.connect()).rejects.toMatchObject({ code: 'offline' });
    broken = false;
    await later.connect();
    expect(later.user?.email).toBe('ann@example.com');
  });
});
