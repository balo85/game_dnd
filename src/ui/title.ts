import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import { AccountScreen, SignInScreen } from './account';
import { h } from './dom';
import { DialogScreen, MenuScreen } from './menu';
import { openSaves } from './saves';
import { SettingsScreen } from './settings';

/** Start menu. Its choices depend on whether the player is signed in. */
export class TitleScreen extends MenuScreen {
  private nav = h('nav', 'title-menu');
  private host: { onNew(): void; onLoaded(): void };
  private unsubscribe: () => void;

  constructor(ctx: GameContext, host: { onNew(): void; onLoaded(): void }) {
    super(ctx, 'screen-title');
    this.host = host;
    this.el.append(
      h('h1', 'logo', { 'aria-label': t('app.title') }, h('span', 'logo-top', {}, t('app.title.top')), h('span', 'logo-main', {}, t('app.title.main'))),
      this.nav);
    this.render();
    this.unsubscribe = ctx.saves.changed.on(() => this.render());
  }

  onClose(): void {
    this.unsubscribe();
  }

  private render(): void {
    const { ctx, host } = this;
    const { user } = ctx.saves;
    const signedIn = user !== null;
    // The menu already on screen keeps its focus.
    if (this.nav.dataset.signedIn === String(signedIn)) return;
    this.nav.dataset.signedIn = String(signedIn);
    const guest = this.button('ui.title.guest', () => ctx.ui.push(new DialogScreen(ctx, {
      title: 'ui.guest.title', body: 'ui.guest.body', confirm: 'ui.guest.start', cancel: 'ui.common.cancel', onConfirm: host.onNew,
    })), 'btn-primary');
    const pair = signedIn
      ? [this.button('ui.title.new', host.onNew), this.button('ui.title.account', () => ctx.ui.push(new AccountScreen(ctx)))]
      : [this.button('ui.title.sign_in', () => ctx.ui.push(new SignInScreen(ctx, 'in'))), this.button('ui.title.sign_up', () => ctx.ui.push(new SignInScreen(ctx, 'up')))];
    const first = signedIn ? this.button('ui.title.load', () => openSaves(ctx, 'load', host.onLoaded), 'btn-primary') : guest;
    const settings = this.button('ui.title.settings', () => this.menu());
    const credits = this.button('ui.title.credits', () => ctx.ui.push(new CreditsScreen(ctx)));
    this.rows = [[first], pair, [settings, credits]];
    this.nav.replaceChildren(first, h('div', 'pair', {}, ...pair), h('div', 'pair', {}, settings, credits));
    this.focused = null;
    if (ctx.ui.top === this) this.onFocus();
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
