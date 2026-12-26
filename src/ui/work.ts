import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import { consume, craft } from '../core/inventory';
import type { Session } from '../core/session';
import { qualityOf } from '../rules/crafting';
import type { ItemDef, Quality, RecipeDef } from '../rules/data';
import type { Work } from '../rules/minigames';
import { h } from './dom';
import { itemFacts, itemIcon, itemName } from './item';
import { DialogScreen, MenuScreen } from './menu';

/** A press meant for the minigame must not close its result, so the button waits this long. */
const RESULT_PAUSE_MS = 400;
/** With more pieces than this, those of a kind move together. */
const MAX_PIECES = 6;

/** Frame shared by the crafting minigames: header, ingredients, hint, controls, giving up and the result. */
export abstract class WorkScreen<W extends Work> extends MenuScreen {
  protected session: Session;
  protected recipe: RecipeDef;
  protected work: W;
  /** Materials are at stake from the moment the work starts. */
  protected phase: 'ready' | 'work' | 'done' = 'ready';
  protected hint = h('p', 'work-hint', { 'aria-live': 'polite' });
  protected controls = h('div', 'work-controls');
  private shelf = h('div', 'work-shelf');
  private progress = h('i');
  private timer = h('span');
  private ready = h('span');
  private onDone: () => void;

  constructor(ctx: GameContext, session: Session, recipe: RecipeDef, work: W, onDone: () => void, className: string) {
    super(ctx, `screen-work ${className}`);
    this.session = session;
    this.recipe = recipe;
    this.work = work;
    this.onDone = onDone;
  }

  /** Builds the page. Subclasses call it once their own parts exist. */
  protected layout(gauge: HTMLElement[], ...stage: HTMLElement[]): void {
    const title = itemName(this.ctx.data.items[this.recipe.result_item_id]);
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', title);
    this.el.append(
      h('header', 'work-head', {}, h('div', 'plate-line', {}, h('b', '', {}, title), this.timer), h('small', 'work-facts', {}, itemFacts(this.ctx.data.items[this.recipe.result_item_id])), ...gauge,
        h('div', 'plate-line', {}, this.ready), h('div', 'meter work-progress', {}, this.progress)),
      this.hint, ...stage, this.shelf, this.controls);
  }

  // --- Ingredients ---

  /** Lays out the ingredients, which go onto the target by drag, tap or confirm before the work can start. */
  protected fillShelf(target: HTMLElement, hintKey: string, sfx: string): void {
    const { items } = this.ctx.data;
    const { ingredients } = this.recipe;
    const single = ingredients.reduce((sum, i) => sum + i.qty, 0) <= MAX_PIECES;
    const pieces = ingredients.flatMap((i) => (single ? Array.from({ length: i.qty }, () => this.piece(items[i.item_id], 1)) : [this.piece(items[i.item_id], i.qty)]));
    const total = pieces.length;
    const back = this.button('ui.common.back', () => this.cancel());
    const add = (el: HTMLElement): void => {
      if (!el.isConnected) return;
      this.ctx.audio.playSfx(sfx);
      const left = this.rows[0].filter((p) => p !== el);
      el.remove();
      target.style.setProperty('--filled', String(1 - left.length / total));
      target.classList.remove('splash');
      void target.offsetWidth;
      target.classList.add('splash');
      if (!left.length) {
        this.shelf.hidden = true;
        this.filled();
        return;
      }
      this.rows = [left, [back]];
      this.focused = left[0];
      left[0].focus({ preventScroll: true });
    };
    for (const el of pieces) this.draggable(el, target, add);
    this.shelf.replaceChildren(...pieces);
    this.setControls(back);
    this.rows = [pieces, [back]];
    this.say(t(hintKey));
  }

  /** Runs when every ingredient is in place. */
  protected abstract filled(): void;

  private piece(item: ItemDef, qty: number): HTMLButtonElement {
    const label = qty > 1 ? t('ui.item.entry', { item: itemName(item), qty }) : itemName(item);
    return h('button', 'btn piece gesture', { type: 'button', 'aria-label': label }, itemIcon(this.ctx, item), ...(qty > 1 ? [h('b', 'qty', {}, `x${qty}`)] : []));
  }

