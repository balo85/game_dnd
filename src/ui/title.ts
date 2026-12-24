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
    this.rows = [[guest], [signIn, signUp], [settings]];
    this.el.append(
      h('h1', 'logo', { 'aria-label': t('app.title') }, h('span', 'logo-top', {}, t('app.title.top')), h('span', 'logo-main', {}, t('app.title.main'))),
      h('nav', 'title-menu', {}, guest, h('div', 'pair', {}, signIn, signUp), settings),
    );
  }

  protected override menu(): void {
    this.ctx.ui.push(new SettingsScreen(this.ctx));
  }
}

/** Closing card of the playable content. */
export class PrologueEndScreen extends MenuScreen {
  constructor(ctx: GameContext, onReplay: () => void, onTitle: () => void) {
    super(ctx, 'screen-modal');
    const replay = this.button('ui.end.replay', onReplay);
    const title = this.button('ui.end.title_menu', onTitle, 'btn-primary');
    this.rows = [[title], [replay]];
    this.el.append(h('div', 'panel dialog', {}, h('h2', '', {}, t('ui.end.title')), h('p', '', {}, t('ui.end.body')), title, replay));
  }

  protected override menu(): void {
    this.ctx.ui.push(new SettingsScreen(this.ctx));
  }
}
