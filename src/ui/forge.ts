import type { GameContext } from '../core/context';
import type { ActionEvent } from '../core/input';
import { t } from '../core/i18n';
import type { Session } from '../core/session';
import type { RecipeDef } from '../rules/data';
import { Forge, isPerfect, PERFECT_BLOW, type Spot } from '../rules/minigames';
import { h, img } from './dom';
import { WorkScreen } from './work';

/** The example before the work ends with a short rest, as a share of the ring. */
const EXAMPLE_REST = 0.3;

/** Forging minigame. Once the materials are on the anvil, an example shows the right moment. A tap on the glowing spot, the button or a confirm key strikes when the ring closes. */
export class ForgeScreen extends WorkScreen<Forge> {
  private ring = h('i', 'ring');
  private spot = h('div', 'spot', {}, this.ring, h('b', 'now', { 'aria-hidden': 'true' }, t('ui.forge.now')));
  private hammer = img('craft/hammer', 'hammer');
  /** Seconds of the example, or null when it is not on show. */
  private example: number | null = null;
  private anvil = h('div', 'anvil gesture', {}, img('craft/anvil', 'base'), img('craft/ingot', 'ingot'), this.spot, this.hammer);

  constructor(ctx: GameContext, session: Session, recipe: RecipeDef, onDone: () => void) {
    super(ctx, session, recipe, new Forge(recipe, session.rng), onDone, 'screen-forge');
    this.layout([], this.anvil);
    this.fillShelf(this.anvil, 'ui.forge.add', 'node_hit');
    this.anvil.addEventListener('pointerdown', (e) => {
      const box = this.anvil.getBoundingClientRect();
      this.strike((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.width);
    });
    this.show();
  }

  protected filled(): void {
    this.example = 0;
    this.say(t('ui.forge.start'));
    const begin = this.button('ui.forge.begin', () => this.begin(), 'btn-primary');
    const back = this.button('ui.common.back', () => this.cancel());
    this.setControls(begin, back);
    this.rows = [[begin, back]];
    this.focused = begin;
    begin.focus({ preventScroll: true });
  }

  override update(dt: number): void {
    super.update(dt);
    if (this.example === null) return;
    this.example += dt / this.ctx.settings.value.speed;
    const gap = 1 - ((this.example / this.work.ring) % (1 + EXAMPLE_REST));
    this.drawSpot(gap > -EXAMPLE_REST / 2 ? { x: 0.5, y: 0.3, gap: Math.max(0, gap), now: isPerfect(Math.max(0, gap)) } : null);
  }

  override onAction(e: ActionEvent): void {
    // Strikes on the press itself, whatever has the focus.
    if (this.phase === 'work' && e.action === 'confirm') this.strike();
    else super.onAction(e);
  }

  private begin(): void {
    this.phase = 'work';
    this.example = null;
    const strike = h('button', 'btn btn-primary strike', { type: 'button' }, t('ui.forge.strike'));
    // A click arrives when the finger leaves, which is too late for the rhythm.
    strike.addEventListener('pointerdown', () => this.strike());
    this.setControls(strike);
    this.rows = [[strike]];
    this.focused = strike;
    strike.focus({ preventScroll: true });
  }

  private strike(x?: number, y?: number): void {
    if (this.phase !== 'work' || this.ctx.ui.top !== this) return;
    const { spot } = this.work;
    const quality = this.work.strike(x, y);
    if (quality === null || !spot) return;
    for (const [k, v] of [['--px', spot.x], ['--py', spot.y]] as const) this.hammer.style.setProperty(k, String(v));
    this.hammer.classList.remove('blow');
    void this.hammer.offsetWidth;
    this.hammer.classList.add('blow');
    this.ctx.audio.playSfx(quality > 0 ? 'hammer' : 'attack_miss');
    this.judge(quality, spot.gap > 0);
  }

  private judge(quality: number, early: boolean): void {
    this.el.dataset.state = quality >= PERFECT_BLOW ? 'good' : quality > 0 ? '' : 'poor';
    if (quality >= PERFECT_BLOW) this.say(t('ui.forge.good'));
    else if (quality > 0) this.say(t(early ? 'ui.forge.early' : 'ui.forge.late'));
    else this.say(t(early ? 'ui.forge.too_early' : 'ui.forge.too_late'));
  }

  protected advance(dt: number): void {
    if (this.work.update(dt)) this.judge(0, false);
  }

  protected ruinedText(): string {
    return 'ui.forge.ruined';
  }

  protected override show(): void {
    super.show();
    const { struck, blows, spot } = this.work;
    this.showProgress(struck.length / blows, t('ui.forge.ready', { done: struck.length, total: blows }));
    if (this.example === null) this.drawSpot(this.phase === 'work' ? spot : null);
  }

  private drawSpot(spot: Spot | null): void {
    this.spot.hidden = !spot;
    if (!spot) return;
    this.spot.classList.toggle('ready', spot.now);
    for (const [k, v] of [['--px', spot.x], ['--py', spot.y], ['--gap', spot.gap]] as const) this.spot.style.setProperty(k, String(v));
  }
}
