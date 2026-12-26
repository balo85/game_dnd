import { FirebaseError, initializeApp } from 'firebase/app';
import {
  connectAuthEmulator, createUserWithEmailAndPassword, deleteUser, getAuth, GoogleAuthProvider, onAuthStateChanged, sendEmailVerification,
  sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, signOut, type Auth, type User,
} from 'firebase/auth';
import {
  collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getDocs, getFirestore, runTransaction, serverTimestamp,
  type DocumentReference, type DocumentSnapshot, type Firestore, type Timestamp,
} from 'firebase/firestore/lite';
import { CloudError, SLOTS, type Cloud, type CloudErrorCode, type CloudUser, type SaveContent, type SaveSlot, type SlotId } from './cloud';
import { Emitter } from './events';

/** Public identifiers of the web app. Access is protected by firestore.rules, not by these values. */
const CONFIG = {
  projectId: 'game-dnd-590e2',
  appId: '1:524566210829:web:792e065a8805e6bf522844',
  apiKey: 'AIzaSyDTJPkNWlTme6-DXeU3UH6YcZiXQA7elcI',
  authDomain: 'game-dnd-590e2.firebaseapp.com',
};
const EMULATOR_PROJECT = 'demo-game-dnd';
const TIMEOUT_MS = 15_000;
/** Firebase deletes an account only shortly after a sign-in: five minutes, with some margin. */
const RECENT_LOGIN_MS = 4 * 60_000;

const CODES: Record<string, CloudErrorCode> = {
  'auth/invalid-credential': 'wrong_credentials', 'auth/wrong-password': 'wrong_credentials', 'auth/user-not-found': 'wrong_credentials', 'auth/missing-password': 'wrong_credentials',
  'auth/email-already-in-use': 'email_in_use', 'auth/weak-password': 'weak_password', 'auth/password-does-not-meet-requirements': 'weak_password',
  'auth/invalid-email': 'invalid_email', 'auth/missing-email': 'invalid_email', 'auth/too-many-requests': 'too_many', 'auth/user-disabled': 'disabled',
  'auth/popup-closed-by-user': 'popup_closed', 'auth/cancelled-popup-request': 'popup_closed', 'auth/user-cancelled': 'popup_closed', 'auth/popup-blocked': 'popup_blocked',
  'auth/unauthorized-domain': 'domain', 'auth/requires-recent-login': 'recent_login', 'auth/network-request-failed': 'offline',
  unavailable: 'offline', 'deadline-exceeded': 'offline', 'resource-exhausted': 'quota',
};

/** Accounts on Firebase Authentication, saved games on Cloud Firestore. */
export class FirebaseCloud implements Cloud {
  readonly changed = new Emitter<CloudUser | null>();
  private auth: Auth;
  private db: Firestore;

  private constructor(emulator: boolean) {
    const app = initializeApp(emulator ? { ...CONFIG, projectId: EMULATOR_PROJECT } : CONFIG);
    this.auth = getAuth(app);
    this.auth.languageCode = document.documentElement.lang;
    this.db = getFirestore(app);
    if (emulator) {
      connectAuthEmulator(this.auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      connectFirestoreEmulator(this.db, '127.0.0.1', 8080);
    }
  }

  /** Connects and restores the account used last on this browser. */
  static async open(emulator = false): Promise<FirebaseCloud> {
    const cloud = new FirebaseCloud(emulator);
    await cloud.auth.authStateReady();
    onAuthStateChanged(cloud.auth, () => cloud.changed.emit(cloud.user));
    return cloud;
  }

  get user(): CloudUser | null {
    const { currentUser: u } = this.auth;
    return u && { id: u.uid, email: u.email ?? '', verified: u.emailVerified };
  }

  signInWithGoogle(): Promise<void> {
    // The popup waits for the player, so it has no time limit.
    return this.attempt(async () => { await signInWithPopup(this.auth, new GoogleAuthProvider()); }, Infinity);
  }

  signIn(email: string, password: string): Promise<void> {
    return this.attempt(async () => { await signInWithEmailAndPassword(this.auth, email, password); });
  }

  signUp(email: string, password: string): Promise<void> {
    return this.attempt(async () => {
      const { user } = await createUserWithEmailAndPassword(this.auth, email, password);
      // The account exists even if the email fails: the player can ask for another one.
      await sendEmailVerification(user).catch((e: unknown) => console.warn('Verification email not sent', e));
    });
  }

  sendVerification(): Promise<void> {
    return this.attempt(() => sendEmailVerification(this.account));
  }

  sendPasswordReset(email: string): Promise<void> {
    return this.attempt(() => sendPasswordResetEmail(this.auth, email));
  }

  refresh(): Promise<void> {
    return this.attempt(async () => {
      await this.account.reload();
      // The database reads the verified flag from the token.
      await this.account.getIdToken(true);
      this.changed.emit(this.user);
    });
  }

  signOut(): Promise<void> {
    return this.attempt(() => signOut(this.auth));
  }

  deleteAccount(): Promise<void> {
    return this.attempt(async () => {
      const { account } = this;
      // Checked first, or the games would be lost while the account stays.
      if (Date.now() - Date.parse(account.metadata.lastSignInTime ?? '') > RECENT_LOGIN_MS) throw new CloudError('recent_login');
      await Promise.all(SLOTS.map((slot) => deleteDoc(this.ref(slot))));
      await deleteUser(account);
    });
  }

  list(): Promise<SaveSlot[]> {
    return this.attempt(async () => (await getDocs(collection(this.db, 'saves', this.account.uid, 'slots'))).docs.map(toSlot));
  }

  save(slot: SlotId, content: SaveContent, seen: number | null): Promise<SaveSlot> {
    return this.attempt(async () => {
      const ref = this.ref(slot);
      await runTransaction(this.db, async (tx) => {
        const now = await tx.get(ref);
        if ((now.exists() ? toSlot(now).savedAt : null) !== seen) throw new CloudError('conflict');
        tx.set(ref, { ...content, updatedAt: serverTimestamp() });
      });
      return toSlot(await getDoc(ref));
    });
  }

  remove(slot: SlotId): Promise<void> {
    return this.attempt(() => deleteDoc(this.ref(slot)));
  }

  private get account(): User {
    if (!this.auth.currentUser) throw new CloudError('recent_login');
    return this.auth.currentUser;
  }

  private ref(slot: SlotId): DocumentReference {
    return doc(this.db, 'saves', this.account.uid, 'slots', slot);
  }

  /** Runs a request, turning every failure into a CloudError. */
  private async attempt<T>(run: () => Promise<T>, limit = TIMEOUT_MS): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => {
      if (limit < Infinity) timer = setTimeout(() => reject(new CloudError('offline')), limit);
    });
    try {
      return await Promise.race([run(), late]);
    } catch (e) {
      throw this.explain(e);
    } finally {
      clearTimeout(timer);
    }
  }

  private explain(e: unknown): CloudError {
    if (e instanceof CloudError) return e;
    const code = e instanceof FirebaseError ? e.code : '';
    if (code === 'permission-denied') return new CloudError(this.user?.verified ? 'not_listed' : 'unverified', e);
    return new CloudError(CODES[code] ?? (navigator.onLine ? 'unknown' : 'offline'), e);
  }
}

function toSlot(snapshot: DocumentSnapshot): SaveSlot {
  const { name, version, state, updatedAt } = snapshot.data() as SaveContent & { updatedAt: Timestamp };
  return { slot: snapshot.id as SlotId, name, version, state, savedAt: updatedAt.toMillis() };
}
