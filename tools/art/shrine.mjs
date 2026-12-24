// Dawn Shrine: stone floor, altar of the sun and light pillars.
import { Img, pal, hex, ramp, noise, hash } from './lib.mjs';

const T = 32;
const INK = hex('#141826');
const SLAB = pal('4a5068 6a7288 8c94a4 b0b6bc d4d6cc');
const MARBLE = pal('4c4a68 7c7c98 aeb0c0 dcdcd8 fffaf0');
const GOLD = pal('7a4410 c07c1c f0b838 ffe888');
const MOSS = pal('1c463a 2a6044 3f7c4c 68a058');
const tn = (x, y, cell, s) => noise(x / cell, y / cell, s, T / cell, T / cell);

export function floor(seed) {
  const img = new Img(T, T);
  img.rect(0, 0, T, T, (x, y) => {
    const row = y >> 4, sx = (x + row * 8) % 16, sy = y % 16;
    if (sx === 0 || sy === 0) return hash(x, y, seed) > 0.72 ? MOSS[1] : SLAB[0];
    const tone = 0.5 + (hash((x + row * 8) >> 4, row, seed) - 0.5) * 0.16 + (tn(x, y, 8, 81) - 0.5) * 0.3;
    return ramp(SLAB, tone + (sx === 1 || sy === 1 ? 0.14 : 0) - (sx === 15 || sy === 15 ? 0.12 : 0), x, y, 0.5);
  });
  if (seed === 2) { img.line(9, 5, 14, 11, SLAB[0]); img.line(14, 11, 12, 14, SLAB[0]); img.rect(22, 24, 4, 2, MOSS[2]); img.rect(23, 23, 2, 1, MOSS[3]); }
  return img;
}

export function pillar() {
  const img = new Img(T, 64);
  img.fill(img.mask().ell(16, 59, 13, 4), hex('#1c2a30'));
  img.rect(5, 52, 22, 8, (x, y) => ramp(MARBLE, 0.9 - x / 40 - (y === 59 ? 0.3 : 0), x, y));
  img.rect(8, 22, 16, 30, (x, y) => ramp(MARBLE, 0.95 - (x - 8) / 22 - (x % 4 === 3 ? 0.22 : 0), x, y));
  img.rect(5, 17, 22, 6, (x, y) => ramp(MARBLE, 1 - x / 40 - (y === 22 ? 0.3 : 0), x, y));
  img.part(img.mask().poly([[16, 1], [22, 9], [16, 17], [10, 9]]), GOLD);
  img.rect(14, 6, 2, 4, hex('#ffffff'));
  img.rect(8, 45, 5, 3, MOSS[2]); img.rect(9, 43, 3, 2, MOSS[3]);
  return img.outline(INK);
}

export function altar() {
  const img = new Img(128, 128);
  img.fill(img.mask().ell(64, 120, 62, 7), hex('#1c2a30'));
  for (const [x, y, w, h] of [[2, 106, 124, 16], [12, 92, 104, 14]]) img.rect(x, y, w, h, (px, py) => ramp(MARBLE, 0.85 - (px - x) / (w * 2.4) + (py === y ? 0.25 : 0) - (py > y + h - 3 ? 0.35 : 0) - ((px - x) % 26 === 25 ? 0.3 : 0), px, py));
  // Two robed keepers hold up the sun.
  for (const s of [-1, 1]) {
    const cx = 64 + s * 30;
    img.part(img.mask().spline([[cx - 9, 92], [cx - 7, 62], [cx, 52], [cx + 7, 62], [cx + 9, 92]]), MARBLE, { tex: 0.2, scale: 3 });
    img.part(img.mask().limb(cx, 62, 64 + s * 14, 44, 4, 3), MARBLE);
    img.part(img.mask().ell(cx, 48, 6, 7), MARBLE);
    img.rect(cx - 1, 66, 2, 22, MARBLE[1]);
  }
  img.rect(55, 60, 18, 32, (x, y) => ramp(MARBLE, 0.8 - (x - 55) / 30 - (y < 63 ? -0.2 : 0), x, y));
  for (let a = 0; a < 12; a++) {
    const t = (a * Math.PI) / 6, r = a % 2 ? 25 : 31, p = (d, o) => [64 + Math.cos(t + o) * d, 33 + Math.sin(t + o) * d];
    img.part(img.mask().poly([p(17, -0.2), p(r, 0), p(17, 0.2)]), GOLD);
  }
  img.part(img.mask().ell(64, 33, 18), GOLD, { tex: 0.12 });
  img.fill(img.mask().ell(64, 33, 11), (x, y) => ramp(GOLD, 1.05 - Math.hypot(x - 60, y - 29) / 20, x, y));
  for (const [x, y] of [[20, 90], [104, 89], [8, 104], [90, 104]]) { img.rect(x, y, 7, 4, MOSS[2]); img.rect(x + 2, y - 1, 4, 2, MOSS[3]); }
  // Candles.
  for (const x of [44, 52, 76, 84]) { img.rect(x, 86, 3, 7, hex('#f4ecd0')); img.rect(x, 82, 3, 4, hex('#ffb040')); img.set(x + 1, 82, hex('#fff4b0')); }
  return img.outline(INK);
}
