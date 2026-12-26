import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import { AccountScreen, SignInScreen } from './account';
import { h } from './dom';
import { DialogScreen, MenuScreen } from './menu';
import { openSaves } from './saves';
import { SettingsScreen } from './settings';

/** Start menu. Its choices depend on the account, on the games saved on this device and on a waiting update. */
export class TitleScreen extends MenuScreen {
  private nav = h('nav', 'title-menu');
  /** Whether the game already works without a network. */
  private note = h('p', 'title-note', { role: 'status' });
  private host: { onNew(): void; onLoaded(): void };
  private unsubscribe: (() => void)[];

  constructor(ctx: GameContext, host: { onNew(): void; onLoaded(): void }) {
    super(ctx, 'screen-title');
    this.host = host;
    this.el.append(
      h('h1', 'logo', { 'aria-label': t('app.title') }, h('span', 'logo-top', {}, t('app.title.top')), h('span', 'logo-main', {}, t('app.title.main'))),
      this.nav);
    this.render();
    this.unsubscribe = [ctx.saves.changed, ctx.offline.changed].map((e) => e.on(() => this.render()));
  }

  onClose(): void {
    for (const off of this.unsubscribe) off();
  }

  private render(): void {
    const { ctx, host } = this;
    const { saves, offline } = ctx;
    this.note.textContent = offline.state === 'absent' ? '' : t(offline.state === 'ready' ? 'ui.title.offline_ready' : 'ui.title.offline_loading');
    const signedIn = saves.user !== null;
    const look = [signedIn, saves.guestGames, offline.updateReady].join();
    // The menu already on screen keeps its focus.
    if (this.nav.dataset.look === look) return;
    this.nav.dataset.look = look;
    const canLoad = signedIn || saves.guestGames;
    const load = this.button('ui.title.load', () => openSaves(ctx, 'load', host.onLoaded), 'btn-primary');
    const guest = this.button('ui.title.guest', () => ctx.ui.push(new DialogScreen(ctx, {
      title: 'ui.guest.title', body: 'ui.guest.body', confirm: 'ui.guest.start', cancel: 'ui.common.cancel', onConfirm: host.onNew,
    })), canLoad ? '' : 'btn-primary');
    const update = this.button('ui.title.update', () => offline.update(), 'btn-update');
    const pair = signedIn
      ? [this.button('ui.title.new', host.onNew), this.button('ui.title.account', () => ctx.ui.push(new AccountScreen(ctx)))]
      : [this.button('ui.title.sign_in', () => ctx.ui.push(new SignInScreen(ctx, 'in'))), this.button('ui.title.sign_up', () => ctx.ui.push(new SignInScreen(ctx, 'up')))];
    const settings = this.button('ui.title.settings', () => this.menu());
    const credits = this.button('ui.title.credits', () => ctx.ui.push(new CreditsScreen(ctx)));
    const single = [...(offline.updateReady ? [update] : []), ...(canLoad ? [load] : []), ...(signedIn ? [] : [guest])];
    this.rows = [...single.map((b) => [b]), pair, [settings, credits]];
    this.nav.replaceChildren(...single, h('div', 'pair', {}, ...pair), h('div', 'pair', {}, settings, credits), this.note);
    this.focused = canLoad ? load : guest;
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
