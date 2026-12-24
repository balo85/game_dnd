import type { GameContext } from '../core/context';
import type { ActionEvent } from '../core/input';
import { t } from '../core/i18n';
import { consume, craft, craftBlock } from '../core/inventory';
import type { Session } from '../core/session';
import { Brew, HOLD_SECONDS, qualityOf } from '../rules/crafting';
import type { ItemDef, Quality, RecipeDef } from '../rules/data';
import { ItemListScreen } from './bag';
import { h, img } from './dom';
import { itemFacts, itemIcon, itemName } from './item';
import { DialogScreen, MenuScreen } from './menu';

/** Recipes of the workbench, with the ingredients at hand. */
export class CraftScreen extends ItemListScreen {
  private bgm: string;

  constructor(ctx: GameContext, session: Session, bgm: string) {
    super(ctx, session, t('ui.craft.title'), t('ui.craft.alchemy'));
    this.bgm = bgm;
    this.refresh();
  }

  override onFocus(): void {
    this.ctx.audio.playMusic(this.bgm);
    super.onFocus();
  }

  protected render(): void {
    const { session, ctx: { data } } = this;
    const entries = Object.values(data.recipes).map((recipe) => {
      const item = data.items[recipe.result_item_id];
      const needs = recipe.ingredients.map((i) => t('ui.craft.need', { item: itemName(data.items[i.item_id]), have: session.inventory[i.item_id] ?? 0, qty: i.qty })).join(' · ');
      return this.entry(item, '', () => this.make(recipe, item), craftBlock(session, data, recipe) !== null, needs);
    });
    this.body.replaceChildren(h('div', 'list', {}, ...entries));
    this.rows = [...entries.map((b) => [b]), [this.back]];
  }

  private make(recipe: RecipeDef, item: ItemDef): void {
    const block = craftBlock(this.session, this.ctx.data, recipe);
    if (block) this.refuse(block === 'missing' ? 'ui.craft.missing' : 'ui.bag.full');
    else this.ask(item, 'ui.craft.make', 'ui.item.facts', {}, () => this.ctx.ui.push(new BrewScreen(this.ctx, this.session, recipe, () => this.refresh())));
  }
}

/** Turns of the spoon for one press of the button, one shake or one change of key. */
const TURNS_PER_PRESS = 0.2;
/** Acceleration change, in m/s², that counts as a shake. */
const SHAKE_FORCE = 14;
const SHAKE_PAUSE_MS = 90;
/** Turns a single pointer event can add, so a jump of the finger is not a whirl. */
const MAX_TURNS_PER_EVENT = 0.25;
/** Path of the spoon, in units of the stage around the centre of the pot. */
const SPOON = { x: 52, y: 17 };

/**
 * Potion minigame. Ingredients go into the pot by drag, tap or confirm. The spoon turns with circular
 * drags, quick swipes, alternating left and right, the button, or by shaking the phone.
 */
export class BrewScreen extends MenuScreen {
  private session: Session;
  private recipe: RecipeDef;
  private brew: Brew;
  private onDone: () => void;
  private phase: 'add' | 'stir' | 'done' = 'add';
  private zone = h('i', 'zone');
  private hint = h('p', 'brew-hint', { 'aria-live': 'polite' }, t('ui.brew.add'));
  private needle = h('i', 'needle');
  private progress = h('i');
  private timer = h('span');
  private ready = h('span');
  private spoon = img('brew/spoon', 'spoon');
  private pot: HTMLElement;
  private shelf = h('div', 'brew-shelf');
  private controls = h('div', 'brew-controls');
  private angle = 0;
  private lastSide: 'left' | 'right' | null = null;
  private bubble = 0;
  private stopShake: () => void = () => {};

  constructor(ctx: GameContext, session: Session, recipe: RecipeDef, onDone: () => void) {
    super(ctx, 'screen-brew');
    this.session = session;
    this.recipe = recipe;
    this.onDone = onDone;
    this.brew = new Brew(recipe, session.rng());
    this.pot = h('div', 'pot gesture', {}, img('brew/cauldron', 'cauldron'), this.spoon);
    const title = itemName(ctx.data.items[recipe.result_item_id]);
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', title);
    this.el.append(
      h('header', 'brew-head', {}, h('div', 'plate-line', {}, h('b', '', {}, title), this.timer),
        h('div', 'gauge', { role: 'img', 'aria-label': t('ui.brew.temperature') }, this.zone, this.needle),
        h('div', 'plate-line', {}, this.ready), h('div', 'meter brew-progress', {}, this.progress)),
      this.hint, this.pot, this.shelf, this.controls);
    this.fillShelf();
    this.listenToPot();
    this.show();
  }

