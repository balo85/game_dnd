import type { GameContext } from '../core/context';
import type { ActionEvent } from '../core/input';
import { t } from '../core/i18n';
import type { ClassDef } from '../rules/data';
import { h } from './dom';
import { MenuScreen } from './menu';

/** Share of the visible height that one press scrolls. */
const SCROLL_STEP = 0.4;

/** Full-height menu page: fixed header, scrolling body and a back button. */
export abstract class PageScreen extends MenuScreen {
  protected readonly body = h('div', 'page-body scroll');
  protected readonly back: HTMLButtonElement;
  protected readonly panel: HTMLElement;

  constructor(ctx: GameContext, title: string) {
    super(ctx, 'screen-modal');
    this.back = this.button('ui.common.back', () => ctx.ui.close(this), 'btn-primary');
    this.panel = h('div', 'panel page', {}, this.body, this.back);
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', title);
    this.el.append(this.panel);
  }

  override onAction(e: ActionEvent): void {
    if ((e.action === 'up' || e.action === 'down') && this.scroll(e.action === 'up' ? -1 : 1)) return;
    super.onAction(e);
  }

  /** Scrolls the body if it can still move that way. */
  private scroll(direction: number): boolean {
    if (this.body.contains(document.activeElement)) return false;
    const before = this.body.scrollTop;
    this.body.scrollTop += direction * this.body.clientHeight * SCROLL_STEP;
    return Math.abs(this.body.scrollTop - before) >= 1;
  }

  protected override cancel(): void {
    this.ctx.audio.playSfx('ui_back');
    this.ctx.ui.close(this);
  }
}

/** Buttons that show one view at a time. Moving the focus onto one selects it. */
export function selector<T extends string>(buttons: Record<T, HTMLButtonElement>, onSelect: (id: T) => void): (id: T) => void {
  const select = (id: T): void => {
    for (const [key, el] of Object.entries(buttons) as [T, HTMLButtonElement][]) el.setAttribute('aria-pressed', String(key === id));
    onSelect(id);
  };
  for (const [id, el] of Object.entries(buttons) as [T, HTMLButtonElement][]) {
    el.addEventListener('focus', () => { if (el.getAttribute('aria-pressed') !== 'true') select(id); });
    el.addEventListener('click', () => select(id));
  }
  return select;
}

/** Standing front view of a class, cut from its walk sheet. */
export function heroPortrait(ctx: GameContext, cls: ClassDef): HTMLElement {
  const el = h('span', 'portrait');
  el.style.backgroundImage = `url('${ctx.assets.sheets[cls.sprite].path}')`;
  return el;
}

export const signedMod = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`);

export function fact(labelKey: string, ...value: (Node | string)[]): HTMLElement {
  return h('p', 'fact', {}, h('b', '', {}, t(labelKey)), h('span', '', {}, ...value));
}
