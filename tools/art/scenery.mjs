// Backdrops: night sky, Oakhaven village (calm / burning) and the temple interior.
import { Img, pal, hex, ramp, noise, fbm, hash, clamp, bayer, curve } from './lib.mjs';

const W = 360, H = 640;
const STONE = pal('3a3848 565468 7a788c a3a1b0 cfccd2');
const PLASTER = pal('8a7658 b39c74 d6c198 ecdcb6');
const WOOD = pal('2e1c14 4a2e1e 6d452a 8f6038');
const ROOFS = { red: pal('4e1d1c 7c2e26 a8452f cf6a3e'), blue: pal('1f2c48 2f4568 44648c 6488ac'), brown: pal('3a2418 5c3a24 805434 a87446') };
const LEAF = pal('16301f 22492a 356a34 558c40 82ac50');
const GRASS = pal('1f3f28 2c5a30 3f7638 5a9444 7db052');
const DIRT = pal('5a4030 7a5a3e 9a7650 b89468');
export const LIT = pal('d8702a f4a83c ffd866 fff4b0');
const FIRE = pal('8a1c1c d8431f f58a2a ffd257 fff6c0');

export const AMBIENT = {
  night: { m: [0.44, 0.52, 0.86], add: [4, 6, 22] },
  fire: { m: [0.72, 0.42, 0.42], add: [26, 6, 12] },
};

export function sky(kind) {
  const img = new Img(W, H);
  const cols = kind === 'night'
    ? pal('0b1030 101a44 18285c 234078 3a5f94 6a8cb0 a8b0c0')
    : pal('12091e 24102e 421a38 702a3a a8432e d8702e f2a548');
  img.rect(0, 0, W, H, (x, y) => ramp(cols, y / 440, x, y));
  for (let i = 0; i < 260; i++) {
    const x = Math.floor(hash(i, 1) * W), y = Math.floor(hash(i, 2) ** 1.3 * 380), b = hash(i, 3);
    if (kind !== 'night' && b < 0.6) continue;
    img.set(x, y, hex(b > 0.8 ? '#ffffff' : '#a8c0ee'), b > 0.8 ? 1 : 0.7);
    if (b > 0.96) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) img.set(x + dx, y + dy, hex('#a8c0ee'), 0.6);
  }
  if (kind === 'night') {
    img.glow(292, 284, 64, pal('4a6aa8 9ab8e0 dcecff'), 0.5);
    const moon = img.mask().ell(292, 284, 19);
    img.fill(moon, (x, y) => ramp(pal('b8bcc8 e0dcd0 fbf4dc fffdf0'), 0.8 - Math.hypot(x - 286, y - 278) / 60 - (fbm(x / 7, y / 7, 5) > 0.58 ? 0.35 : 0), x, y));
  }
  const cc = kind === 'night' ? pal('1c2c60 2c4680 4a6a9c 8098bc') : pal('1c0e22 341828 5e2430 96402c');
  for (let y = 60; y < 420; y++) for (let x = 0; x < W; x++) {
    const n = fbm(x / 70, y / 20, 31) - 0.53 - Math.abs(y - 250) / 1900 + (kind === 'fire' ? 0.06 : 0);
    if (n > 0.012 * bayer(x, y)) img.set(x, y, ramp(cc, n * 5 + 0.15, x, y), kind === 'night' ? 0.85 : 1);
  }
  return img;
}

export function hills(kind) {
  const img = new Img(W, H);
  const layers = kind === 'night'
    ? [[356, 26, 90, pal('22386a 2c4a7c')], [384, 20, 60, pal('182c52 213c62')], [408, 14, 40, pal('10203c 183048')]]
    : [[356, 26, 90, pal('5a2434 7c3438')], [384, 20, 60, pal('3c1828 562430')], [408, 14, 40, pal('240f1c 381826')]];
  layers.forEach(([base, amp, scale, c], k) => {
    for (let x = 0; x < W; x++) {
      const ridge = base - noise(x / scale, k * 9, 40) * amp * 2 + amp;
      const tree = k ? Math.abs(((x + k * 3) % 7) - 3) * (1.4 + k * 0.5) + hash(Math.floor((x + k * 3) / 7), k) * 5 : 0;
      for (let y = Math.floor(ridge + tree - k * 4); y < 470; y++) img.set(x, y, ramp(c, 1 - (y - ridge) / 50, x, y));
    }
  });
  return img;
}