  override onFocus(): void {
    this.ctx.audio.playMusic('crafting');
    super.onFocus();
  }

  onClose(): void {
    this.stopShake();
  }

  override onAction(e: ActionEvent): void {
    const { action } = e;
    if (this.phase === 'stir' && (action === 'left' || action === 'right')) {
      if (e.repeat || action === this.lastSide) return;
      this.lastSide = action;
      this.stir(TURNS_PER_PRESS);
    } else super.onAction(e);
  }

  /** Hands move at the same pace at every game speed, so this runs on real time. */
  update(dt: number): void {
    if (this.phase !== 'stir') return;
    this.brew.update(dt / this.ctx.settings.value.speed);
    this.show();
    if (this.brew.done) this.finish();
  }

  protected override cancel(): void {
    if (this.phase === 'done') {
      this.leave();
      return;
    }
    this.ctx.audio.playSfx('ui_back');
    if (this.phase === 'add') this.leave();
    else this.ctx.ui.push(new DialogScreen(this.ctx, { title: 'ui.brew.quit_title', body: 'ui.brew.quit_body', confirm: 'ui.brew.quit', cancel: 'ui.common.cancel', onConfirm: () => {
      consume(this.session, this.recipe);
      this.leave();
    } }));
  }

  private leave(): void {
    this.ctx.ui.close(this);
    this.onDone();
  }

  // --- Ingredients ---

  private fillShelf(): void {
    const { items } = this.ctx.data;
    const pieces = this.recipe.ingredients.flatMap((i) => Array.from({ length: i.qty }, () => items[i.item_id])).map((item) => this.ingredient(item));
    this.shelf.replaceChildren(...pieces);
    const back = this.button('ui.common.back', () => this.cancel());
    this.controls.replaceChildren(back);
    this.rows = [pieces, [back]];
  }

