import type { GameContext } from '../core/context';
import type { ActionEvent } from '../core/input';
import { t } from '../core/i18n';
import { h } from './dom';
import { DialogScreen } from './menu';
import { SettingsScreen } from './settings';
import type { Screen } from './stack';

const CHARS_PER_SECOND = 42;

export interface StoryHost {
  onAdvance(): void;
  onSkip(): void;
  setPaused(paused: boolean): void;
}

/** Cutscene text box with a typewriter effect. */
export class StoryScreen implements Screen {
  readonly el: HTMLElement;
  private ctx: GameContext;
  private host: StoryHost;
  private shown = h('span');
  private hidden = h('span', 'untyped');
  private announcer = h('p', 'sr-only', { 'aria-live': 'polite' });
  private box: HTMLElement;
  private text = '';
  private progress = 0;

  constructor(ctx: GameContext, host: StoryHost) {
    this.ctx = ctx;
    this.host = host;
    const skip = h('button', 'btn skip', { type: 'button', tabindex: '-1' }, t('ui.hud.skip'));
    skip.addEventListener('click', (e) => {
      e.stopPropagation();
      this.askSkip();
    });
    // Untyped text keeps its space, so words never jump to another line while typing.
    this.box = h('div', 'story-box', { 'aria-hidden': 'true' }, h('p', '', {}, this.shown, this.hidden), h('i', 'next-arrow'));
    this.el = h('section', 'screen screen-story', {}, skip, this.box, this.announcer);
    this.el.addEventListener('click', () => this.advance());
  }

  onFocus(): void {
    (document.activeElement as HTMLElement | null)?.blur();
    this.host.setPaused(false);
  }

  onBlur(): void {
    this.host.setPaused(true);
  }

  onAction({ action, repeat }: ActionEvent): void {
    if (repeat) return;
    if (action === 'confirm' || action === 'right') this.advance();
    else if (action === 'cancel') this.askSkip();
    else if (action === 'menu') this.ctx.ui.push(new SettingsScreen(this.ctx));
  }

  show(key: string): void {
    this.text = t(key);
    this.progress = 0;
    this.announcer.textContent = this.text;
    this.render();
  }

  /** `dt` is game time in seconds, already scaled by the game speed. */
  update(dt: number): void {
    if (this.done) return;
    const before = Math.floor(this.progress);
    this.progress = Math.min(this.text.length, this.progress + dt * CHARS_PER_SECOND);
    const after = Math.floor(this.progress);
    if (Math.floor(before / 3) !== Math.floor(after / 3)) this.ctx.audio.playSfx('text_blip');
    if (after !== before) this.render();
  }

  private get done(): boolean {
    return this.progress >= this.text.length;
  }

  private advance(): void {
    if (this.done) {
      this.ctx.audio.playSfx('ui_click');
      this.host.onAdvance();
      return;
    }
    this.progress = this.text.length;
    this.render();
  }

  private render(): void {
    const n = Math.floor(this.progress);
    this.shown.textContent = this.text.slice(0, n);
    this.hidden.textContent = this.text.slice(n);
    this.box.classList.toggle('complete', this.done);
  }

  private askSkip(): void {
    this.ctx.ui.push(new DialogScreen(this.ctx, {
      title: 'ui.prologue.skip_title', body: 'ui.prologue.skip_body', confirm: 'ui.prologue.skip_confirm', cancel: 'ui.prologue.skip_cancel',
      onConfirm: () => this.host.onSkip(),
    }));
  }
}