function windowAt(img, em, x, y, w, h, arch = false) {
  img.rect(x - 1, y - 1, w + 2, h + 2, WOOD[0]);
  em.push(() => img.rect(x, y, w, h, (px, py) => {
    if (arch && py < y + 2 && (px < x + 2 - (py - y) || px > x + w - 3 + (py - y))) return WOOD[0];
    if (px === x + (w >> 1) || py === y + Math.floor(h * 0.45)) return WOOD[1];
    return ramp(LIT, 1 - (py - y) / h * 0.8, px, py);
  }));
}

function shingles(img, mask, cols, seed, burnt) {
  let y0 = 1e9, y1 = 0;
  mask.each((_, y) => { y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  mask.each((x, y) => {
    const row = Math.floor((y - y0) / 4), inRow = (y - y0) % 4;
    const col = Math.floor((x + (row % 2) * 3) / 6), inCol = (x + (row % 2) * 3) % 6;
    let t = 0.85 - ((y - y0) / (y1 - y0 + 1)) * 0.35 + (hash(col, row, seed) - 0.5) * 0.35;
    if (inRow === 3) t -= 0.45; else if (inCol === 5) t -= 0.25;
    if (inRow === 0) t += 0.12;
    const hole = burnt ? fbm(x / 13, y / 9, seed) : 0;
    if (hole > 0.56) { img.set(x, y, (x + y) % 9 === 0 ? WOOD[1] : hex('#170c10')); return; }
    if (hole > 0.5) t -= 0.5;
    img.set(x, y, ramp(cols, t, x, y, 0.4));
  });
}

/** Timber-framed cottage; (x, base) is the lower-left corner of the wall. */
export function house(dst, amb, { x, base, w, h, roof, rh, seed, gable = false, burnt = false }) {
  const img = new Img(w + 30, h + rh + 30);
  const em = [];
  const ox = 15, oy = rh + 20, by = oy + h;
  const chx = ox + (gable ? 4 : w - 18);
  if (!burnt || seed % 2) {
    img.rect(chx, oy - rh - 7, 9, rh, (px, py) => ramp(STONE, 0.65 - (px - chx) / 16 - ((py % 4 === 0 || (px + (py >> 2) * 3) % 5 === 0) ? 0.3 : 0), px, py));
    img.rect(chx - 1, oy - rh - 9, 11, 3, STONE[3]);
  }
  img.rect(ox, oy, w, h, (px, py) => ramp(PLASTER, 0.85 - ((px - ox) / w) * 0.3 - (py < oy + 5 ? 0.45 : 0) + (noise(px / 5, py / 4, seed) - 0.5) * 0.35 - (burnt ? fbm(px / 12, py / 14, seed + 3) * 0.9 : 0), px, py));
  if (gable) img.fill(img.mask().poly([[ox, oy], [ox + w / 2, oy - rh + 4], [ox + w, oy]]), (px, py) => ramp(PLASTER, 0.65 + (noise(px / 5, py / 4, seed) - 0.5) * 0.35 - (burnt ? 0.4 : 0), px, py));
  const beam = (x1, y1, x2, y2) => { img.line(x1, y1, x2, y2, WOOD[1], 3); img.line(x1, y1, x2, y2, WOOD[3], 1); };
  beam(ox, oy, ox, by - 4); beam(ox + w - 3, oy, ox + w - 3, by - 4); beam(ox, oy + (h >> 1) + 2, ox + w - 3, oy + (h >> 1) + 2);
  beam(ox + 3, oy + 2, ox + 12, oy + (h >> 1)); beam(ox + w - 6, oy + 2, ox + w - 15, oy + (h >> 1));
  img.rect(ox - 1, by - 6, w + 2, 6, (px, py) => ramp(STONE, 0.6 - ((px + (py >> 1) * 4) % 7 === 0 || py === by - 4 ? 0.35 : 0) + hash(px >> 2, py >> 1) * 0.2, px, py));
  const dx = ox + Math.round(w * 0.42);
  img.rect(dx - 2, by - 23, 16, 23, WOOD[0]);
  img.rect(dx, by - 21, 12, 21, (px) => ((px - dx) % 4 === 3 ? WOOD[1] : WOOD[2]));
  img.rect(dx + 9, by - 11, 2, 2, LIT[2]);
  windowAt(img, em, ox + 7, by - 22, 9, 10); windowAt(img, em, ox + w - 17, by - 22, 9, 10);
  if (gable) windowAt(img, em, ox + (w >> 1) - 5, oy - 10, 9, 11);
  const rm = img.mask();
  if (gable) {
    rm.poly([[ox - 8, oy + 5], [ox + w / 2, oy - rh - 3], [ox + w + 8, oy + 5], [ox + w + 1, oy + 5], [ox + w / 2, oy - rh + 8], [ox - 1, oy + 5]]);
  } else rm.poly([[ox - 8, oy + 4], [ox + 6, oy - rh], [ox + w - 6, oy - rh], [ox + w + 8, oy + 4]]);
  shingles(img, rm, ROOFS[roof], seed, burnt);
  if (!gable) img.rect(ox + 5, oy - rh - 1, w - 10, 2, ROOFS[roof][3]);
  img.outline(hex('#1a1220'));
  img.grade(amb.m, amb.add);
  em.forEach((f) => f());
  dst.blit(img, x - ox, base - by);
}

/** `burnt` breaks the bell tower, `portal` leaves the doors open on the violet light. */
export function temple(dst, amb, x, base, burnt, portal = burnt) {
  const img = new Img(150, 190);
  const em = [];
  const st = (t, px, py) => ramp(STONE, t + (noise(px / 4, py / 3, 3) - 0.5) * 0.25, px, py, 0.6);
  img.fill(img.mask().poly([[62, 62], [66, 26], [75, 4], [84, 26], [88, 62]]), (px, py) => ramp(ROOFS.blue, 0.95 - (px - 62) / 30 - (py % 5 === 0 ? 0.3 : 0), px, py));
  img.rect(74, 0, 2, 8, hex('#ffd866'));
  img.rect(60, 50, 30, 30, (px, py) => st(0.8 - (px - 60) / 44 - (py % 6 === 0 ? 0.2 : 0), px, py));
  img.rect(69, 56, 12, 17, hex('#1c1830')); img.rect(72, 60, 6, 7, hex('#c89030')); img.rect(71, 67, 8, 2, hex('#ffd866'));
  img.rect(18, 108, 114, 66, (px, py) => st(0.42 - (px - 18) / 420 - (py % 8 === 0 || (px + (py >> 3) * 7) % 14 === 0 ? 0.18 : 0), px, py));
  img.fill(img.mask().poly([[8, 108], [75, 70], [142, 108]]), (px, py) => st(0.72 - (px - 8) / 420, px, py));
  img.fill(img.mask().poly([[28, 104], [75, 77], [122, 104]]), (px, py) => st(0.38, px, py));
  img.rect(8, 106, 134, 7, (px, py) => st(py === 106 ? 1 : 0.75, px, py));
  em.push(() => {
    const heart = img.mask().ell(71, 91, 5).ell(79, 91, 5).poly([[66, 93], [84, 93], [75, 102]]);
    img.fill(heart, (px, py) => ramp(LIT, 1 - (py - 86) / 18, px, py));
  });
  for (const cx of [16, 42, 97, 123]) {
    img.rect(cx, 113, 11, 58, (px, py) => st(0.98 - (px - cx) / 13, px, py));
    img.rect(cx - 2, 113, 15, 4, STONE[4]); img.rect(cx - 2, 168, 15, 4, STONE[3]);
  }
  img.rect(62, 128, 26, 46, WOOD[0]); img.fill(img.mask().ell(75, 129, 13, 9), WOOD[0]);
  if (portal) em.push(() => { img.rect(65, 128, 20, 46, (px, py) => ramp(pal('1a0c2c 3a1458 7a2a9a'), (py - 128) / 60 + noise(px / 4, py / 4) * 0.4, px, py)); });
  else {
    img.rect(64, 126, 22, 48, (px) => (px === 74 || px === 75 ? WOOD[0] : (px % 5 === 0 ? WOOD[1] : WOOD[2])));
    img.rect(71, 150, 2, 3, LIT[2]); img.rect(77, 150, 2, 3, LIT[2]);
  }
  windowAt(img, em, 31, 126, 9, 22, true); windowAt(img, em, 110, 126, 9, 22, true);
  for (let i = 0; i < 4; i++) img.rect(10 - i * 3, 172 + i * 4, 130 + i * 6, 4, (px, py) => st((py - i * 4 === 172 ? 1 : 0.6), px, py));
  if (burnt) for (let y = 0; y < 60; y++) for (let k = 0; k < 150; k++) if (img.alpha(k, y) && fbm(k / 9, y / 9, 77) > 0.6) img.d[(y * 150 + k) * 4 + 3] = 0;
  img.outline(hex('#1a1626'));
  img.grade(amb.m.map((v) => v * 1.08), amb.add);
  em.forEach((f) => f());
  dst.blit(img, x, base - 188);
}

export function oak(dst, amb, x, base, s = 1, bare = false) {
  const img = new Img(130, 140);
  img.part(img.mask().spline([[56, 138], [60, 100], [52, 74], [66, 84], [80, 70], [72, 100], [80, 138]]), WOOD, { tex: 0.4, scale: 3 });
  if (bare) for (const [a, b, c, d] of [[60, 90, 34, 52], [66, 84, 70, 34], [72, 90, 100, 58], [44, 66, 30, 66], [90, 68, 94, 44]]) img.part(img.mask().limb(a, b, c, d, 4, 1), WOOD);
  else for (const [cx, cy, r] of [[36, 62, 26], [94, 62, 26], [64, 34, 30], [44, 42, 24], [86, 42, 24], [64, 66, 30]])
    img.part(img.mask().ell(cx, cy, r * 1.05, r * 0.85), LEAF, { tex: 0.65, scale: 3.2 });
  img.outline(hex('#101a18'));
  img.grade(amb.m, amb.add);
  const small = new Img(Math.round(130 * s), Math.round(140 * s));
  for (let j = 0; j < small.h; j++) for (let i = 0; i < small.w; i++) { const a = Math.floor(i / s), b = Math.floor(j / s); if (img.alpha(a, b)) small.set(i, j, img.get(a, b)); }
  dst.blit(small, x, base - small.h);
}

export function village(kind) {
  const burnt = kind === 'fire';
  const amb = AMBIENT[kind];
  const img = new Img(W, H);
  const ground = new Img(W, H);
  const left = (y) => 236 - (y - 438) * 0.75 + Math.sin(y / 17) * 7;
  const right = (y) => 274 + (y - 438) * 0.2 + Math.sin(y / 21 + 1) * 8;
  for (let y = 432; y < H; y++) for (let x = 0; x < W; x++) {
    if (y < 436 + Math.sin(x / 23) * 3) continue;
    const e = (noise(x / 5, y / 4, 12) - 0.5) * 9;
    if (x > left(y) + e && x < right(y) + e) {
      const cob = noise(x / 5, y / 3, 15);
      ground.set(x, y, ramp(DIRT, 0.5 + (cob - 0.5) * 0.8 - (x < left(y) + e + 3 ? 0.35 : 0), x, y, 0.7));
    } else {
      let t = 0.45 + (fbm(x / 26, y / 12, 9) - 0.5) * 1.1;
      if (hash(x, y >> 1, 4) > 0.9) t += 0.25; if (hash(x, y >> 1, 5) > 0.92) t -= 0.3;
      ground.set(x, y, ramp(burnt && fbm(x / 20, y / 9, 60) > 0.55 ? DIRT : GRASS, t - (burnt ? 0.2 : 0), x, y, 0.8));
      if (!burnt && hash(x, y, 8) > 0.9965) { ground.set(x, y, hex('#ffe070')); ground.set(x, y + 1, LEAF[2]); }
    }
  }
  ground.grade(amb.m, amb.add);
  img.blit(ground, 0, 0);
  oak(img, amb, 128, 446, 0.8, burnt);
  house(img, amb, { x: 2, base: 444, w: 50, h: 26, rh: 22, roof: 'brown', seed: 4, burnt });
  house(img, amb, { x: 88, base: 448, w: 48, h: 26, rh: 28, roof: 'blue', seed: 7, gable: true, burnt });
  temple(img, amb, 180, 454, burnt);
  house(img, amb, { x: 314, base: 456, w: 60, h: 30, rh: 26, roof: 'red', seed: 9, burnt });
  const fence = new Img(W, H);
  for (let x = 58; x < 178; x += 11) if (!burnt || hash(x) > 0.4) fence.rect(x, 456 + (x % 3), 3, 12, (_, y) => (y < 459 ? WOOD[3] : WOOD[2]));
  if (!burnt) { fence.rect(56, 460, 122, 2, WOOD[2]); fence.rect(56, 465, 122, 2, WOOD[1]); }
  fence.grade(amb.m, amb.add); img.blit(fence, 0, 0);
  house(img, amb, { x: -26, base: 486, w: 78, h: 38, rh: 36, roof: 'red', seed: 13, gable: true, burnt });
  house(img, amb, { x: 312, base: 494, w: 84, h: 38, rh: 34, roof: 'blue', seed: 15, burnt });
  const warm = burnt ? pal('8a2a18 e06a28 ffb84a') : pal('8a5a28 e0a040 ffe08a');
  for (const [gx, gy] of [[24, 470], [340, 480], [60, 440], [118, 440], [255, 440]]) img.glow(gx, gy, 30, warm, burnt ? 0.5 : 0.35, 16);
  return img;
}

export function templeInterior() {
  const img = new Img(W, H);
  const wall = pal('16142c 242144 38345e 524c7c 746c9c');
  const floor = pal('1a1630 2c2648 443a62 645682');
  img.rect(0, 0, W, 462, (x, y) => {
    const r = Math.floor(y / 14), c = (x + (r % 2) * 14) % 28;
    return ramp(wall, 0.5 - Math.abs(x - 235) / 420 - (y < 200 ? (200 - y) / 420 : 0) + (hash(Math.floor((x + (r % 2) * 14) / 28), r, 2) - 0.5) * 0.18 - (c === 0 || y % 14 === 0 ? 0.22 : 0), x, y, 0.8);
  });
  const glass = [pal('2a3c9a 4a78d8 9ad0ff'), pal('8a2a5a d84a78 ffa0b0'), pal('1f7a6a 3ac090 b0ffd0'), pal('a86a1c f0b03a fff0a0')];
  for (const cx of [60, 235]) {
    const frame = img.mask().poly(curve([[cx - 28, 410], [cx - 28, 290], [cx - 18, 255], [cx, 232], [cx + 18, 255], [cx + 28, 290], [cx + 28, 410], [cx, 412]], 6));
    img.fill(frame, wall[4]);
    img.fill(img.mask().poly(curve([[cx - 24, 406], [cx - 24, 292], [cx - 15, 259], [cx, 239], [cx + 15, 259], [cx + 24, 292], [cx + 24, 406], [cx, 408]], 6)), (x, y) => {
      const a = Math.atan2(y - 290, x - cx), d = Math.hypot(x - cx, y - 290);
      if (d < 17) return d > 15 ? wall[0] : ramp(glass[3], 1 - d / 20, x, y);
      const seg = y < 316 ? Math.floor(((a + Math.PI) / Math.PI) * 5) : Math.floor((x - cx + 60) / 12) + Math.floor(y / 18);
      const edge = y < 316 ? (((a + Math.PI) / Math.PI) * 5) % 1 < 0.08 : (x - cx + 60) % 12 === 0 || y % 18 === 0;
      return edge ? wall[0] : ramp(glass[seg % 4], 0.75 - (y - 240) / 330 + noise(x / 4, y / 4) * 0.2, x, y);
    });
  }
  img.rect(0, 462, W, H - 462, (x, y) => {
    const z = 900 / (y - 432), u = Math.floor(((x - 180) * z) / 700 + 100), v = Math.floor(z * 1.15);
    const rug = Math.abs(x - 235 + (y - 462) * 0.5) < 26 + (y - 462) * 0.28;
    if (rug) return ramp(pal('4a1430 7a1f3c a83448'), 0.55 + noise(x / 3, y / 2) * 0.3 - (Math.abs(Math.abs(x - 235 + (y - 462) * 0.5) - 22 - (y - 462) * 0.28) < 2 ? -0.6 : 0), x, y);
    return ramp(floor, ((u + v) % 2 ? 0.6 : 0.3) - Math.abs(x - 235) / 700 + noise(x / 9, y / 3) * 0.15, x, y);
  });
  img.rect(0, 456, W, 6, (x, y) => ramp(wall, y < 458 ? 0.9 : 0.5, x, y));
  for (const cx of [-8, 128, 324]) {
    img.rect(cx, 0, 34, 470, (x, y) => ramp(wall, 0.92 - Math.abs((x - cx) / 34 - 0.35) * 1.3 - ((x - cx) % 7 === 0 ? 0.18 : 0), x, y, 0.8));
    img.rect(cx - 5, 462, 44, 14, (x, y) => ramp(wall, y < 465 ? 1 : 0.65, x, y));
  }
  for (let i = 0; i < 3; i++) img.rect(188 - i * 9, 474 + i * 6, 94 + i * 18, 6, (x, y) => ramp(STONE, y === 474 + i * 6 ? 1 : 0.55 - Math.abs(x - 235) / 300, x, y));
  img.rect(202, 436, 66, 38, (x, y) => ramp(STONE, 0.75 - Math.abs(x - 230) / 80 - (y > 468 || y < 444 ? -0.2 : 0), x, y));
  img.rect(196, 432, 78, 6, STONE[4]);
  img.rect(220, 438, 30, 28, (x, y) => ramp(pal('6a4a14 b8862a f0c850'), x < 222 || x > 247 || y > 463 ? 1 : 0.35 + noise(x / 3, y / 3) * 0.2, x, y));
  for (const cx of [186, 284]) {
    img.rect(cx - 1, 440, 3, 34, hex('#c89030')); img.rect(cx - 5, 438, 11, 3, hex('#f0c850')); img.rect(cx - 2, 426, 5, 12, hex('#f4ecd0'));
  }
  img.glow(235, 400, 120, pal('7a2a3a e0703a ffd890'), 0.42, 90);
  return img;
}

/** Looping flame strip: horizontal sheet of `n` frames. */
export function flames(w, h, n, seed) {
  const img = new Img(w * n, h);
  for (let f = 0; f < n; f++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + 0.5) / w * 2 - 1, v = 1 - y / h;
    const n1 = noise(x / 6, y / 8 + (f / n) * 6, seed, 0, 6), n2 = noise(x / 3, y / 4 + (f / n) * 8, seed + 1, 0, 8);
    const width = (1 - v) ** 0.7 * (0.75 + n1 * 0.5);
    const t = 1 - Math.abs(u + (n1 - 0.5) * v * 1.1) / Math.max(width, 0.01) - v * 0.45 + (n2 - 0.5) * 0.7;
    if (t > 0.08) img.set(f * w + x, y, FIRE[Math.min(4, Math.floor(clamp(t) * 5.2))]);
  }
  return img;
}

export function portal(n = 8) {
  const w = 112, h = 150, img = new Img(w * n, h);
  const c = pal('0c0418 2a0a4a 5a1a8e 9a38d0 e07af8 ffe0ff');
  for (let f = 0; f < n; f++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + 0.5 - w / 2) / 44, v = (y + 0.5 - h / 2) / 66;
    const a = Math.atan2(v, u), d = Math.hypot(u, v);
    const jag = 1 + (noise((a + Math.PI) / (2 * Math.PI) * 18, (f / n) * 4, 3, 18, 4) - 0.5) * 0.34;
    if (d > jag) continue;
    const e = d / jag;
    const swirl = 0.5 + 0.5 * Math.sin(a * 3 + Math.log(d + 0.05) * 5 - (f / n) * Math.PI * 2);
    let t = e > 0.9 ? 1 : e > 0.8 ? 0.78 : swirl * 0.55 * (0.35 + e) + (e > 0.65 ? 0.15 : 0);
    if (e < 0.22) t = 0;
    img.set(f * w + x, y, ramp(c, t, x, y));
  }
  return img;
}

