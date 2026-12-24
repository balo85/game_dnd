import type { GameContext } from '../core/context';
import type { ActionEvent } from '../core/input';
import { t } from '../core/i18n';
import { h } from './dom';
import { DialogScreen } from './menu';
import { SettingsScreen } from './settings';
import type { Screen } from './stack';
import { TextBox } from './textbox';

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
  private box: TextBox;
  private skipBody: string;

  constructor(ctx: GameContext, host: StoryHost, skipBody: string) {
    this.skipBody = skipBody;
    this.ctx = ctx;
    this.host = host;
    const skip = h('button', 'btn skip', { type: 'button', tabindex: '-1' }, t('ui.hud.skip'));
    skip.addEventListener('click', (e) => {
      e.stopPropagation();
      this.askSkip();
    });
    this.box = new TextBox(ctx.audio);
    this.el = h('section', 'screen screen-story', {}, skip, this.box.el);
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
    this.box.show(t(key));
  }

  update(dt: number): void {
    this.box.update(dt);
  }

  private advance(): void {
    if (this.box.finish()) return;
    this.ctx.audio.playSfx('ui_click');
    this.host.onAdvance();
  }

  private askSkip(): void {
    this.ctx.ui.push(new DialogScreen(this.ctx, {
      title: 'ui.story.skip_title', body: this.skipBody, confirm: 'ui.story.skip_confirm', cancel: 'ui.story.skip_cancel',
      onConfirm: () => this.host.onSkip(),
    }));
  }
}
