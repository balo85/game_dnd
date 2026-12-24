import type { GameContext } from '../core/context';
import type { ActionEvent } from '../core/input';
import { t } from '../core/i18n';
import { h, img } from './dom';
import type { Screen } from './stack';

/**
 * Base for menus laid out as rows of focusable controls. Directions move focus and
 * confirm clicks the focused control, so keyboard, D-pad, mouse and touch share one path.
 */
export abstract class MenuScreen implements Screen {
  readonly el: HTMLElement;
  protected ctx: GameContext;
  protected rows: HTMLElement[][] = [];
  protected focused: HTMLElement | null = null;

  constructor(ctx: GameContext, className: string) {
    this.ctx = ctx;
    this.el = h('section', `screen ${className}`);
    this.el.addEventListener('focusin', (e) => {
      this.focused = e.target as HTMLElement;
    });
  }

  onFocus(): void {
    (this.focused ?? this.rows[0]?.[0])?.focus({ preventScroll: true });
  }

  onAction({ action, repeat }: ActionEvent): void {
    if (action === 'up') this.move(-1, 0, repeat);
    else if (action === 'down') this.move(1, 0, repeat);
    else if (action === 'left' || action === 'right') this.horizontal(action === 'left' ? -1 : 1, repeat);
    else if (action === 'confirm') this.current()?.click();
    else if (action === 'cancel') this.cancel();
    else if (action === 'menu') this.menu();
  }

  /** Return true when the focused control used the direction itself. */
  protected adjust(_control: HTMLElement, _step: number): boolean {
    return false;
  }

  protected cancel(): void {}
  protected menu(): void {}

  protected button(labelKey: string, onClick: () => void, className = ''): HTMLButtonElement {
    const el = h('button', `btn ${className}`, { type: 'button' }, t(labelKey));
    el.addEventListener('click', () => {
      this.ctx.audio.playSfx('ui_click');
      onClick();
    });
    return el;
  }

  protected lockedButton(labelKey: string, reasonKey = 'ui.title.locked'): HTMLButtonElement {
    const el = h('button', 'btn btn-locked', { type: 'button', 'aria-disabled': 'true' }, img('controls/icon_lock', 'icon'), t(labelKey));
    el.addEventListener('click', () => {
      this.ctx.audio.playSfx('ui_locked');
      this.toast(t(reasonKey));
    });
    return el;
  }

  protected toast(text: string): void {
    this.el.querySelector('.toast')?.remove();
    const el = h('p', 'toast', { role: 'status' }, text);
    el.addEventListener('animationend', () => el.remove());
    this.el.append(el);
  }

  private current(): HTMLElement | null {
    if (this.focused?.isConnected && this.el.contains(this.focused)) return this.focused;
    return this.rows[0]?.[0] ?? null;
  }

  private position(): [number, number] {
    const el = this.current();
    const r = this.rows.findIndex((row) => row.includes(el!));
    return r < 0 ? [0, 0] : [r, this.rows[r].indexOf(el!)];
  }

  private move(dr: number, dc: number, repeat: boolean): void {
    const [r, c] = this.position();
    let next: HTMLElement;
    if (dr) {
      const row = r + dr;
      // A held direction stops at the ends; a new press wraps around.
      if (repeat && (row < 0 || row >= this.rows.length)) return;
      const target = this.rows[(row + this.rows.length) % this.rows.length];
      next = target[Math.min(c, target.length - 1)];
    } else next = this.rows[r][Math.min(Math.max(c + dc, 0), this.rows[r].length - 1)];
    if (next === document.activeElement) return;
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: 'nearest' });
    this.ctx.audio.playSfx('ui_move');
  }

  private horizontal(step: number, repeat: boolean): void {
    const el = this.current();
    if (el && this.adjust(el, step)) return;
    this.move(0, step, repeat);
  }
}

export interface DialogOptions {
  title: string;
  /** Values for the placeholders in the title and body. */
  params?: Record<string, string | number>;
  body: string;
  confirm: string;
  cancel: string;
  onConfirm(): void;
  /** Runs when the dialog is dismissed without confirming. */
  onCancel?(): void;
}

/** Modal that picks one of a few labelled options. Labels are ready to show. */
export class ChoiceScreen<T extends string> extends MenuScreen {
  constructor(ctx: GameContext, title: string, options: Record<T, string>, onPick: (id: T) => void) {
    super(ctx, 'screen-modal');
    const buttons = (Object.entries(options) as [T, string][]).map(([id, label]) => {
      const el = this.button(title, () => {
        ctx.ui.close(this);
        onPick(id);
      });
      el.textContent = label;
      return el;
    });
    const back = this.button('ui.common.back', () => ctx.ui.close(this), 'btn-primary');
    this.rows = [...buttons.map((b) => [b]), [back]];
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', t(title));
    this.el.append(h('div', 'panel dialog', {}, h('h2', '', {}, t(title)), ...buttons, back));
  }

  protected override cancel(): void {
    this.ctx.audio.playSfx('ui_back');
    this.ctx.ui.close(this);
  }
}

/** Modal with a confirming and a dismissing choice. All texts are i18n keys. */
export class DialogScreen extends MenuScreen {
  private options: DialogOptions;

  constructor(ctx: GameContext, options: DialogOptions) {
    super(ctx, 'screen-modal');
    this.options = options;
    const yes = this.button(options.confirm, () => {
      this.ctx.ui.close(this);
      options.onConfirm();
    }, 'btn-primary');
    const no = this.button(options.cancel, () => this.dismiss());
    this.rows = [[yes], [no]];
    this.el.setAttribute('role', 'dialog');
    const title = t(options.title, options.params);
    this.el.setAttribute('aria-label', title);
    this.el.append(h('div', 'panel dialog', {}, h('h2', '', {}, title), h('p', '', {}, t(options.body, options.params)), yes, no));
  }

  protected override cancel(): void {
    this.ctx.audio.playSfx('ui_back');
    this.dismiss();
  }

  private dismiss(): void {
    this.ctx.ui.close(this);
    this.options.onCancel?.();
  }
}
