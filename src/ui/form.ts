import { CloudError } from '../core/cloud';
import type { GameContext } from '../core/context';
import { isTextField, type ActionEvent } from '../core/input';
import { t } from '../core/i18n';
import { h } from './dom';
import { PageScreen } from './page';

/** Page that talks to the online service: one request at a time, with its outcome in plain sight. */
export abstract class OnlinePage extends PageScreen {
  /** Problem or result of the last request. */
  protected readonly status = h('p', 'form-status', { role: 'status' });
  private busy = false;
  private closed = false;

  constructor(ctx: GameContext, title: string) {
    super(ctx, title);
    this.panel.prepend(h('h2', '', {}, title));
    this.body.classList.add('online');
    this.panel.insertBefore(this.status, this.back);
  }

  onClose(): void {
    this.closed = true;
  }

  protected say(text: string, tone: 'info' | 'error' = 'info'): void {
    this.status.textContent = text;
    this.status.classList.toggle('error', tone === 'error');
  }

  /** Runs a request and then `done`, unless the page was closed meanwhile. Problems are shown on the page. */
  protected async request<T>(run: () => Promise<T>, done: (result: T) => void, onError: (e: CloudError) => void = () => {}): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.panel.setAttribute('aria-busy', 'true');
    this.say(t('ui.online.wait'));
    try {
      const result = await run();
      this.free();
      if (this.closed) return;
      this.say('');
      done(result);
    } catch (e) {
      this.free();
      if (this.closed) return;
      const error = e instanceof CloudError ? e : new CloudError('unknown', e);
      if (error.code === 'unknown') console.warn('Online request failed', error.cause);
      // Closing the Google window is a choice, not a problem.
      if (error.code === 'popup_closed') this.say('');
      else {
        this.ctx.audio.playSfx('ui_locked');
        this.say(t(`error.cloud.${error.code}`), 'error');
      }
      onError(error);
    }
  }

  private free(): void {
    this.busy = false;
    this.panel.removeAttribute('aria-busy');
  }
}

/** Online page with text fields. Confirm in a field sends the form. */
export abstract class FormPage extends OnlinePage {
  protected readonly form = h('form', 'form', { novalidate: '' });

  constructor(ctx: GameContext, title: string) {
    super(ctx, title);
    // The on-screen keyboard of a phone sends the form by itself.
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.submit();
    });
    this.body.append(this.form);
  }

  protected abstract submit(): void;

  override onAction(e: ActionEvent): void {
    if (e.action === 'confirm' && isTextField(document.activeElement)) {
      if (!e.repeat) this.submit();
    } else super.onAction(e);
  }

  protected field(labelKey: string, attrs: Partial<Record<string, string>>): HTMLInputElement {
    const input = h('input', 'field', { 'aria-label': t(labelKey), autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', ...attrs });
    this.form.append(h('label', '', {}, h('span', '', {}, t(labelKey)), input));
    return input;
  }
}
