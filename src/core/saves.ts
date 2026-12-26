import type { Cloud, CloudErrorCode, CloudUser, SaveSlot, SlotId } from './cloud';
import { CloudError, SLOTS } from './cloud';
import { Emitter } from './events';
import { GUEST, type LocalSave, type LocalSaves } from './local-saves';
import { readSave, SAVE_VERSION, sessionText, writeSave } from './save-file';
import { activeSession, setSession, type GameData, type Session } from './session';
import type { SettingsStore } from './settings';

/** The game being played, once it has a slot. */
interface ActiveSlot { owner: string; slot: SlotId; name: string; savedAt: number; base: number | null }

/** A saved game in the list. `online` is set when the account holds another version of it, and the player has to choose one. */
export interface SavedGame extends LocalSave { online: SaveSlot | null }
/** `problem` tells why the list shows only what is on this device. */
export interface SaveList { games: SavedGame[]; problem: CloudErrorCode | null }
/** Where a game was saved: on this device only, or in the account too. */
export type SavedWhere = 'device' | 'account';

/** Longest wait for an answer, in milliseconds. A weak signal must not hold the game back. */
const PATIENCE = 12_000;

const problemOf = (e: unknown): CloudErrorCode => (e instanceof CloudError ? e.code : 'unknown');

/**
 * The player's account and saved games. Every game is saved on this device first, so it can be played
 * offline. With an account it is then uploaded, at once or as soon as the network is back. The online
 * service loads in the background, so the game never waits for it.
 */
