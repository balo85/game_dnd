import { CloudError, type Cloud, type CloudUser, type SaveContent, type SaveSlot, type SlotId } from './cloud';
import { Emitter } from './events';

interface Account { password: string; verified: boolean; slots: Partial<Record<SlotId, SaveSlot>> }
interface Store { signedIn: string | null; offline: boolean; accounts: Record<string, Account> }

const KEY = 'fake-cloud';
/** Accounts whose address starts like this are not in the tester list. */
const STRANGER = 'stranger';

/** Stand-in for the online service in the browser tests. It lives in local storage, where a test can change it. */
export class FakeCloud implements Cloud {
  readonly changed = new Emitter<CloudUser | null>();

  get user(): CloudUser | null {
    const { signedIn, accounts } = this.read();
    return signedIn === null ? null : { id: signedIn, email: signedIn, verified: accounts[signedIn].verified };
  }

  async signInWithGoogle(): Promise<void> {
    this.write((s) => {
      s.accounts['google@example.com'] ??= { password: '', verified: true, slots: {} };
      s.signedIn = 'google@example.com';
    });
  }

  async signIn(email: string, password: string): Promise<void> {
    this.write((s) => {
      if (s.accounts[email]?.password !== password) throw new CloudError('wrong_credentials');
      s.signedIn = email;
    });
  }

  async signUp(email: string, password: string): Promise<void> {
    this.write((s) => {
      if (!email.includes('@')) throw new CloudError('invalid_email');
      if (s.accounts[email]) throw new CloudError('email_in_use');
      if (password.length < 6) throw new CloudError('weak_password');
      s.accounts[email] = { password, verified: false, slots: {} };
      s.signedIn = email;
    });
  }

  async sendVerification(): Promise<void> {
    this.write(() => {});
  }

  async sendPasswordReset(email: string): Promise<void> {
    if (!email.includes('@')) throw new CloudError('invalid_email');
  }

  async refresh(): Promise<void> {
    this.write(() => {});
  }

  async signOut(): Promise<void> {
    this.write((s) => { s.signedIn = null; });
  }

  async deleteAccount(): Promise<void> {
    this.write((s) => {
      delete s.accounts[s.signedIn!];
      s.signedIn = null;
    });
  }

  async list(): Promise<SaveSlot[]> {
    const store = this.read();
    if (store.offline) throw new CloudError('offline');
    return Object.values(this.slots(store));
  }

  async save(slot: SlotId, content: SaveContent, seen: number | null): Promise<SaveSlot> {
    let saved!: SaveSlot;
    this.write((s) => {
      const slots = this.slots(s);
      const before = slots[slot]?.savedAt ?? null;
      if (before !== seen) throw new CloudError('conflict');
      saved = { slot, ...content, savedAt: Math.max(Date.now(), (before ?? 0) + 1) };
      slots[slot] = saved;
    });
    return saved;
  }

  async remove(slot: SlotId): Promise<void> {
    this.write((s) => { delete this.slots(s)[slot]; });
  }

  private slots({ signedIn, accounts }: Store): Account['slots'] {
    const account = accounts[signedIn!];
    if (!account.verified) throw new CloudError('unverified');
    if (signedIn!.startsWith(STRANGER)) throw new CloudError('not_listed');
    return account.slots;
  }

  private read(): Store {
    const store = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Store | null;
    return store ?? { signedIn: null, offline: false, accounts: {} };
  }

  private write(change: (s: Store) => void): void {
    const store = this.read();
    if (store.offline) throw new CloudError('offline');
    change(store);
    localStorage.setItem(KEY, JSON.stringify(store));
    this.changed.emit(this.user);
  }
}
