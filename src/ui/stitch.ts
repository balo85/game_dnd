import type { GameContext } from '../core/context';
import type { ActionEvent } from '../core/input';
import { t } from '../core/i18n';
import type { Session } from '../core/session';
import type { RecipeDef } from '../rules/data';
import { Stitch, type Point } from '../rules/minigames';
import { h, img } from './dom';
import { WorkScreen } from './work';

const SVG = 'http://www.w3.org/2000/svg';
/** Quality from which a stitch is drawn as a good one. */
const GOOD = 0.5;
const PUSH: Record<string, Point> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

function shape(tag: 'path' | 'circle', className: string, attrs: Record<string, string>): SVGElement {
  const el = document.createElementNS(SVG, tag);
  el.setAttribute('class', className);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

/**
 * Tailoring minigame. Once the materials are on the frame, the finger or the mouse follows a dotted outline. With keys or the D-pad the
 * needle runs along the outline by itself and the directions bring it back to the line.
 */
export class StitchScreen extends WorkScreen<Stitch> {
  private cloth = h('div', 'cloth gesture', {}, img('craft/pelt', 'pelt'));
  private slide = h('div', 'slide');
  private pin = img('craft/needle', 'pin');
  private threads = { good: shape('path', 'thread good', {}), poor: shape('path', 'thread poor', {}) };
  private laid = false;
  private steered = false;
  private drawn = 0;
  private lifted = false;

  constructor(ctx: GameContext, session: Session, recipe: RecipeDef, onDone: () => void) {
    super(ctx, session, recipe, new Stitch(ctx.data.patterns[recipe.pattern!].points, recipe, session.rng()), onDone, 'screen-stitch');
    const { line } = this.work;
    const [[x, y]] = line;
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 1 0.84');
    svg.append(shape('path', 'dots', { d: `M${line.map((p) => p.join(' ')).join('L')}` }), this.threads.poor, this.threads.good, shape('circle', 'goal', { cx: String(x), cy: String(y), r: '0.03' }));
    this.slide.append(svg, this.pin);
    this.pin.style.cssText = `--px: ${x}; --py: ${y}`;
    this.cloth.append(this.slide);
    this.layout([], this.cloth);
    this.fillShelf(this.cloth, 'ui.stitch.add', 'gather');
    this.listen();
    this.show();
  }

  protected filled(): void {
    this.laid = true;
    this.cloth.classList.add('laid');
    this.say(t('ui.stitch.start'));
    const keys = this.button('ui.stitch.keys', () => this.startSteering(), 'btn-primary');
    const back = this.button('ui.common.back', () => this.cancel());
    this.setControls(keys, back);
    this.rows = [[keys, back]];
    this.focused = keys;
    keys.focus({ preventScroll: true });
  }

  override onAction(e: ActionEvent): void {
    // While sewing, the directions guide the needle.
    if (this.phase === 'work' && e.action in PUSH) return;
    super.onAction(e);
  }

  private startSteering(): void {
    if (this.phase !== 'ready') return;
    this.steered = true;
    this.begin();
  }

  private begin(): void {
    this.phase = 'work';
    // The buttons keep their room, so the cloth does not move under the finger.
    this.controls.style.visibility = 'hidden';
  }

  private listen(): void {
    let finger: number | null = null;
    const place = (e: PointerEvent): Point => {
      const box = this.cloth.getBoundingClientRect();
      return [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.width];
    };
    this.cloth.addEventListener('pointerdown', (e) => {
      if (!this.laid || this.steered || this.phase === 'done' || finger !== null) return;
      const [x, y] = place(e);
      const [sx, sy] = this.work.line[0];
      // The work begins on the starting circle.
      if (this.phase === 'ready' && Math.hypot(x - sx, y - sy) > 0.12) return;
      finger = e.pointerId;
      this.cloth.setPointerCapture(e.pointerId);
      if (this.phase === 'ready') this.begin();
      this.lifted = false;
      this.follow([x, y]);
    });
    this.cloth.addEventListener('pointermove', (e) => {
      if (e.pointerId === finger && this.phase === 'work') for (const p of e.getCoalescedEvents?.() ?? []) this.follow(place(p));
      if (e.pointerId === finger && this.phase === 'work') this.follow(place(e));
    });
    for (const type of ['pointerup', 'pointercancel'] as const) this.cloth.addEventListener(type, (e) => {
      if (e.pointerId !== finger) return;
      finger = null;
      this.lifted = true;
      this.work.lift();
    });
  }

  private follow([x, y]: Point): void {
    if (this.ctx.ui.top !== this) return;
    this.work.touch(x, y);
    const [dx, dy] = this.work.offset;
    this.placePin([x - dx, y - dy]);
  }

  protected advance(dt: number): void {
    this.work.update(dt);
    if (!this.steered) return;
    this.work.steer(dt, PUSH[this.ctx.input.heldDirection() ?? ''] ?? [0, 0]);
    this.placePin(this.work.needle);
  }

  private placePin([x, y]: Point): void {
    this.pin.style.setProperty('--px', String(x));
    this.pin.style.setProperty('--py', String(y));
  }

  protected ruinedText(): string {
    return 'ui.stitch.ruined';
  }

  protected override show(): void {
    super.show();
    const { work } = this;
    const share = work.at / (work.line.length - 1);
    const [dx, dy] = work.offset;
    this.slide.style.transform = `translate(${dx * 100}%, ${(dy / 0.84) * 100}%)`;
    this.showProgress(share, t('ui.stitch.ready', { percent: Math.floor(share * 100) }));
    if (work.at > this.drawn) {
      if (Math.floor(work.at / 8) > Math.floor(this.drawn / 8)) this.ctx.audio.playSfx('stitch');
      this.drawn = work.at;
      for (const kind of ['good', 'poor'] as const) this.threads[kind].setAttribute('d', work.sewn.map((q, i) => ((q >= GOOD) === (kind === 'good') ? `M${work.line[i].join(' ')}L${work.line[i + 1].join(' ')}` : '')).join(''));
    }
    if (this.phase !== 'work') return;
    this.el.dataset.state = (work.sewn.at(-1) ?? 1) >= GOOD ? 'good' : 'poor';
    this.say(t(this.steered ? 'ui.stitch.steer' : this.lifted ? 'ui.stitch.lifted' : 'ui.stitch.go'));
  }
}