export class Saves {
  /** Fires when the player signs in or out, when the service connects or fails, and when the first game of a guest is saved. */
  readonly changed = new Emitter<void>();
  /** Text keys about automatic saves. They wait in `takeNotices` until a scene can show them. */
  readonly noticed = new Emitter<void>();
  /** Whether this device holds games saved without an account. */
  guestGames = false;
  private open: () => Promise<Cloud>;
  private local: LocalSaves;
  private data: GameData;
  private settings: SettingsStore;
  private cloud: Cloud | null = null;
  private connecting: Promise<Cloud> | null = null;
  private active: ActiveSlot | null = null;
  /** Session text of the last save or load. */
  private stored: string | null = null;
  private latest: string | null = null;
  private notices: string[] = [];
  /** Account whose games were last matched with the online ones. */
  private synced: string | null = null;
  /** Requests run one at a time, so a list always includes the save before it. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(open: () => Promise<Cloud>, local: LocalSaves, data: GameData, settings: SettingsStore) {
    this.open = open;
    this.local = local;
    this.data = data;
    this.settings = settings;
    void this.enqueue(() => this.countGuestGames()).catch(() => {});
  }

  /** Connects to the service. After a failure, the next call tries again. */
  connect(): Promise<Cloud> {
    this.connecting ??= this.open().then((cloud) => {
      this.cloud = cloud;
      cloud.changed.on(() => this.userChanged());
      this.userChanged();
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

  /** The games of the player, matched with the online ones when the service answers. */
  list(): Promise<SaveList> {
    return this.enqueue(async () => {
      const owner = await this.owner();
      let clashes = new Map<SlotId, SaveSlot>();
      let problem: CloudErrorCode | null = null;
      if (owner !== GUEST) {
        try {
          clashes = await this.exchange(owner);
        } catch (e) {
          problem = problemOf(e);
        }
      }
      return { games: (await this.local.all(owner)).map((g) => ({ ...g, online: clashes.get(g.slot) ?? null })), problem };
    });
  }

  /** Uploads what waits on this device and gets the games saved elsewhere. Problems wait for the next time. */
  sync(): Promise<void> {
    return this.enqueue(async () => {
      const owner = this.account;
      if (owner !== null) await this.exchange(owner);
    }).catch(() => {});
  }

  remove(slot: SlotId): Promise<void> {
    return this.enqueue(async () => {
      const owner = await this.owner();
      const game = await this.local.get(owner, slot);
      const onlyHere = game?.pending && game.base === null && game.sent === null;
      if (owner !== GUEST && !onlyHere) await this.online((cloud) => cloud.remove(slot));
      await this.local.remove(owner, slot);
      if (owner === GUEST) await this.countGuestGames();
      if (this.active?.owner !== owner || this.active.slot !== slot) return;
      this.release();
    });
  }

  /** Saves the current game in a slot, which later automatic saves then use. `seen` is the time of the game to replace. */
  save(s: Session, slot: SlotId, name: string, seen: number | null): Promise<SavedWhere> {
    const text = sessionText(s);
    return this.enqueue(async () => {
      const owner = await this.owner();
      const before = await this.local.get(owner, slot);
      if ((before?.savedAt ?? null) !== seen) throw new CloudError('conflict');
      const durable = await this.local.durable();
      if (owner === GUEST && !durable) throw new CloudError('storage');
      const mine = this.record(owner, slot, name, text, before);
      await this.local.put(mine);
      let where: SavedWhere = 'device';
      if (owner === GUEST) await this.countGuestGames();
      else {
        try {
          await this.upload(mine);
          where = 'account';
        } catch (e) {
          // The game on this device stays, unless another device used the slot meanwhile.
          if (durable && problemOf(e) !== 'conflict') console.warn('Saved on this device only', e);
          else {
            await (before ? this.local.put(before) : this.local.remove(owner, slot));
            throw e;
          }
        }
      }
      const { savedAt, base } = (await this.local.get(owner, slot))!;
      this.active = { owner, slot, name, savedAt, base };
      this.stored = text;
      return where;
    });
  }

  /** Saves in the slot in use, if any, unless the player turned this off. Called only when the hero reaches another place. It never stops the game: a problem becomes a notice. */
  auto(s: Session): void {
    const { active } = this;
    const text = sessionText(s);
    if (!this.settings.value.autoSave || !active || text === this.stored) return;
    this.latest = text;
    void this.enqueue(async () => {
      // A newer automatic save is already waiting, or the player moved to another game.
      if (this.latest !== text || this.active !== active) return;
      try {
        this.notify(await this.saveAgain(active, text));
      } catch (e) {
        console.warn('Automatic save failed', e);
        this.stored = null;
        this.notify('world.save.failed');
      }
    });
  }

  /** Keeps one of the two versions of a game: the one on this device or the online one. */
  choose({ online, ...game }: SavedGame, keep: 'device' | 'online'): Promise<void> {
    return this.enqueue(async () => {
      if (!online) return;
      const { owner, slot } = game;
      if (keep === 'device') {
        const mine = { ...game, base: online.savedAt, sent: null };
        await this.local.put(mine);
        if (this.active?.owner === owner && this.active.slot === slot) this.active.base = mine.base;
        await this.upload(mine);
        return;
      }
      await this.settle(owner, online);
      // The game in progress continues the other version, so it must not save over this one.
      if (this.active?.owner === owner && this.active.slot === slot) this.release();
    });
  }

  /** Moves the games saved without an account to the free slots of the account. Returns how many found no room. */
  adoptGuestGames(): Promise<number> {
    return this.enqueue(async () => {
      const owner = this.account;
      if (owner === null) throw new CloudError('unverified');
      const taken = new Set((await this.local.all(owner)).map((g) => g.slot));
      let left = 0;
      for (const game of await this.local.all(GUEST)) {
        const slot = [game.slot, ...SLOTS].find((id) => !taken.has(id));
        if (!slot) {
          left++;
          continue;
        }
        taken.add(slot);
        await this.local.put({ ...game, owner, slot, base: null, sent: null, pending: true });
        await this.local.remove(GUEST, game.slot);
      }
      await this.countGuestGames();
      return left;
    });
  }

  /** Leaves the account and takes its games off this device. The ones not uploaded yet stay, hidden, until the same player comes back. */
  signOut(): Promise<void> {
    return this.enqueue(async () => {
      const cloud = await this.connect();
      const owner = this.account;
      if (owner !== null) await this.exchange(owner).catch(() => {});
      await cloud.signOut();
      if (owner === null) return;
      for (const g of await this.local.all(owner)) if (!g.pending) await this.local.remove(owner, g.slot);
    });
  }

  /** Deletes the account with all its games, here and online. */
  deleteAccount(): Promise<void> {
    return this.enqueue(async () => {
      const cloud = await this.connect();
      const owner = cloud.user?.id;
      await cloud.deleteAccount();
      if (owner !== undefined) for (const g of await this.local.all(owner)) await this.local.remove(owner, g.slot);
    });
  }

  /** Makes a saved game the current one. Returns false when it cannot be read. */
  load({ owner, slot, name, savedAt, base, state, version }: LocalSave): boolean {
    const game = readSave(state, version, this.data);
    if (!game) return false;
    setSession(game.session);
    this.settings.set(game.settings);
    this.active = { owner, slot, name, savedAt, base };
    this.stored = sessionText(game.session);
    return true;
  }

  takeNotices(): string[] {
    return this.notices.splice(0);
  }

  /** Account that can save online, or null. */
  private get account(): string | null {
    const { user } = this;
    return user?.verified ? user.id : null;
  }

  /** Whose games the player sees. Without an account, or while its address is not verified, the ones of a guest. */
  private async owner(): Promise<string> {
    await this.connect().catch(() => {});
    return this.account ?? GUEST;
  }

  private userChanged(): void {
    const { account } = this;
    if (this.active && this.active.owner !== (account ?? GUEST)) this.active = null;
    if (account !== this.synced) {
      this.synced = account;
      if (account !== null) void this.sync();
    }
    this.changed.emit();
  }

  private async countGuestGames(): Promise<void> {
    const some = (await this.local.all(GUEST)).length > 0;
    if (some === this.guestGames) return;
    this.guestGames = some;
    this.changed.emit();
  }

  /** The current game as it goes on this device, in place of `before`. */
  private record(owner: string, slot: SlotId, name: string, text: string, before: LocalSave | undefined, base = before?.base ?? null): LocalSave {
    return {
      owner, slot, name, version: SAVE_VERSION, state: writeSave(text, this.settings.value),
      savedAt: Math.max(Date.now(), (before?.savedAt ?? 0) + 1), base, pending: owner !== GUEST, sent: before?.sent ?? null,
    };
  }

  /** Saves over the game in use. Returns the notice for the player. */
  private async saveAgain(active: ActiveSlot, text: string): Promise<string> {
    const { owner, slot, name } = active;
    const before = await this.local.get(owner, slot);
    if (before && before.savedAt !== active.savedAt && (owner === GUEST || before.pending)) {
      // Another window saved in this slot: the player decides from the menu which game to keep.
      this.active = null;
      return 'world.save.conflict';
    }
    const mine = this.record(owner, slot, name, text, before, before?.pending ? before.base : active.base);
    await this.local.put(mine);
    active.savedAt = mine.savedAt;
    this.stored = text;
    if (owner === GUEST) return 'world.save.done';
    try {
      if (before?.pending) return (await this.exchange(owner)).has(slot) ? 'world.save.conflict' : 'world.save.done';
      await this.upload(mine);
      return 'world.save.done';
    } catch (e) {
      if (problemOf(e) === 'conflict') return 'world.save.conflict';
      if (await this.local.durable()) return 'world.save.device';
      throw e;
    }
  }

  /** Matches the games of an account with the online ones. Returns the online version of those changed on both sides. */
  private async exchange(owner: string): Promise<Map<SlotId, SaveSlot>> {
    const online = new Map((await this.online((cloud) => cloud.list())).map((g) => [g.slot, g]));
    const mine = new Map((await this.local.all(owner)).map((g) => [g.slot, g]));
    const clashes = new Map<SlotId, SaveSlot>();
    for (const slot of SLOTS) {
      const here = mine.get(slot);
      const there = online.get(slot);
      if (!here?.pending) {
        if (there && there.savedAt !== here?.savedAt) await this.local.put({ ...there, owner, base: there.savedAt, pending: false, sent: null });
        else if (here && !there) await this.local.remove(owner, slot);
      } else if (there && there.state === here.state && there.name === here.name) await this.settle(owner, there);
      else if (there && there.savedAt !== here.base && there.state !== here.sent) clashes.set(slot, there);
      else await this.upload({ ...here, base: there?.savedAt ?? null });
    }
    return clashes;
  }

  /** Sends a game to the account. */
  private async upload(mine: LocalSave): Promise<void> {
    const { owner, slot, name, version, state, base } = mine;
    await this.local.put({ ...mine, sent: state });
    await this.settle(owner, await this.online((cloud) => cloud.save(slot, { name, version, state }, base)));
  }

  /** Records that this device and the account hold the same game. */
  private async settle(owner: string, saved: SaveSlot): Promise<void> {
    const before = await this.local.get(owner, saved.slot);
    await this.local.put({ ...saved, owner, base: saved.savedAt, pending: false, sent: null });
    const { active } = this;
    if (active?.owner !== owner || active.slot !== saved.slot || active.savedAt !== before?.savedAt) return;
    active.savedAt = saved.savedAt;
    active.base = saved.savedAt;
  }

  /** Runs a request, without waiting for an answer that cannot come. */
  private async online<T>(run: (cloud: Cloud) => Promise<T>): Promise<T> {
    if (navigator.onLine === false) throw new CloudError('offline');
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new CloudError('offline')), PATIENCE); });
    try {
      return await Promise.race([this.connect().then(run), late]);
    } finally {
      clearTimeout(timer);
    }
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
