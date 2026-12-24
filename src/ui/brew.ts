import type { GameContext } from '../core/context';
import type { ActionEvent } from '../core/input';
import { t } from '../core/i18n';
import type { Session } from '../core/session';
import { Brew, HOLD_SECONDS } from '../rules/crafting';
import type { RecipeDef } from '../rules/data';
import { h, img } from './dom';
import { WorkScreen } from './work';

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
export class BrewScreen extends WorkScreen<Brew> {
  private zone = h('i', 'zone');
  private needle = h('i', 'needle');
  private spoon = img('brew/spoon', 'spoon');
  private pot: HTMLElement;
  private angle = 0;
  private lastSide: 'left' | 'right' | null = null;
  private bubble = 0;
  private stopShake: () => void = () => {};

  constructor(ctx: GameContext, session: Session, recipe: RecipeDef, onDone: () => void) {
    super(ctx, session, recipe, new Brew(recipe, session.rng()), onDone, 'screen-brew');
    this.pot = h('div', 'pot gesture', {}, img('brew/cauldron', 'cauldron'), this.spoon);
    this.layout([h('div', 'gauge', { role: 'img', 'aria-label': t('ui.brew.temperature') }, this.zone, this.needle)], this.pot);
    this.fillShelf(this.pot, 'ui.brew.add', 'bubble');
    this.listenToPot();
    this.show();
  }

  override onAction(e: ActionEvent): void {
    const { action } = e;
    if (this.phase === 'work' && (action === 'left' || action === 'right')) {
      if (e.repeat || action === this.lastSide) return;
      this.lastSide = action;
      this.stir(TURNS_PER_PRESS);
    } else super.onAction(e);
  }

  protected advance(dt: number): void {
    this.work.update(dt);
  }

  protected ruinedText(): string {
    return this.work.burn >= 1 ? 'ui.brew.ruined_burnt' : 'ui.brew.ruined_raw';
  }

  protected override stop(): void {
    this.stopShake();
  }

  // --- Stirring ---

  protected filled(): void {
    this.phase = 'work';
    const stir = this.button('ui.brew.stir', () => this.stir(TURNS_PER_PRESS), 'btn-primary');
    const row: HTMLElement[] = [stir];
    if ('DeviceMotionEvent' in window && matchMedia('(pointer: coarse)').matches) row.push(this.button('ui.brew.shake', () => void this.listenToShakes()));
    this.setControls(...row);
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
      if (!from || this.phase !== 'work') return;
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
    if (this.phase !== 'work') return;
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
    if (this.phase !== 'work' || this.ctx.ui.top !== this) return;
    this.work.stir(turns);
    this.angle += turns * Math.PI * 2;
    this.bubble += turns;
    if (this.bubble < 1) return;
    this.bubble = 0;
    this.ctx.audio.playSfx('bubble');
  }

  protected override show(): void {
    super.show();
    const brew = this.work;
    const { from, to } = brew.zone;
    this.zone.style.left = `${from * 100}%`;
    this.zone.style.width = `${(to - from) * 100}%`;
    this.pot.style.setProperty('--burn', String(brew.burn));
    this.needle.style.left = `${brew.temperature * 100}%`;
    this.showProgress(brew.held / HOLD_SECONDS, t('ui.brew.ready', { percent: Math.floor((brew.held / HOLD_SECONDS) * 100) }));
    this.spoon.style.setProperty('--x', String(Math.cos(this.angle) * SPOON.x));
    this.spoon.style.setProperty('--y', String(Math.sin(this.angle) * SPOON.y));
    if (this.phase !== 'work') return;
    this.el.dataset.state = brew.state;
    this.say(t(brew.state === 'cold' ? 'ui.brew.cold' : brew.state === 'hot' ? 'ui.brew.hot' : 'ui.brew.good'));
  }
}
