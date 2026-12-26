// Dependency-free pixel raster toolkit used to author the game's PNG art.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
export const pal = (s) => s.split(' ').map((c) => hex('#' + c));
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x, y) => (B4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

/** Picks a colour from an ordered ramp, dithering between neighbours. */
export function ramp(cols, t, x = 0, y = 0, dither = 1) {
  const f = clamp(t) * (cols.length - 1);
  const i = Math.min(cols.length - 2, Math.floor(f));
  const th = 0.5 + (bayer(x, y) - 0.5) * dither;
  return f - i > th ? cols[i + 1] : cols[i];
}

export function hash(x, y = 0, s = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2147483647 - 58);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Value noise; px/py set an optional repeat period in cells. */
export function noise(x, y, s = 0, px = 0, py = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const u = x - xi, v = y - yi;
  const w = (n, p) => (p ? ((n % p) + p) % p : n);
  const g = (a, b) => hash(w(a, px), w(b, py), s);
  const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  return lerp(lerp(g(xi, yi), g(xi + 1, yi), su), lerp(g(xi, yi + 1), g(xi + 1, yi + 1), su), sv);
}
export const fbm = (x, y, s = 0) =>
  noise(x, y, s) * 0.55 + noise(x * 2, y * 2, s + 1) * 0.3 + noise(x * 4, y * 4, s + 2) * 0.15;

/** Closed Catmull-Rom curve through the given points. */
export function curve(pts, n = 8) {
  const out = [];
  const L = pts.length;
  for (let i = 0; i < L; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => pts[(i + k + L) % L]);
    for (let j = 0; j < n; j++) {
      const t = j / n;
      out.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t +
        (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)));
    }
  }
  return out;
}

export class Mask {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8Array(w * h); }
  has(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h && this.d[y * this.w + x] === 1; }
  each(fn) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.d[y * this.w + x]) fn(x, y); }
  poly(pts) {
    for (let y = 0; y < this.h; y++) {
      const xs = [];
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
        const cy = y + 0.5;
        if ((y1 <= cy) !== (y2 <= cy)) xs.push(x1 + ((cy - y1) / (y2 - y1)) * (x2 - x1));
      }
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2)
        for (let x = Math.max(0, Math.ceil(xs[i] - 0.5)); x < Math.min(this.w, xs[i + 1] - 0.5); x++) this.d[y * this.w + x] = 1;
    }
    return this;
  }
  spline(pts) { return this.poly(curve(pts)); }
  ell(cx, cy, rx, ry = rx) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++)
      if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1) this.d[y * this.w + x] = 1;
    return this;
  }
  /** Tapered limb between two points. */
  limb(x1, y1, x2, y2, r1, r2 = r1) {
    const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1)) + 1;
    for (let i = 0; i <= n; i++) this.ell(lerp(x1, x2, i / n), lerp(y1, y2, i / n), lerp(r1, r2, i / n));
    return this;
  }
}

