/** Player session. Guest is the only mode, and it lives in memory. */
export interface Session {
  mode: 'guest';
  prologueSeen: boolean;
}

let session: Session | null = null;

const warnBeforeUnload = (e: BeforeUnloadEvent): void => e.preventDefault();

export function startGuestSession(): Session {
  session = { mode: 'guest', prologueSeen: false };
  window.addEventListener('beforeunload', warnBeforeUnload);
  return session;
}

export function endSession(): void {
  session = null;
  window.removeEventListener('beforeunload', warnBeforeUnload);
}

export function currentSession(): Session | null {
  return session;
}
