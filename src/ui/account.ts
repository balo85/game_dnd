import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import { h } from './dom';
import { FormPage, OnlinePage } from './form';
import { DialogScreen } from './menu';
import { PageScreen } from './page';

/** Offers to move the games saved without an account into the one just opened, then goes on. */
function welcome(ctx: GameContext, done: () => void): void {
  const { saves, ui } = ctx;
  if (!saves.guestGames) {
    done();
    return;
  }
  ui.push(new DialogScreen(ctx, {
    title: 'ui.adopt.title', body: 'ui.adopt.body', confirm: 'ui.adopt.confirm', cancel: 'ui.adopt.cancel', onCancel: done,
    // The list of saved games shows the ones that found no room.
    onConfirm: () => void saves.adoptGuestGames().catch((e: unknown) => console.warn('Games not moved', e)).then(() => {
      void saves.sync();
      done();
    }),
  }));
}

/** Sign-in or sign-up, with Google or with an email address. */
export class SignInScreen extends FormPage {
  private email: HTMLInputElement;
  private password: HTMLInputElement;
  private mode: 'in' | 'up';
  private onDone: () => void;

  /** `onDone` runs once the player has an account with a verified address. */
  constructor(ctx: GameContext, mode: 'in' | 'up', onDone: () => void = () => {}) {
    super(ctx, t(`ui.sign_${mode}.title`));
    this.mode = mode;
    this.onDone = onDone;
    const google = this.button('ui.sign_in.google', () => this.google(), 'btn-google');
    google.type = 'button';
    this.email = this.field('ui.sign_in.email', { type: 'email', name: 'email', autocomplete: 'username', inputmode: 'email' });
    this.password = this.field('ui.sign_in.password', { type: 'password', name: 'password', autocomplete: mode === 'in' ? 'current-password' : 'new-password' });
    const send = this.button(`ui.sign_${mode}.send`, () => this.submit(), 'btn-primary');
    const other = this.button(`ui.sign_${mode}.other`, () => {
      ctx.ui.close(this);
      ctx.ui.push(new SignInScreen(ctx, mode === 'in' ? 'up' : 'in', onDone));
    });
    const reset = this.button('ui.sign_in.reset', () => this.reset());
    const privacy = this.button('ui.privacy.title', () => ctx.ui.push(new PrivacyScreen(ctx)));
    const links = mode === 'in' ? [other, reset] : [other];
    this.form.append(send);
    this.body.prepend(h('p', 'form-note', {}, t('ui.sign_in.note')), google, h('p', 'form-or', {}, t('ui.sign_in.or')));
    this.body.append(h('div', links.length > 1 ? 'pair' : 'list', {}, ...links), privacy);
    this.rows = [[google], [this.email], [this.password], [send], links, [privacy], [this.back]];
    // Safari blocks a window opened long after the tap, so the service has to be ready before it.
    if (!ctx.saves.ready) void this.request(() => ctx.saves.connect(), () => {});
  }

  private google(): void {
    const { saves } = this.ctx;
    void this.request(async () => (await saves.connect()).signInWithGoogle(), () => this.enter());
  }

  protected override submit(): void {
    const email = this.email.value.trim();
    const { value } = this.password;
    void this.request(async () => {
      const cloud = await this.ctx.saves.connect();
      return this.mode === 'in' ? cloud.signIn(email, value) : cloud.signUp(email, value);
    }, () => this.enter());
  }

  private reset(): void {
    const email = this.email.value.trim();
    void this.request(async () => (await this.ctx.saves.connect()).sendPasswordReset(email), () => this.say(t('ui.sign_in.reset_sent')));
  }

  private enter(): void {
    const { ui, saves } = this.ctx;
    ui.close(this);
    if (saves.user?.verified) welcome(this.ctx, this.onDone);
    else ui.push(new AccountScreen(this.ctx, this.onDone));
  }
}

/** The signed-in account: verification of the address, sign-out and deletion. */
export class AccountScreen extends OnlinePage {
  private onVerified?: () => void;

  /** With `onVerified`, the page closes and runs it as soon as the address is verified. */
  constructor(ctx: GameContext, onVerified?: () => void) {
    super(ctx, t('ui.account.title'));
    this.onVerified = onVerified;
    this.render();
  }

  private render(): void {
    const { ctx } = this;
    const { user } = ctx.saves;
    if (!user) return;
    const out = this.button('ui.account.sign_out', () => void this.request(() => ctx.saves.signOut(), () => ctx.ui.close(this)));
    const remove = this.button('ui.account.delete', () => ctx.ui.push(new DialogScreen(ctx, {
      title: 'ui.account.delete_title', body: 'ui.account.delete_body', confirm: 'ui.account.delete_confirm', cancel: 'ui.common.cancel',
      onConfirm: () => void this.request(() => ctx.saves.deleteAccount(), () => ctx.ui.close(this)),
    })));
    const privacy = this.button('ui.privacy.title', () => ctx.ui.push(new PrivacyScreen(ctx)));
    const checks = user.verified ? [] : [
      this.button('ui.account.check', () => this.check(), 'btn-primary'),
      this.button('ui.account.resend', () => void this.request(async () => (await ctx.saves.connect()).sendVerification(), () => this.say(t('ui.account.resent')))),
    ];
    this.body.replaceChildren(
      h('p', 'account-email', {}, user.email),
      h('p', '', {}, t(user.verified ? 'ui.account.verified' : 'ui.account.unverified')),
      h('div', 'list', {}, ...checks, privacy, out, remove));
    this.rows = [...checks, privacy, out, remove, this.back].map((b) => [b]);
  }

  private check(): void {
    const { saves, ui } = this.ctx;
    void this.request(async () => (await saves.connect()).refresh(), () => {
      if (!saves.user?.verified) this.say(t('ui.account.still_unverified'), 'error');
      else if (this.onVerified) {
        ui.close(this);
        welcome(this.ctx, this.onVerified);
      } else {
        this.focused = null;
        this.render();
        this.onFocus();
        welcome(this.ctx, () => {});
      }
    });
  }
}

export const PRIVACY_PARTS = ['owner', 'data', 'purpose', 'stats', 'where', 'keep', 'device', 'age', 'rights'];

/** What the game stores about a player with an account. */
export class PrivacyScreen extends PageScreen {
  constructor(ctx: GameContext) {
    super(ctx, t('ui.privacy.title'));
    this.panel.prepend(h('h2', '', {}, t('ui.privacy.title')));
    this.body.append(...PRIVACY_PARTS.flatMap((part) => [h('h3', '', {}, t(`ui.privacy.${part}.title`)), h('p', 'privacy-text', {}, t(`ui.privacy.${part}.text`))]));
    this.rows = [[this.back]];
  }
}
