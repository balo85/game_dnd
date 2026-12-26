import { Emitter } from './events';

/** `absent` where the browser or the build has no offline copy, `loading` during the first download. */
export type OfflineState = 'absent' | 'loading' | 'ready';

/** The copy of the game kept on the device by the service worker (tools/pwa/sw.js), and its updates. */
export class OfflineCopy {
  readonly changed = new Emitter<void>();
  state: OfflineState = 'absent';
  private registration: ServiceWorkerRegistration | null = null;
  private updating = false;

  /** Downloads the copy, or looks for a newer version. `music` is the extension this browser plays. */
  async start(music: string): Promise<void> {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    const { serviceWorker } = navigator;
    serviceWorker.addEventListener('controllerchange', () => {
      // The first copy takes over silently. A new version needs its own page.
      if (this.updating) location.reload();
    });
    try {
      const registration = await serviceWorker.register(`./sw.js?music=${music.slice(1)}`, { updateViaCache: 'none' });
      this.registration = registration;
      registration.addEventListener('updatefound', () => this.follow(registration.installing));
      this.follow(registration.installing);
      this.refresh();
    } catch (e) {
      console.warn('No offline copy', e);
      return;
    }
    // An installed game can stay open for days.
    const look = (): void => { if (!document.hidden && navigator.onLine) void this.registration?.update().catch(() => {}); };
    document.addEventListener('visibilitychange', look);
    window.addEventListener('online', look);
  }

  /** Whether a newer version is on the device and waits for the player. */
  get updateReady(): boolean {
    return Boolean(this.registration?.waiting && this.registration.active);
  }

  /** Opens the newer version. The page loads again, so nothing may be in progress. */
  update(): void {
    this.updating = true;
    this.registration?.waiting?.postMessage('update');
  }

  private follow(worker: ServiceWorker | null): void {
    worker?.addEventListener('statechange', () => this.refresh());
  }

  private refresh(): void {
    const { active, installing, waiting } = this.registration!;
    this.state = active ? 'ready' : installing || waiting ? 'loading' : 'absent';
    this.changed.emit();
  }
}