  /** A piece that can be dragged into the pot, or simply tapped. */
  private ingredient(item: ItemDef): HTMLButtonElement {
    const el = h('button', 'btn piece gesture', { type: 'button', 'aria-label': itemName(item) }, itemIcon(this.ctx, item));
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
      const pot = this.pot.getBoundingClientRect();
      if (dragged && e.type === 'pointerup' && e.clientX > pot.left && e.clientX < pot.right && e.clientY > pot.top && e.clientY < pot.bottom) this.add(el);
    };
    el.addEventListener('pointerup', drop);
    el.addEventListener('pointercancel', drop);
    el.addEventListener('click', () => { if (!dragged) this.add(el); });
    return el;
  }

  private add(el: HTMLElement): void {
    if (!el.isConnected) return;
    this.ctx.audio.playSfx('bubble');
    const [pieces, controls] = this.rows;
    const left = pieces.filter((p) => p !== el);
    el.remove();
    this.splash();
    if (!left.length) {
      this.startStirring();
      return;
    }
    this.rows = [left, controls];
    this.focused = left[0];
    left[0].focus({ preventScroll: true });
  }

  private splash(): void {
    this.pot.classList.remove('splash');
    void this.pot.offsetWidth;
    this.pot.classList.add('splash');
  }

  // --- Stirring ---

  private startStirring(): void {
    this.phase = 'stir';
    this.shelf.hidden = true;
    const stir = this.button('ui.brew.stir', () => this.stir(TURNS_PER_PRESS), 'btn-primary');
    const row: HTMLElement[] = [stir];
    if ('DeviceMotionEvent' in window && matchMedia('(pointer: coarse)').matches) row.push(this.button('ui.brew.shake', () => void this.listenToShakes()));
    this.controls.replaceChildren(...row);
    this.controls.classList.toggle('pair', row.length > 1);
    this.rows = [row];
    this.focused = stir;
    stir.focus({ preventScroll: true });
    this.show();
  }

  /** Any quick movement over the pot turns the spoon: circles, swipes, or a mouse shaken inside it. */
  private listenToPot(): void {
    const last = new Map<number, { x: number; y: number }>();
    this.pot.addEventListener('pointerdown', (e) => {
      this.pot.setPointerCapture(e.pointerId);
      last.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    this.pot.addEventListener('pointermove', (e) => {
      const from = last.get(e.pointerId);
      last.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!from || this.phase !== 'stir') return;
      // One turn is a circle halfway between the centre and the rim.
      const turn = Math.PI * this.pot.clientWidth * 0.4;
      this.stir(Math.min(MAX_TURNS_PER_EVENT, Math.hypot(e.clientX - from.x, e.clientY - from.y) / turn));
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) this.pot.addEventListener(type, (e) => last.delete(e.pointerId));
  }

  /** Asks for the motion sensor where the browser requires it. The finger always works as well. */
  private async listenToShakes(): Promise<void> {
    const motion = DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> };
    const allowed = window.isSecureContext && (!motion.requestPermission || (await motion.requestPermission().catch(() => 'denied')) === 'granted');
    if (this.phase !== 'stir') return;
    if (!allowed) {
      this.toast(t('ui.brew.shake_off'));
      return;
    }
    this.stopShake();
    this.toast(t('ui.brew.shake_on'));
    let before: DeviceMotionEventAcceleration | null = null;
    let next = 0;
    const onMotion = (e: DeviceMotionEvent): void => {
      const now = e.accelerationIncludingGravity;
      if (!now) return;
      const force = before ? Math.hypot(now.x! - before.x!, now.y! - before.y!, now.z! - before.z!) : 0;
      before = now;
      if (force < SHAKE_FORCE || e.timeStamp < next) return;
      next = e.timeStamp + SHAKE_PAUSE_MS;
      this.stir(TURNS_PER_PRESS);
    };
    window.addEventListener('devicemotion', onMotion);
    this.stopShake = () => window.removeEventListener('devicemotion', onMotion);
  }

  private stir(turns: number): void {
    if (this.phase !== 'stir' || this.ctx.ui.top !== this) return;
    this.brew.stir(turns);
    this.angle += turns * Math.PI * 2;
    this.bubble += turns;
    if (this.bubble < 1) return;
    this.bubble = 0;
    this.ctx.audio.playSfx('bubble');
  }

  private show(): void {
    const { brew } = this;
    const { from, to } = brew.zone;
    this.zone.style.left = `${from * 100}%`;
    this.zone.style.width = `${(to - from) * 100}%`;
    this.pot.style.setProperty('--burn', String(brew.burn));
    this.needle.style.left = `${brew.temperature * 100}%`;
    this.progress.style.width = `${(brew.held / HOLD_SECONDS) * 100}%`;
    this.timer.textContent = t('ui.brew.time', { seconds: Math.ceil(brew.timeLeft) });
    this.ready.textContent = t('ui.brew.ready', { percent: Math.floor((brew.held / HOLD_SECONDS) * 100) });
    this.spoon.style.setProperty('--x', String(Math.cos(this.angle) * SPOON.x));
    this.spoon.style.setProperty('--y', String(Math.sin(this.angle) * SPOON.y));
    if (this.phase !== 'stir') return;
    this.el.dataset.state = brew.state;
    const text = t(brew.state === 'cold' ? 'ui.brew.cold' : brew.state === 'hot' ? 'ui.brew.hot' : 'ui.brew.good');
    if (this.hint.textContent !== text) this.hint.textContent = text;
  }

  // --- Result ---

  private finish(): void {
    this.phase = 'done';
    this.stopShake();
    const { score, ruined, burn } = this.brew;
    if (ruined) {
      consume(this.session, this.recipe);
      this.ctx.audio.playSfx('ui_locked');
      this.showResult('ruined', h('p', '', {}, t(burn >= 1 ? 'ui.brew.ruined_burnt' : 'ui.brew.ruined_raw')));
      return;
    }
    const quality = qualityOf(score);
    const item = craft(this.session, this.ctx.data, this.recipe, score);
    this.ctx.audio.playSfx(quality === 'masterwork' ? 'level_up' : quality === 'standard' ? 'key_item' : 'ui_locked');
    this.showResult(quality, itemIcon(this.ctx, item), h('p', '', {}, itemName(item), h('small', '', {}, itemFacts(item)), h('small', '', {}, t('ui.brew.score', { score }))));
  }

  private showResult(outcome: Quality | 'ruined', ...details: HTMLElement[]): void {
    const done = this.button('ui.brew.done', () => this.leave(), 'btn-primary');
    this.rows = [[done]];
    this.focused = done;
    this.controls.hidden = true;
    this.hint.hidden = true;
    this.el.append(h('div', `panel dialog brew-result ${outcome}`, { role: 'status' }, h('h2', '', {}, t(`ui.brew.result.${outcome}`)), ...details, done));
    done.focus({ preventScroll: true });
  }
}
