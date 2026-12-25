import { beforeEach, describe, expect, test, vi } from 'vitest';
import { CloudError, type Cloud, type CloudUser, type SaveContent, type SaveSlot, type SlotId } from '../../src/core/cloud';
import { Emitter } from '../../src/core/events';
import { readSave, SAVE_VERSION, sessionText, writeSave } from '../../src/core/save-file';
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

/** The service in memory. `gate` holds back the answers. */
class MemoryCloud implements Partial<Cloud> {
  user: CloudUser | null = { email: 'ann@example.com', verified: true };
  changed = new Emitter<CloudUser | null>();
  slots = new Map<SlotId, SaveSlot>();
  writes = 0;
  failure: CloudError | null = null;
  gate: Promise<void> = Promise.resolve();

  async list(): Promise<SaveSlot[]> { return [...this.slots.values()]; }
  async save(slot: SlotId, content: SaveContent, seen: number | null): Promise<SaveSlot> {
    await this.gate;
    if (this.failure) throw this.failure;
    if ((this.slots.get(slot)?.savedAt ?? null) !== seen) throw new CloudError('conflict');
    const saved = { slot, ...content, savedAt: ++this.writes };
    this.slots.set(slot, saved);
    return saved;
  }
  async remove(slot: SlotId): Promise<void> { this.slots.delete(slot); }
}

describe('saved games', () => {
  let cloud: MemoryCloud;
  let saves: Saves;
  let s: Session;
  let settings: SettingsStore;

  beforeEach(async () => {
    cloud = new MemoryCloud();
    settings = new SettingsStore();
    saves = new Saves(async () => cloud as unknown as Cloud, data, settings);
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
    const [slot] = await saves.list();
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
    const [slot] = await saves.list();
    expect(JSON.parse(slot.state).session.coins).toBe(s.coins);
    expect(cloud.writes).toBeLessThanOrEqual(3);
  });

  test('a game saved by another device is not overwritten', async () => {
    await saves.save(s, '1', 'Ann', null);
    cloud.slots.set('1', { ...cloud.slots.get('1')!, name: 'Phone', savedAt: 99 });
    s.coins += 1;
    saves.auto(s);
    expect((await saves.list())[0].name).toBe('Phone');
    expect(saves.takeNotices()).toEqual(['world.save.conflict']);
    expect(saves.activeSlot).toBeNull();
    await expect(saves.save(s, '1', 'Ann', 1)).rejects.toMatchObject({ code: 'conflict' });
    await saves.save(s, '1', 'Ann', 99);
    expect(saves.activeSlot).toBe('1');
  });

  test('a failed automatic save is reported, and the next one tries again', async () => {
    await saves.save(s, '1', 'Ann', null);
    cloud.failure = new CloudError('offline');
    s.coins += 1;
    saves.auto(s);
    await saves.list();
    expect(saves.takeNotices()).toEqual(['world.save.failed']);
    expect(saves.unsaved).toBe(true);
    cloud.failure = null;
    saves.auto(s);
    await saves.list();
    expect(saves.unsaved).toBe(false);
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
    const [slot] = await saves.list();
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
    cloud.user = null;
    cloud.changed.emit(null);
    s.coins += 1;
    saves.auto(s);
    expect(await saves.list()).toHaveLength(1);
    expect(saves.activeSlot).toBeNull();
  });

  test('a failed connection can be tried again', async () => {
    let broken = true;
    const later = new Saves(async () => { if (broken) throw new Error('no network'); return cloud as unknown as Cloud; }, data, new SettingsStore());
    await expect(later.connect()).rejects.toMatchObject({ code: 'offline' });
    broken = false;
    await later.connect();
    expect(later.user?.email).toBe('ann@example.com');
  });
});
