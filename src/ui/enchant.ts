import type { GameContext } from '../core/context';
import type { ActionEvent, Direction } from '../core/input';
import { t } from '../core/i18n';
import type { Session } from '../core/session';
import type { RecipeDef } from '../rules/data';
import { Runes, RUNES } from '../rules/minigames';
import { STEP } from '../rules/world';
import { h, img } from './dom';
import { WorkScreen } from './work';

/** Distance of the runes from the centre, as a share of the circle. */
const RADIUS = 0.37;

/** Enchanting minigame. Runes light up one after the other, and the player touches them in the same order. The directions move between runes, and confirm touches one. */
export class EnchantScreen extends WorkScreen<Runes> {
  private runes = Array.from({ length: RUNES }, (_, i) => {
    const el = h('button', 'rune', { type: 'button', 'aria-label': t(`ui.enchant.rune.${i + 1}`) }, img(`craft/rune_${i + 1}`));
    el.addEventListener('click', () => this.touch(i));
    return el;
  });
  private circle = h('div', 'circle', {}, img('craft/circle', 'base'), ...this.runes);
  private lit: number | null = null;

  constructor(ctx: GameContext, session: Session, recipe: RecipeDef, onDone: () => void) {
    super(ctx, session, recipe, new Runes(recipe, session.rng), onDone, 'screen-enchant');
    this.layout([], this.circle);
    this.fillShelf(this.circle, 'ui.enchant.add', 'gather');
    this.show();
  }

  protected filled(): void {
    this.say(t('ui.enchant.start'));
    const begin = this.button('ui.forge.begin', () => this.begin(), 'btn-primary');
    const back = this.button('ui.common.back', () => this.cancel());
    this.setControls(begin, back);
    this.rows = [[begin, back]];
    this.focused = begin;
    begin.focus({ preventScroll: true });
  }

  private begin(): void {
    this.phase = 'work';
    // The buttons keep their room, so the circle does not move under the finger.
    this.controls.style.visibility = 'hidden';
    this.rows = [this.runes];
    this.focused = this.runes[0];
    this.focused.focus({ preventScroll: true });
  }

  override onAction(e: ActionEvent): void {
    if (this.phase === 'work' && e.action in STEP) this.lean(e.action as Direction);
    else super.onAction(e);
  }

  /** Moves the focus to the nearest rune on one side, wherever the circle has turned. */
  private lean(direction: Direction): void {
    const [dx, dy] = STEP[direction];
    const from = this.place(this.runes.indexOf(this.focused as HTMLButtonElement));
    let best = Infinity;
    let next: HTMLElement | null = null;
    this.runes.forEach((el, i) => {
      const at = this.place(i);
      const [x, y] = [at.x - from.x, at.y - from.y];
      const ahead = x * dx + y * dy;
      // A small tolerance leaves out the runes that stand level with this one.
      if (ahead < 0.05) return;
      const cost = Math.hypot(x, y) ** 2 / ahead;
      if (cost < best) [best, next] = [cost, el];
    });
    (next as HTMLElement | null)?.focus({ preventScroll: true });
  }

  /** Centre of a rune, as shares of the circle. */
  private place(i: number): { x: number; y: number } {
    const turn = (i / RUNES - 0.25 + this.work.angle) * Math.PI * 2;
    return { x: 0.5 + Math.cos(turn) * RADIUS, y: 0.5 + Math.sin(turn) * RADIUS };
  }

  private touch(rune: number): void {
    if (this.phase !== 'work' || this.ctx.ui.top !== this) return;
    const answer = this.work.touch(rune);
    if (!answer) return;
    const good = answer.right === rune;
    this.flash(this.runes[rune], good ? 'right' : 'wrong');
    if (!good) this.flash(this.runes[answer.right], 'missed');
    this.ctx.audio.playSfx(good ? 'gather' : 'attack_miss');
    this.el.dataset.state = good ? 'good' : 'poor';
  }

  private flash(el: HTMLElement, name: string): void {
    el.classList.remove('right', 'wrong', 'missed');
    void el.offsetWidth;
    el.classList.add(name);
  }

  protected advance(dt: number): void {
    this.work.update(dt);
  }

  protected ruinedText(): string {
    return 'ui.enchant.ruined';
  }

  protected override show(): void {
    super.show();
    const { work } = this;
    this.runes.forEach((el, i) => {
      const { x, y } = this.place(i);
      el.style.left = `${x * 100}%`;
      el.style.top = `${y * 100}%`;
      el.classList.toggle('lit', work.lit === i);
    });
    if (work.lit !== null && work.lit !== this.lit) this.ctx.audio.playSfx('ui_move');
    this.lit = work.lit;
    this.showProgress(work.touched.length / work.total, t('ui.enchant.ready', { done: Math.min(work.round + 1, work.rounds.length), total: work.rounds.length }));
    if (this.phase !== 'work') return;
    this.circle.classList.toggle('open', work.answering);
    this.say(t(work.answering ? 'ui.enchant.repeat' : 'ui.enchant.watch'));
  }
}