export class Img {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8Array(w * h * 4); }
  mask() { return new Mask(this.w, this.h); }
  alpha(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.d[(y * this.w + x) * 4 + 3]; }
  get(x, y) { const i = (y * this.w + x) * 4; return [this.d[i], this.d[i + 1], this.d[i + 2]]; }
  set(x, y, c, a = 1) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0 || !c) return this;
    const i = (y * this.w + x) * 4;
    const ba = this.d[i + 3] / 255, oa = a + ba * (1 - a);
    for (let k = 0; k < 3; k++) this.d[i + k] = Math.round((c[k] * a + this.d[i + k] * ba * (1 - a)) / oa);
    this.d[i + 3] = Math.round(oa * 255);
    return this;
  }
  rect(x, y, w, h, c, a = 1) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, typeof c === 'function' ? c(x + i, y + j) : c, a);
    return this;
  }
  line(x1, y1, x2, y2, c, t = 1) {
    const n = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
    for (let i = 0; i <= n; i++) this.rect(Math.round(lerp(x1, x2, i / n)), Math.round(lerp(y1, y2, i / n)), t, t, c);
    return this;
  }
  fill(mask, fn) { mask.each((x, y) => { const c = typeof fn === 'function' ? fn(x, y) : fn; if (c) this.set(x, y, c); }); return this; }
  /** Volume-shaded part: lit from the upper left, with a dark inner edge that separates parts. */
  part(mask, cols, { lx = -0.55, ly = -0.8, tex = 0.12, scale = 4, edge = true, bias = 0 } = {}) {
    let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
    mask.each((x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0 + 1) / 2, ry = (y1 - y0 + 1) / 2;
    mask.each((x, y) => {
      const l = ((x - cx) / rx) * lx + ((y - cy) / ry) * ly;
      let t = 0.5 + l * 0.5 + bias + (noise(x / scale, y / scale, 7) - 0.5) * tex * 2;
      if (edge && (!mask.has(x + 1, y) || !mask.has(x, y + 1))) t -= 0.35;
      this.set(x, y, ramp(cols, t, x, y, 0.55));
    });
    return this;
  }
  outline(c) {
    const add = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++)
      if (!this.alpha(x, y) && (this.alpha(x - 1, y) || this.alpha(x + 1, y) || this.alpha(x, y - 1) || this.alpha(x, y + 1))) add.push([x, y]);
    add.forEach(([x, y]) => this.set(x, y, c));
    return this;
  }
  /** Lights silhouette pixels that face the direction (dx, dy). */
  rim(c, dx, dy, a = 0.8) {
    const add = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++)
      if (this.alpha(x, y) && ((dx && !this.alpha(x + dx, y)) || (dy && !this.alpha(x, y + dy)))) add.push([x, y]);
    add.forEach(([x, y]) => this.set(x, y, c, a));
    return this;
  }
  grade(m, add = [0, 0, 0]) {
    for (let i = 0; i < this.d.length; i += 4) for (let k = 0; k < 3; k++) this.d[i + k] = clamp(this.d[i + k] * m[k] + add[k], 0, 255);
    return this;
  }
  blit(src, dx, dy, { flip = false } = {}) {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) {
      const a = src.alpha(x, y);
      if (a) this.set(dx + (flip ? src.w - 1 - x : x), dy + y, src.get(x, y), a / 255);
    }
    return this;
  }
  /** Copy with every pixel repeated `n` times, so the edges stay sharp. */
  enlarge(n) {
    const big = new Img(this.w * n, this.h * n);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.alpha(x, y)) big.rect(x * n, y * n, n, n, this.get(x, y), this.alpha(x, y) / 255);
    return big;
  }
  /** Dithered radial light, brightest in the middle. */
  glow(cx, cy, r, cols, strength = 1, ry = r) {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const t = 1 - Math.hypot((x - cx) / r, (y - cy) / ry);
      if (t <= 0) continue;
      const a = Math.floor(t * t * 8 + bayer(x, y)) / 8;
      this.set(x, y, ramp(cols, t, x, y), a * strength);
    }
    return this;
  }
  save(path) {
    mkdirSync(dirname(path), { recursive: true });
    const raw = Buffer.alloc((this.w * 4 + 1) * this.h);
    for (let y = 0; y < this.h; y++) Buffer.from(this.d.buffer, y * this.w * 4, this.w * 4).copy(raw, y * (this.w * 4 + 1) + 1);
    const crcT = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
    const chunk = (type, data) => {
      const b = Buffer.concat([Buffer.from(type), data]);
      let c = 0xffffffff;
      for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8);
      const out = Buffer.alloc(b.length + 8);
      out.writeUInt32BE(data.length, 0); b.copy(out, 4); out.writeUInt32BE((c ^ 0xffffffff) >>> 0, b.length + 4);
      return out;
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(this.w, 0); ihdr.writeUInt32BE(this.h, 4); ihdr[8] = 8; ihdr[9] = 6;
    writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
  }
}

const GLYPHS = {
  A: '01110 10001 10001 11111 10001 10001 10001', B: '11110 10001 11110 10001 10001 10001 11110',
  C: '01111 10000 10000 10000 10000 10000 01111', D: '11110 10001 10001 10001 10001 10001 11110',
  E: '11111 10000 11110 10000 10000 10000 11111', F: '11111 10000 11110 10000 10000 10000 10000', I: '01110 00100 00100 00100 00100 00100 01110',
  M: '10001 11011 10101 10101 10001 10001 10001', P: '11110 10001 10001 11110 10000 10000 10000',
  S: '01111 10000 01110 00001 00001 00001 11110', W: '10001 10001 10001 10101 10101 11011 10001',
  x: '00000 00000 10001 01010 00100 01010 10001', 1: '00100 01100 00100 00100 00100 00100 01110',
  2: '01110 10001 00001 00110 01000 10000 11111',
};
export function glyphs(img, text, x, y, c, s = 1) {
  [...text].forEach((ch, i) => GLYPHS[ch].split(' ').forEach((row, j) =>
    [...row].forEach((b, k) => { if (b === '1') img.rect(x + (i * 6 + k) * s, y + j * s, s, s, c); })));
}
