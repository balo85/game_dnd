import type { Cloud, CloudUser, SaveSlot, SlotId } from './cloud';
import { CloudError } from './cloud';
import { Emitter } from './events';
import { readSave, SAVE_VERSION, sessionText, writeSave } from './save-file';
import { activeSession, setSession, type GameData, type Session } from './session';
import type { SettingsStore } from './settings';

/** The game being played, once it has a slot. */
interface ActiveSlot { slot: SlotId; name: string; savedAt: number }

/** The player's account and saved games. The online service loads in the background, so the game never waits for it. */
export class Saves {
  /** Fires when the player signs in or out, and when the service connects or fails. */
  readonly changed = new Emitter<void>();
  /** Text keys about automatic saves. They wait in `takeNotices` until a scene can show them. */
  readonly noticed = new Emitter<void>();
  private open: () => Promise<Cloud>;
  private data: GameData;
  private settings: SettingsStore;
  private cloud: Cloud | null = null;
  private connecting: Promise<Cloud> | null = null;
  private active: ActiveSlot | null = null;
  /** Session text of the last save or load. */
  private stored: string | null = null;
  private latest: string | null = null;
  private notices: string[] = [];
  /** Requests run one at a time, so a list always includes the save before it. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(open: () => Promise<Cloud>, data: GameData, settings: SettingsStore) {
    this.open = open;
    this.data = data;
    this.settings = settings;
  }

  /** Connects to the service. After a failure, the next call tries again. */
  connect(): Promise<Cloud> {
    this.connecting ??= this.open().then((cloud) => {
      this.cloud = cloud;
      cloud.changed.on((user) => {
        if (!user) this.active = null;
        this.changed.emit();
      });
      this.changed.emit();
      return cloud;
    }).catch((e: unknown) => {
      this.connecting = null;
      throw e instanceof CloudError ? e : new CloudError('offline', e);
    });
    return this.connecting;
  }

  get ready(): boolean {
    return this.cloud !== null;
  }

  get user(): CloudUser | null {
    return this.cloud?.user ?? null;
  }

  get activeSlot(): SlotId | null {
    return this.active?.slot ?? null;
  }

  /** Whether leaving now would lose progress. */
  get unsaved(): boolean {
    const s = activeSession();
    return s !== null && sessionText(s) !== this.stored;
  }

  /** Forgets the slot in use. Called when a game starts or ends. */
  release(): void {
    this.active = null;
    this.stored = null;
  }

  list(): Promise<SaveSlot[]> {
    return this.enqueue(async () => (await this.connect()).list());
  }

  remove(slot: SlotId): Promise<void> {
    return this.enqueue(async () => {
      await (await this.connect()).remove(slot);
      if (this.active?.slot !== slot) return;
      this.active = null;
      this.stored = null;
    });
  }

  /** Saves the current game in a slot, which later automatic saves then use. `seen` is the time of the game to replace. */
  save(s: Session, slot: SlotId, name: string, seen: number | null): Promise<void> {
    const text = sessionText(s);
    return this.enqueue(async () => {
      const { savedAt } = await (await this.connect()).save(slot, this.content(name, text), seen);
      this.active = { slot, name, savedAt };
      this.stored = text;
    });
  }

  /** Saves in the slot in use, if any, unless the player turned this off. Called only when the hero reaches another place. It never stops the game: a problem becomes a notice. */
  auto(s: Session): void {
    const { active, cloud } = this;
    const text = sessionText(s);
    if (!this.settings.value.autoSave || !active || !cloud?.user || text === this.stored) return;
    this.latest = text;
    void this.enqueue(async () => {
      // A newer automatic save is already waiting.
      if (this.latest !== text) return;
      try {
        active.savedAt = (await cloud.save(active.slot, this.content(active.name, text), active.savedAt)).savedAt;
        if (this.active === active) this.stored = text;
        this.notify('world.save.done');
      } catch (e) {
        const conflict = e instanceof CloudError && e.code === 'conflict';
        // Another device saved in this slot: the player decides from the menu which game to keep.
        if (conflict && this.active === active) this.active = null;
        this.notify(conflict ? 'world.save.conflict' : 'world.save.failed');
      }
    });
  }

  /** Makes a saved game the current one. Returns false when it cannot be read. */
  load({ slot, name, savedAt, state, version }: SaveSlot): boolean {
    const game = readSave(state, version, this.data);
    if (!game) return false;
    setSession(game.session);
    this.settings.set(game.settings);
    this.active = { slot, name, savedAt };
    this.stored = sessionText(game.session);
    return true;
  }

  takeNotices(): string[] {
    return this.notices.splice(0);
  }

  private content(name: string, text: string): { name: string; version: number; state: string } {
    return { name, version: SAVE_VERSION, state: writeSave(text, this.settings.value) };
  }

  private notify(key: string): void {
    this.notices.push(key);
    this.noticed.emit();
  }

  private enqueue<T>(run: () => Promise<T>): Promise<T> {
    const result = this.queue.then(run);
    this.queue = result.catch(() => {});
    return result;
  }
}
