import type { RecipeDef } from './data';
import type { Rng } from './dice';

/** What every crafting minigame tells its screen. */
export interface Work {
  readonly timeLeft: number;
  readonly done: boolean;
  /** From 0 to 100. */
  readonly score: number;
  /** Nothing usable came out. */
  readonly ruined: boolean;
}

/** Below this score the materials are wasted. */
export const RUINED_BELOW = 20;

type Timed = Pick<RecipeDef, 'tier' | 'time_limit_sec'>;
export type Point = readonly [number, number];

/** 1 for an error within the tight limit, 0 from the loose limit on. */
const credit = (error: number, tight: number, loose: number): number => Math.min(1, Math.max(0, (loose - error) / (loose - tight)));

/** Pieces the outline is divided into. */
const STITCHES = 200;
/** Pieces ahead of the needle that the finger can reach at once, so it cannot cut across the shape. */
const AHEAD = 12;
/** Distances from the line, where 1 is the width of the cloth. The same for every item. */
const LINE_TIGHT = 0.015;
const LINE_LOOSE = 0.055;
/** Farther than this the thread does not follow the finger. */
const LINE_LOST = 0.15;
/** Points lost each time the finger leaves the cloth. */
const LIFT_PENALTY = 8;
/** Slide of the cloth for major items. */
const CLOTH_REACH = 0.08;
const CLOTH_PERIOD = 4.5;
/** Steered sewing: share of the time limit it takes, and sideways speeds. */
const STEERED_SHARE = 0.8;
const STEER_SPEED = 0.36;
const PULL_SPEED = 0.25;

/** Tailoring: follow a closed outline in one go, by finger or by steering a needle that moves on its own. */
export class Stitch implements Work {
  /** The outline as evenly spaced points. The last one is the first again. */
  readonly line: Point[];
  timeLeft: number;
  /** Next piece to sew. */
  at = 0;
  /** Quality of each sewn piece, from 0 to 1. */
  readonly sewn: number[] = [];
  /** Sideways distance of the steered needle from the line. */
  side = 0;
  private limit: number;
  private major: boolean;
  private phase: number;
  private time = 0;
  private lifts = 0;
  private last: Point | null = null;
  private travelled = 0;

  constructor(outline: readonly Point[], recipe: Timed, phase = 0) {
    this.line = spread([...outline, outline[0]], STITCHES);
    this.major = recipe.tier === 'major';
    this.phase = phase;
    this.limit = this.timeLeft = recipe.time_limit_sec;
  }

  /** How far the cloth has slid. Always still for minor items. */
  get offset(): Point {
    if (!this.major) return [0, 0];
    const turn = (this.time / CLOTH_PERIOD + this.phase) * Math.PI * 2;
    return [Math.sin(turn) * CLOTH_REACH, Math.sin(turn * 2) * CLOTH_REACH * 0.5];
  }

  get done(): boolean {
    return this.at >= STITCHES || this.timeLeft <= 0;
  }

  get score(): number {
    const sum = this.sewn.reduce((a, b) => a + b, 0);
    return Math.max(0, Math.round((100 * sum) / STITCHES - this.lifts * LIFT_PENALTY));
  }

  get ruined(): boolean {
    return this.score < RUINED_BELOW;
  }

  /** The finger is at a point of the cloth, seen before the slide. */
  touch(x: number, y: number): void {
    const [dx, dy] = this.offset;
    const to: Point = [x - dx, y - dy];
    const from = this.last ?? to;
    // A quick finger sends few events, so the path between two of them is walked in short steps.
    const steps = Math.max(1, Math.ceil(distance(from, to) / 0.01));
    for (let i = 1; i <= steps && !this.done; i++) this.sewTo([from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]);
    this.last = to;
  }

  lift(): void {
    if (this.last && this.at > 0 && !this.done) this.lifts++;
    this.last = null;
  }

  /** Advances by real seconds. */
  update(dt: number): void {
    if (this.done) return;
    this.time += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
  }

  /** Moves the needle along by itself while the hero corrects it. The direction is where the player pushes on screen. */
  steer(dt: number, push: Point): void {
    if (this.done) return;
    const [nx, ny] = this.normal;
    const pull = PULL_SPEED * (this.major ? 1.3 : 1) * Math.sin((this.time / 1.9 + this.phase) * Math.PI * 2);
    this.side = Math.min(LINE_LOST, Math.max(-LINE_LOST, this.side + (pull + (push[0] * nx + push[1] * ny) * STEER_SPEED) * dt));
    this.travelled += (dt * STITCHES) / (this.limit * STEERED_SHARE);
    while (this.at < Math.min(STITCHES, Math.floor(this.travelled))) this.sew(Math.abs(this.side));
  }

  /** Needle of the steered mode, before the slide of the cloth. */
  get needle(): Point {
    const [x, y] = this.line[Math.min(this.at, STITCHES)];
    const [nx, ny] = this.normal;
    return [x + nx * this.side, y + ny * this.side];
  }

