import type { SettingsStore } from './settings';

const CROSSFADE_S = 1.2;

interface Track { key: string; gain: GainNode; source: AudioBufferSourceNode }

/** Web Audio graph: sources -> music/sfx bus -> master. Sliders act on the buses only. */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  private current: Track | null = null;
  private wanted: string | null = null;
  private settings: SettingsStore;
  private music: Record<string, string>;
  private sfx: Record<string, string>;
  /** Extension of the music files this browser plays. */
  readonly musicExt = new Audio().canPlayType('audio/ogg; codecs="opus"') ? '.ogg' : '.mp3';

  constructor(settings: SettingsStore, files: { music: Record<string, string>; sfx: Record<string, string> }) {
    this.settings = settings;
    this.music = files.music;
    this.sfx = files.sfx;
    settings.changed.on(() => this.applyVolumes());
    // Browsers only start audio from a user gesture.
    const unlock = (): void => this.unlock();
    for (const type of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(type, unlock, { capture: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      void (document.hidden ? this.ctx.suspend() : this.ctx.resume());
    });
  }

  playSfx(key: string): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.settings.value.sfxOn) return;
    void this.load(this.sfx[key]).then((buffer) => {
      if (!buffer) return;
      const src = new AudioBufferSourceNode(ctx, { buffer });
      src.connect(this.sfxBus);
      src.start();
    });
  }

  /** Crossfades to a looping track. Asking for the current track changes nothing. */
  playMusic(key: string): void {
    if (this.wanted === key) return;
    this.wanted = key;
    void this.syncMusic();
  }

  private unlock(): void {
    if (this.ctx) {
      if (this.ctx.state !== 'running' && !document.hidden) void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    const master = new DynamicsCompressorNode(ctx, { threshold: -3, ratio: 12, attack: 0.002, release: 0.2 });
    master.connect(ctx.destination);
    this.musicBus = new GainNode(ctx);
    this.sfxBus = new GainNode(ctx);
    this.musicBus.connect(master);
    this.sfxBus.connect(master);
    this.applyVolumes();
    for (const path of Object.values(this.sfx)) void this.load(path);
    void this.syncMusic();
  }

  private async syncMusic(): Promise<void> {
    const ctx = this.ctx;
    const key = this.wanted;
    if (!ctx || !key || this.current?.key === key) return;
    const buffer = await this.load(this.music[key] + this.musicExt);
    if (!buffer || this.wanted !== key || this.current?.key === key) return;
    const now = ctx.currentTime;
    const old = this.current;
    if (old) {
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setTargetAtTime(0, now, CROSSFADE_S / 4);
      old.source.stop(now + CROSSFADE_S * 1.5);
    }
    const gain = new GainNode(ctx, { gain: 0 });
    gain.gain.setTargetAtTime(1, now, CROSSFADE_S / 4);
    gain.connect(this.musicBus);
    const source = new AudioBufferSourceNode(ctx, { buffer, loop: true });
    source.connect(gain);
    source.start();
    this.current = { key, gain, source };
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    const s = this.settings.value;
    const set = (bus: GainNode, on: boolean, v: number): void => {
      bus.gain.setTargetAtTime(on ? v * v : 0, this.ctx!.currentTime, 0.02);
    };
    set(this.musicBus, s.musicOn, s.musicVolume);
    set(this.sfxBus, s.sfxOn, s.sfxVolume);
  }

  private load(path: string): Promise<AudioBuffer | null> {
    let buffer = this.buffers.get(path);
    if (!buffer) {
      buffer = fetch(path)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((data) => this.ctx!.decodeAudioData(data))
        .catch((err: unknown) => {
          console.warn(`Audio unavailable: ${path}`, err);
          this.buffers.delete(path);
          return null;
        });
      this.buffers.set(path, buffer);
    }
    return buffer;
  }
}