export function heart() {
  const img = new Img(48, 48);
  const pts = curve([[24, 14], [32, 5], [43, 10], [43, 22], [34, 34], [24, 44], [14, 34], [5, 22], [5, 10], [16, 5]], 6);
  const m = img.mask().poly(pts);
  const c = pal('7a1428 c02a34 f0603a ffa84a ffe48a fffbe0');
  const facets = [[14, 14, 0.9], [24, 20, 0.72], [34, 14, 0.6], [12, 23, 0.62], [36, 24, 0.3], [20, 32, 0.5], [29, 34, 0.18], [24, 10, 0.45]];
  img.fill(m, (x, y) => {
    const s = facets.map(([fx, fy, t]) => [Math.hypot(x - fx, y - fy), t]).sort((a, b) => a[0] - b[0]);
    return s[1][0] - s[0][0] < 0.9 ? c[4] : ramp(c, s[0][1] + 0.08, x, y, 0.5);
  });
  img.rect(12, 11, 4, 2, c[5]); img.rect(11, 13, 2, 3, c[5]);
  return img.outline(hex('#4a0c1c'));
}

/** Icon of the installed game, `size` pixels wide: the relic on the night sky. */
export function appIcon(size, relic) {
  const img = new Img(size, size).rect(0, 0, size, size, hex('#0a0814')).glow(size / 2, size / 2, size * 0.6, pal('2a1030 6a2030 c0502a'), 0.8);
  return img.blit(relic, (size - relic.w) / 2, (size - relic.h) / 2);
}

export function glowDisc(size, cols) { return new Img(size, size).glow(size / 2, size / 2, size / 2, cols); }
