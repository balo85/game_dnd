import { Emitter } from './events';

export type GameSpeed = 1 | 2;
export type TouchMode = 'auto' | 'on' | 'off';

export interface Settings {
  musicOn: boolean;
  musicVolume: number;
  sfxOn: boolean;
  sfxVolume: number;
  speed: GameSpeed;
  touch: TouchMode;
  /** Saves by itself in the slot in use. */
  autoSave: boolean;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  musicOn: true, musicVolume: 0.7, sfxOn: true, sfxVolume: 0.8, speed: 1, touch: 'auto', autoSave: true,
};

/** In-memory settings. Guests have no persistence, so nothing is written to storage. */
export class SettingsStore {
  readonly changed = new Emitter<Readonly<Settings>>();
  private state: Settings = { ...DEFAULT_SETTINGS };

  get value(): Readonly<Settings> {
    return this.state;
  }

  set(patch: Partial<Settings>): void {
    const next = { ...this.state, ...patch };
    next.musicVolume = clampVolume(next.musicVolume);
    next.sfxVolume = clampVolume(next.sfxVolume);
    this.state = next;
    this.changed.emit(next);
  }

  toggleSpeed(): void {
    this.set({ speed: this.state.speed === 1 ? 2 : 1 });
  }

  get soundOn(): boolean {
    return this.state.musicOn || this.state.sfxOn;
  }

  toggleSound(): void {
    const on = !this.soundOn;
    this.set({ musicOn: on, sfxOn: on });
  }
}

function clampVolume(v: number): number {
  return Math.round(Math.min(1, Math.max(0, v)) * 10) / 10;
}
