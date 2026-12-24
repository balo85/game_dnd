import type { AudioManager } from '../core/audio';
import { h } from './dom';

const CHARS_PER_SECOND = 42;

/** Framed text with a typewriter effect. Screen readers get the whole text at once. */
export class TextBox {
  readonly el: HTMLElement;
  private audio: AudioManager;
  private shown = h('span');
  private hidden = h('span', 'untyped');
  private announcer = h('p', 'sr-only', { 'aria-live': 'polite' });
  private box: HTMLElement;
  private text = '';
  private progress = 0;

  constructor(audio: AudioManager) {
    this.audio = audio;
    // Untyped text keeps its space, so words never jump to another line while typing.
    this.box = h('div', 'story-box', { 'aria-hidden': 'true' }, h('p', '', {}, this.shown, this.hidden), h('i', 'next-arrow'));
    this.el = h('div', 'textbox', {}, this.box, this.announcer);
  }

  show(text: string): void {
    this.text = text;
    this.progress = 0;
    this.announcer.textContent = text;
    this.render();
  }

  update(dt: number): void {
    if (this.done) return;
    const before = Math.floor(this.progress);
    this.progress = Math.min(this.text.length, this.progress + dt * CHARS_PER_SECOND);
    const after = Math.floor(this.progress);
    if (Math.floor(before / 3) !== Math.floor(after / 3)) this.audio.playSfx('text_blip');
    if (after !== before) this.render();
  }

  get done(): boolean {
    return this.progress >= this.text.length;
  }

  /** Shows the rest of the text. Returns false when it was already complete. */
  finish(): boolean {
    if (this.done) return false;
    this.progress = this.text.length;
    this.render();
    return true;
  }

  /** The arrow tells the player that the text waits for them. */
  set waiting(on: boolean) {
    this.box.classList.toggle('no-arrow', !on);
  }

  private render(): void {
    const n = Math.floor(this.progress);
    this.shown.textContent = this.text.slice(0, n);
    this.hidden.textContent = this.text.slice(n);
    this.box.classList.toggle('complete', this.done);
  }
}