  private draggable(el: HTMLElement, target: HTMLElement, onDrop: (el: HTMLElement) => void): void {
    let from: { x: number; y: number } | null = null;
    let dragged = false;
    el.addEventListener('pointerdown', (e) => {
      from = { x: e.clientX, y: e.clientY };
      dragged = false;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!from) return;
      const dx = e.clientX - from.x;
      const dy = e.clientY - from.y;
      dragged ||= Math.hypot(dx, dy) > 12;
      el.style.translate = `${dx}px ${dy}px`;
    });
    const drop = (e: PointerEvent): void => {
      if (!from) return;
      from = null;
      el.style.translate = '';
      const box = target.getBoundingClientRect();
      if (dragged && e.type === 'pointerup' && e.clientX > box.left && e.clientX < box.right && e.clientY > box.top && e.clientY < box.bottom) onDrop(el);
    };
    el.addEventListener('pointerup', drop);
    el.addEventListener('pointercancel', drop);
    el.addEventListener('click', () => { if (!dragged) onDrop(el); });
  }

  // --- Work ---

  override onFocus(): void {
    this.ctx.audio.playMusic('crafting');
    super.onFocus();
  }

  onClose(): void {
    this.stop();
  }

  /** Hands move at the same pace at every game speed, so this runs on real time. */
  update(dt: number): void {
    if (this.phase !== 'work') return;
    this.advance(dt / this.ctx.settings.value.speed);
    this.show();
    if (this.work.done) this.finish();
  }

  /** Advances the work by real seconds. */
  protected abstract advance(dt: number): void;
  /** Text and icon keys for materials that were wasted. */
  protected abstract ruinedText(): string;
  /** Releases sensors and listeners. */
  protected stop(): void {}

  /** Refreshes the page from the state of the work. */
  protected show(): void {
    this.timer.textContent = t('ui.work.time', { seconds: Math.ceil(this.work.timeLeft) });
  }

  protected showProgress(share: number, text: string): void {
    this.progress.style.width = `${share * 100}%`;
    this.ready.textContent = text;
  }

  /** The hint is read aloud, so it changes only when the text does. */
  protected say(text: string): void {
    if (this.hint.textContent !== text) this.hint.textContent = text;
  }

  protected setControls(...row: HTMLElement[]): void {
    this.controls.replaceChildren(...row);
    this.controls.classList.toggle('pair', row.length > 1);
  }

  protected override cancel(): void {
    if (this.phase === 'done') {
      this.leave();
      return;
    }
    this.ctx.audio.playSfx('ui_back');
    if (this.phase === 'ready') this.leave();
    else this.ctx.ui.push(new DialogScreen(this.ctx, { title: 'ui.work.quit_title', body: 'ui.work.quit_body', confirm: 'ui.work.quit', cancel: 'ui.common.cancel', onConfirm: () => {
      consume(this.session, this.recipe);
      this.leave();
    } }));
  }

  private leave(): void {
    this.ctx.ui.close(this);
    this.onDone();
  }

  private finish(): void {
    this.phase = 'done';
    this.stop();
    const { score, ruined } = this.work;
    if (ruined) {
      consume(this.session, this.recipe);
      this.ctx.audio.playSfx('ui_locked');
      this.showResult('ruined', h('p', '', {}, t(this.ruinedText())));
      return;
    }
    const quality = qualityOf(score);
    const item = craft(this.session, this.ctx.data, this.recipe, score);
    this.ctx.audio.playSfx(quality === 'masterwork' ? 'level_up' : quality === 'standard' ? 'key_item' : 'ui_locked');
    this.showResult(quality, itemIcon(this.ctx, item), h('p', '', {}, itemName(item), h('small', '', {}, itemFacts(item)), h('small', '', {}, t('ui.work.score', { score }))));
  }

  private showResult(outcome: Quality | 'ruined', ...details: HTMLElement[]): void {
    const shown = performance.now();
    const done = this.button('ui.work.done', () => {
      if (performance.now() - shown > RESULT_PAUSE_MS) this.leave();
    }, 'btn-primary');
    this.rows = [[done]];
    this.focused = done;
    this.controls.hidden = true;
    this.hint.hidden = true;
    this.el.append(h('div', `panel dialog work-result ${outcome}`, { role: 'status' }, h('h2', '', {}, t(`ui.work.result.${outcome}`)), ...details, done));
    done.focus({ preventScroll: true });
  }
}
