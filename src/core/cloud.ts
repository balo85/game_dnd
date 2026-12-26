import type { Emitter } from './events';

export const SLOTS = ['1', '2', '3'] as const;
export type SlotId = (typeof SLOTS)[number];
/** Longest name a player can give to a saved game. The Firestore rules check it too. */
export const NAME_LENGTH = 24;

/** What a saved game holds. `state` is text written by `writeSave`. */
export interface SaveContent { name: string; version: number; state: string }
/** A saved game as stored. `savedAt` is the server time, in milliseconds. */
export interface SaveSlot extends SaveContent { slot: SlotId; savedAt: number }

/** `verified` is false until the player opens the link sent to their address. */
export interface CloudUser { id: string; email: string; verified: boolean }

/** Problems the player reads about, as `error.cloud.<code>`. */
export const PROBLEMS = [
  'wrong_credentials', 'email_in_use', 'weak_password', 'invalid_email', 'too_many', 'disabled', 'popup_blocked', 'domain', 'recent_login',
  'unverified', 'not_listed', 'conflict', 'quota', 'offline', 'storage', 'unknown',
] as const;
export type CloudErrorCode = (typeof PROBLEMS)[number] | 'popup_closed';

/** Any failure of the service. */
export class CloudError extends Error {
  readonly code: CloudErrorCode;

  constructor(code: CloudErrorCode, cause?: unknown) {
    super(code, { cause });
    this.code = code;
  }
}

/** Accounts and saved games. The rest of the game knows only this interface, never the service behind it. */
export interface Cloud {
  readonly user: CloudUser | null;
  /** Fires when the player signs in or out, and when the address gets verified. */
  readonly changed: Emitter<CloudUser | null>;
  signInWithGoogle(): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  /** Creates an account and sends the verification email. */
  signUp(email: string, password: string): Promise<void>;
  sendVerification(): Promise<void>;
  sendPasswordReset(email: string): Promise<void>;
  /** Reads the account again, to see whether the address is verified. */
  refresh(): Promise<void>;
  signOut(): Promise<void>;
  /** Deletes the account with all its saved games. */
  deleteAccount(): Promise<void>;
  list(): Promise<SaveSlot[]>;
  /**
   * Writes a slot. `seen` is the `savedAt` of the game the player agreed to replace, or null for
   * an empty slot. Throws `conflict` when the slot holds something else.
   */
  save(slot: SlotId, content: SaveContent, seen: number | null): Promise<SaveSlot>;
  remove(slot: SlotId): Promise<void>;
}
