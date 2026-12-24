import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import { h } from './dom';
import { DialogScreen, MenuScreen } from './menu';
import { SettingsScreen } from './settings';

export class TitleScreen extends MenuScreen {
  constructor(ctx: GameContext, onGuest: () => void) {
    super(ctx, 'screen-title');
    const guest = this.button('ui.title.guest', () => ctx.ui.push(new DialogScreen(ctx, {
      title: 'ui.guest.title', body: 'ui.guest.body', confirm: 'ui.guest.start', cancel: 'ui.common.cancel', onConfirm: onGuest,
    })), 'btn-primary');
    const signIn = this.lockedButton('ui.title.sign_in');
    const signUp = this.lockedButton('ui.title.sign_up');
    const settings = this.button('ui.title.settings', () => this.menu());
    const credits = this.button('ui.title.credits', () => ctx.ui.push(new CreditsScreen(ctx)));
    this.rows = [[guest], [signIn, signUp], [settings, credits]];
    this.el.append(
      h('h1', 'logo', { 'aria-label': t('app.title') }, h('span', 'logo-top', {}, t('app.title.top')), h('span', 'logo-main', {}, t('app.title.main'))),
      h('nav', 'title-menu', {}, guest, h('div', 'pair', {}, signIn, signUp), h('div', 'pair', {}, settings, credits)),
    );
  }

  protected override menu(): void {
    this.ctx.ui.push(new SettingsScreen(this.ctx));
  }
}

/** Licence notices required by the material the game includes. */
class CreditsScreen extends MenuScreen {
  constructor(ctx: GameContext) {
    super(ctx, 'screen-modal');
    const back = this.button('ui.common.back', () => ctx.ui.close(this), 'btn-primary');
    this.rows = [[back]];
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', t('ui.credits.title'));
    this.el.append(h('div', 'panel dialog credits', {}, h('h2', '', {}, t('ui.credits.title')), h('p', '', {}, t('ui.credits.srd')), back));
  }

  protected override cancel(): void {
    this.ctx.audio.playSfx('ui_back');
    this.ctx.ui.close(this);
  }
}