  private get normal(): Point {
    const a = this.line[Math.min(this.at, STITCHES - 1)];
    const b = this.line[Math.min(this.at, STITCHES - 1) + 1];
    const length = distance(a, b) || 1;
    return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
  }

  private sewTo(p: Point): void {
    let best = this.at;
    let error = Infinity;
    for (let i = this.at; i <= Math.min(STITCHES, this.at + AHEAD); i++) {
      const d = distance(p, this.line[i]);
      if (d < error) [best, error] = [i, d];
    }
    if (error > LINE_LOST) return;
    while (this.at < best) this.sew(error);
  }

  private sew(error: number): void {
    this.sewn.push(credit(error, LINE_TIGHT, LINE_LOOSE));
    this.at++;
  }
}

const distance = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Splits a broken line into equal pieces. */
function spread(points: Point[], pieces: number): Point[] {
  const lengths = points.slice(1).map((p, i) => distance(points[i], p));
  const step = lengths.reduce((a, b) => a + b, 0) / pieces;
  const out: Point[] = [];
  let segment = 0;
  let before = 0;
  for (let i = 0; i <= pieces; i++) {
    while (segment < lengths.length - 1 && before + lengths[segment] < i * step) before += lengths[segment++];
    const k = Math.min(1, (i * step - before) / lengths[segment]);
    const [a, b] = [points[segment], points[segment + 1]];
    out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
  }
  return out;
}

/** Blows of a piece, and seconds a ring takes to close. Major items are faster. */
const FORGING = { minor: { blows: 6, ring: 2 }, major: { blows: 8, ring: 1.1 } };
/** Errors as a share of the ring, so the good distance between the two circles looks the same for every item. */
const BLOW_TIGHT = 0.04;
const BLOW_LOOSE = 0.17;
/** Blows before this share of the ring do nothing: the hammer waits for the ring to come near. */
const BLOW_OPEN = 0.6;
/** Quality from which a blow is a perfect one. */
export const PERFECT_BLOW = 0.85;
const FIRST_RING_AFTER = 0.4;
/** Reach of a tap around its spot, where 1 is the width of the anvil. */
const SPOT_RADIUS = 0.16;

export interface Spot { x: number; y: number; /** Share of the ring still to close. Negative when late. */ gap: number; /** A blow now is a perfect one. */ now: boolean }

const blowQuality = (gap: number): number => credit(Math.abs(gap), BLOW_TIGHT, BLOW_LOOSE);
export const isPerfect = (gap: number): boolean => blowQuality(gap) >= PERFECT_BLOW;

/** Forging: hit each glowing spot when its ring closes. The spots stand still and the rhythm is even. */
export class Forge implements Work {
  readonly blows: number;
  /** Seconds a ring takes to close. */
  readonly ring: number;
  /** Quality of each blow so far, from 0 to 1. */
  readonly struck: number[] = [];
  private time = 0;
  private beats: { at: number; x: number; y: number }[];

  constructor(recipe: Timed, rng: Rng) {
    ({ blows: this.blows, ring: this.ring } = FORGING[recipe.tier]);
    const pace = recipe.time_limit_sec / this.blows;
    this.beats = Array.from({ length: this.blows }, (_, i) => ({ at: FIRST_RING_AFTER + this.ring + i * pace, x: 0.28 + rng() * 0.44, y: 0.25 + rng() * 0.1 }));
  }

  get timeLeft(): number {
    return Math.max(0, this.beats[this.blows - 1].at + BLOW_LOOSE * this.ring - this.time);
  }

  get done(): boolean {
    return this.struck.length >= this.blows;
  }

  get score(): number {
    return Math.round((100 * this.struck.reduce((a, b) => a + b, 0)) / this.blows);
  }

  get ruined(): boolean {
    return this.score < RUINED_BELOW;
  }

  /** The glowing spot, or null between two rings. */
  get spot(): Spot | null {
    const beat = this.beats[this.struck.length];
    if (!beat) return null;
    const gap = (beat.at - this.time) / this.ring;
    return gap > 1 ? null : { x: beat.x, y: beat.y, gap, now: isPerfect(gap) };
  }

  /** Hits the spot, or the given point of the anvil. Returns the quality of the blow, or null when there was nothing to hit. */
  strike(x?: number, y?: number): number | null {
    const { spot } = this;
    if (!spot || spot.gap > BLOW_OPEN || (x !== undefined && y !== undefined && Math.hypot(x - spot.x, y - spot.y) > SPOT_RADIUS)) return null;
    const quality = blowQuality(spot.gap);
    this.struck.push(quality);
    return quality;
  }

  /** Advances by real seconds. Returns true when a spot went cold without a blow. */
  update(dt: number): boolean {
    if (this.done) return false;
    this.time += dt;
    if (this.beats[this.struck.length].at - this.time >= -BLOW_LOOSE * this.ring) return false;
    this.struck.push(0);
    return true;
  }
}
