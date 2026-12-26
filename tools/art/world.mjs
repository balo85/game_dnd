// Oakhaven Outskirts: 32x32 map tiles, buildings, the walking hero, battle backdrop and dice.
import { Img, pal, hex, ramp, noise, fbm, hash, clamp } from './lib.mjs';
import { house, temple, sky, hills } from './scenery.mjs';

const T = 32;
const WARM = { m: [0.92, 0.7, 0.7], add: [16, 4, 10] };
const MENDED = { m: [1, 0.94, 0.9], add: [6, 3, 4] };
const GRASS = pal('1f3f28 2c5a30 3f7638 5a9444 7db052');
const DIRT = pal('5a4030 7a5a3e 9a7650 b89468 d0b080');
const WOOD = pal('2e1c14 4a2e1e 6d452a 8f6038 b07c4c');
const STONE = pal('2e2c3a 4a485a 6c6a7c 9694a4 c0bec8');
const LEAF = pal('10261a 1c4026 2f6032 4a823c 74a84c');
const INK = hex('#140e1c');
const graded = (img) => img.grade(WARM.m, WARM.add);

/** Noise that repeats every tile, so neighbours always join. */
const tn = (x, y, cell, s) => noise(x / cell, y / cell, s, T / cell, T / cell);

export function grass(seed) {
  const img = new Img(T, T);
  img.rect(0, 0, T, T, (x, y) => ramp(GRASS, 0.42 + (tn(x, y, 8, 1) - 0.5) * 0.35 + (hash(x, y >> 1, seed) - 0.5) * 0.18, x, y, 0.5));
  for (let i = 0; i < 7; i++) {
    const x = 2 + Math.floor(hash(i, seed, 1) * 27), y = 4 + Math.floor(hash(i, seed, 2) * 25);
    img.rect(x, y - 2, 1, 3, GRASS[3]); img.rect(x + 1, y - 1, 1, 2, GRASS[1]); img.set(x - 1, y - 1, GRASS[4]);
  }
  if (seed === 3) for (const [x, y] of [[8, 10], [21, 20], [24, 7]]) { img.rect(x, y, 2, 2, hex('#ffd860')); img.set(x, y + 2, GRASS[0]); }
  return graded(img);
}

export function path(seed) {
  const img = new Img(T, T);
  img.rect(0, 0, T, T, (x, y) => ramp(DIRT, 0.55 + (tn(x, y, 8, 21) - 0.5) * 0.4 + (hash(x, y, seed) - 0.5) * 0.12, x, y, 0.6));
  for (let i = 0; i < 6; i++) {
    const x = 3 + Math.floor(hash(i, seed, 5) * 25), y = 3 + Math.floor(hash(i, seed, 6) * 25), w = 2 + Math.floor(hash(i, seed, 7) * 3);
    img.rect(x, y, w, 2, DIRT[4]); img.rect(x, y + 2, w, 1, DIRT[0]);
  }
  return graded(img);
}

/** Grass fringe laid over a path tile on the side that touches grass. */
export function edge(side) {
  const img = new Img(T, T);
  for (let i = 0; i < T; i++) {
    const depth = 3 + Math.floor(noise(i / 4, 3, 9, 8) * 5);
    for (let d = 0; d < depth + 1; d++) {
      const c = d === depth ? DIRT[0] : ramp(GRASS, 0.5 - (d / depth) * 0.2 + (hash(i, d) - 0.5) * 0.3, i, d);
      const [x, y] = { n: [i, d], s: [i, T - 1 - d], w: [d, i], e: [T - 1 - d, i] }[side];
      img.set(x, y, c);
    }
  }
  return graded(img);
}

export function tallGrass() {
  const img = new Img(T, T);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) {
    const x = Math.floor(i * 3.7 + hash(i, row) * 2), base = 13 + row * 9, h = 10 + Math.floor(hash(i, row, 3) * 4), lean = hash(i, row, 4) > 0.5 ? 1 : -1;
    for (let k = 0; k < h; k++) {
      const c = ramp(pal('1c3c1c 2f6428 58963a 9cc850'), k / h, x, k, 0.6);
      const px = clamp(x + (k > h * 0.6 ? lean : 0), 0, 30);
      img.set(px, base - k, c); if (k < h * 0.7) img.set(px + 1, base - k, k < 3 ? hex('#142c16') : c);
    }
  }
  return graded(img);
}

export function scorched() {
  const img = new Img(T, T);
  img.rect(0, 0, T, T, (x, y) => {
    const d = Math.hypot(x - 15.5, (y - 17) * 1.2) / 15 + (noise(x / 4, y / 4, 6) - 0.5) * 0.5;
    return d < 1 ? ramp(pal('140c10 2a1a1c 4a3028'), d + (hash(x, y) - 0.5) * 0.3, x, y) : null;
  });
  for (const [x, y] of [[10, 18], [20, 15], [15, 23]]) img.rect(x, y, 2, 1, hex('#f08030'));
  return img;
}

export function tree() {
  const img = new Img(40, 56);
  img.fill(img.mask().ell(20, 50, 14, 4.5), hex('#1c2a20'));
  img.part(img.mask().spline([[17, 52], [18, 34], [24, 34], [25, 52], [21, 50]]), WOOD, { tex: 0.3, scale: 2 });
  for (const [x, y, r] of [[12, 28, 11], [28, 28, 11], [20, 15, 13], [20, 28, 12]]) img.part(img.mask().ell(x, y, r, r * 0.9), LEAF, { tex: 0.55, scale: 2.5 });
  return graded(img.outline(INK));
}

export function fence() {
  const img = new Img(T, T);
  for (const y of [14, 21]) img.rect(0, y, T, 3, (x, py) => WOOD[py === y ? 4 : 2]);
  for (const x of [4, 20]) { img.rect(x, 9, 5, 20, (px) => WOOD[px === x ? 4 : 3 - (px > x + 3)]); img.rect(x + 1, 8, 3, 1, WOOD[4]); }
  return graded(img.outline(INK));
}

export function rubble() {
  const img = new Img(T, T);
  for (const [x, y, w, h] of [[4, 18, 10, 8], [15, 15, 11, 10], [10, 22, 9, 7]]) img.part(img.mask().spline([[x, y + h], [x + 1, y + 2], [x + w / 2, y], [x + w, y + 3], [x + w, y + h]]), STONE, { tex: 0.3, scale: 2 });
  img.line(3, 15, 24, 25, WOOD[1], 3); img.line(3, 15, 24, 25, WOOD[3], 1);
  return graded(img.outline(INK));
}

export function barricade() {
  const img = new Img(T, T);
  img.rect(3, 6, 26, 24, (x, y) => WOOD[(x - 3) % 6 === 0 ? 0 : (y === 6 ? 4 : 2 + (hash(x, y >> 2) > 0.6))]);
  for (const y of [9, 24]) img.rect(3, y, 26, 4, (x, py) => WOOD[py === y ? 4 : 3]);
  img.line(5, 12, 26, 24, WOOD[1], 4); img.line(5, 12, 26, 24, WOOD[3], 2);
  for (const [x, y] of [[5, 10], [26, 10], [5, 25], [26, 25]]) img.rect(x, y, 2, 2, STONE[4]);
  return graded(img.outline(INK));
}

/** Well of the square. The mended one has a clean stone, bright water and a blue roof. */
export function well(mended = false) {
  const img = new Img(64, 76);
  img.fill(img.mask().ell(32, 64, 28, 10), hex('#2a1c1c'));
  img.fill(img.mask().ell(32, 46, 25, 12).poly([[7, 46], [57, 46], [57, 60], [7, 60]]).ell(32, 60, 25, 12), (x, y) => ramp(STONE, 0.8 - x / 90 - ((y + 2) % 7 === 0 || (x + (Math.floor((y + 2) / 7) % 2) * 5) % 10 === 0 ? 0.35 : 0), x, y));
  img.fill(img.mask().ell(32, 46, 25, 12), (x, y) => ramp(STONE, 0.95 - Math.abs(x - 26) / 60, x, y)); img.fill(img.mask().ell(32, 47, 19, 8), hex(mended ? '#2458a8' : '#0c1430')); img.fill(img.mask().ell(30, 50, 12, 3), hex(mended ? '#78ccf8' : '#3a68a8'));
  for (const x of [8, 52]) img.rect(x, 18, 4, 32, (px) => WOOD[px === x ? 4 : 2]);
  img.rect(8, 24, 48, 3, WOOD[3]); img.rect(31, 27, 1, 12, hex('#d8c090')); img.part(img.mask().poly([[27, 38], [37, 38], [35, 46], [29, 46]]), WOOD);
  img.fill(img.mask().poly([[2, 20], [14, 3], [50, 3], [62, 20]]), (x, y) => ramp(mended ? pal('1f2c48 2f4568 44648c 6488ac') : pal('4e1d1c 7c2e26 a8452f cf6a3e'), 0.8 - (y % 5 === 4 ? 0.5 : 0) - x / 150, x, y));
  return mended ? img.outline(INK).grade(MENDED.m, MENDED.add) : graded(img.outline(INK));
}

/** Buildings of the village, burnt or `mended`. The mended temple still has the portal inside, the `whole` one does not. */
export function building(kind, state = 'burnt') {
  const amb = state === 'burnt' ? WARM : MENDED;
  if (kind === 'temple') { const img = new Img(160, 196); temple(img, amb, 5, 192, state === 'burnt', state !== 'whole'); return img; }
  if (kind === 'hall') return hall();
  const img = new Img(110, 110);
  house(img, amb, { x: 15, base: 108, w: 80, h: 38, rh: 42, roof: kind, seed: { red: 13, blue: 15, brown: 5 }[kind], gable: kind === 'red', burnt: state === 'burnt' });
  return img;
}

/** Hall of trophies: a stone front with columns and a golden cup over the door. */
function hall() {
  const img = new Img(110, 112), cols = pal('5a4a58 8c7c84 b8a8a4 dcd0c0 f4ecd8'), gold = pal('8a5010 d89020 ffd050 fff4b0');
  const st = (t, x, y) => ramp(cols, t + (noise(x / 4, y / 3, 6) - 0.5) * 0.25, x, y, 0.6);
  img.rect(12, 56, 86, 46, (x, y) => st(0.45 - (y % 7 === 0 || (x + Math.floor(y / 7) * 6) % 12 === 0 ? 0.2 : 0), x, y));
  img.fill(img.mask().poly([[3, 56], [55, 16], [107, 56]]), (x, y) => ramp(pal('1c2c5c 2c4a8c 4470b8 78a4e0'), 0.75 - x / 260 - (y % 5 === 0 ? 0.3 : 0), x, y));
  img.fill(img.mask().poly([[17, 54], [55, 25], [93, 54]]), (x, y) => st(0.8, x, y)); img.rect(4, 54, 102, 5, (x, y) => st(y === 54 ? 1 : 0.7, x, y));
  img.part(img.mask().poly([[47, 34], [63, 34], [60, 43], [57, 46], [57, 49], [61, 52], [49, 52], [53, 49], [53, 46], [50, 43]]), gold); img.rect(44, 35, 3, 6, gold[1]); img.rect(63, 35, 3, 6, gold[1]);
  img.rect(44, 70, 22, 32, WOOD[0]); img.fill(img.mask().ell(55, 71, 11, 7), WOOD[0]); img.rect(46, 71, 18, 31, (x) => (x === 54 || x === 55 ? WOOD[0] : WOOD[x % 4 === 0 ? 1 : 3])); img.rect(51, 86, 2, 3, gold[2]); img.rect(58, 86, 2, 3, gold[2]);
  for (const x of [15, 32, 70, 87]) { img.rect(x, 59, 8, 42, (px, y) => st(1 - (px - x) / 10, px, y)); img.rect(x - 2, 59, 12, 3, cols[4]); img.rect(x - 2, 98, 12, 4, cols[3]); }
  for (let i = 0; i < 2; i++) img.rect(8 - i * 3, 102 + i * 4, 94 + i * 6, 4, (x, y) => st(y === 102 + i * 4 ? 1 : 0.6, x, y));
  return img.outline(INK);
}

/** Bed of flowers between stones, planted over scorched ground. */
export function flowerbed() {
  const img = new Img(T, T);
  img.part(img.mask().ell(16, 20, 14, 9), pal('4a4a58 7a7888 a8a6b4 d0ced8'), { tex: 0.4, scale: 3 });
  img.part(img.mask().ell(16, 19, 11, 6.5), pal('3a2618 5c3e26 7c5836'), { tex: 0.5, scale: 2 });
  for (const [x, y, c] of [[9, 14, '#f0506a'], [15, 11, '#ffd050'], [21, 13, '#b070e0'], [12, 18, '#f4f0ff'], [18, 17, '#f0506a'], [23, 18, '#ffd050'], [15, 22, '#b070e0']]) {
    img.rect(x, y + 2, 1, 4, hex('#3e7a3c')); img.set(x + 1, y + 4, hex('#5a9444'));
    img.rect(x - 1, y - 1, 3, 3, hex(c)); img.set(x, y, hex('#fff8d0'));
  }
  return img;
}

/** Empty plot of the cemetery: turned earth with a few flowers, between low stones. */
export function gravePlot() {
  const img = new Img(T, T);
  img.part(img.mask().ell(16, 21, 11, 6), pal('3a2618 5c3e26 7c5836 a07a4c'), { tex: 0.5, scale: 2 });
  for (const [x, y, c] of [[9, 18, '#f4f0ff'], [15, 22, '#ffd050'], [22, 19, '#e080b0'], [18, 16, '#f4f0ff']]) { img.rect(x, y + 2, 1, 3, hex('#3e6a3c')); img.rect(x - 1, y, 3, 2, hex(c)); img.set(x, y + 1, hex('#c06020')); }
  for (const [x, y] of [[3, 25], [27, 25], [4, 15], [26, 14]]) img.rect(x, y, 3, 2, hex('#a4a4b0'));
  return img;
}

const SKIN = pal('7a4a34 b07850 dca878 f8d4a0'), TUNIC = pal('28442c 3e6a3c 5e9250 8ab86a'), VEST = pal('4a2c1a 704626 9c6a3a c89454'), TROUSER = pal('26283c 3c4058 5a607a'), HAIR = pal('2e1a10 54301a 804c26 b07838');

/** 4 columns of walk frames by 4 rows: down, left, right, up. */
export function villagerSheet() {
  const sheet = new Img(T * 4, T * 4);
  ['down', 'left', 'right', 'up'].forEach((dir, row) => { for (let f = 0; f < 4; f++) sheet.blit(villager(dir === 'right' ? 'left' : dir, f), f * T, row * T, { flip: dir === 'right' }); });
  return sheet;
}
function villager(dir, f) {
  const img = new Img(T, T), step = [0, 1, 0, -1][f], bob = step ? 1 : 0, p = (m, c) => img.part(m, c, { tex: 0.08 });
  const m = () => img.mask();
  if (dir === 'left') {
    p(m().limb(16 + step * 3, 23, 16 + step * 3.5, 28, 2.2), TROUSER); p(m().limb(16 - step * 3, 23, 16 - step * 3.5, 28, 2.2), TROUSER);
    for (const s of [-1, 1]) p(m().ell(15 + s * step * 3.5, 29, 3, 1.9), VEST);
    p(m().spline([[12, 17 - bob], [20, 17 - bob], [21, 25], [11, 25]]), TUNIC); img.rect(11, 22, 10, 2, VEST[1]);
    p(m().limb(16, 18 - bob, 16 - step * 3, 23, 1.9), VEST); p(m().ell(16 - step * 3, 24, 1.8), SKIN);
  } else {
    for (const s of [-1, 1]) { const up = s === step ? 2 : 0; p(m().limb(16 + s * 3, 23, 16 + s * 3, 28 - up, 2.3), TROUSER); p(m().ell(16 + s * 3, 29 - up, 2.9, 1.9), VEST); }
    p(m().spline([[10, 17 - bob], [22, 17 - bob], [22, 25], [10, 25]]), TUNIC); img.rect(10, 22, 13, 2, VEST[1]); img.rect(15, 22, 3, 2, hex('#e0b040'));
    if (dir === 'down') { img.rect(11, 17 - bob, 3, 5, VEST[2]); img.rect(19, 17 - bob, 3, 5, VEST[1]); } else img.rect(12, 17 - bob, 9, 5, VEST[2]);
    for (const s of [-1, 1]) { const sw = s === step ? -2 : 0; p(m().limb(16 + s * 6, 18 - bob, 16 + s * 7, 22 + sw, 1.8), TUNIC); p(m().ell(16 + s * 7, 23.5 + sw, 1.7), SKIN); }
  }
  const y = 10 - bob;
  p(m().ell(16, y, 7.4, 7.2), dir === 'up' ? HAIR : SKIN);
  if (dir === 'down') {
    p(m().spline([[8, y + 1], [9, y - 6], [16, y - 9], [23, y - 6], [24, y + 1], [21, y - 2], [16, y - 3], [11, y - 2]]), HAIR);
    for (const x of [12, 18]) { img.rect(x, y, 2, 3, INK); img.set(x, y, [255, 255, 255]); } img.rect(15, y + 4, 2, 1, SKIN[0]);
  } else if (dir === 'left') {
    p(m().spline([[9, y - 2], [11, y - 7], [17, y - 9], [24, y - 5], [24, y + 3], [20, y + 6], [18, y + 1], [14, y - 3]]), HAIR);
    img.rect(11, y, 2, 3, INK); img.set(11, y, [255, 255, 255]); img.rect(8, y + 2, 1, 1, SKIN[1]);
  }
  return img.outline(INK);
}

export function battle() {
  const img = new Img(360, 640).blit(sky('fire'), 0, 0).blit(hills('fire'), 0, -62);
  const g = pal('1c1a18 34281e 4c3a26 6a5030 8a6a3c');
  for (let y = 346; y < 640; y++) for (let x = 0; x < 360; x++) {
    const z = 60 / (y - 335);
    img.set(x, y, ramp(g, 0.35 + (y - 346) / 420 + (fbm(x * z / 6, y * z / 3, 4) - 0.5) * 0.7 + (hash(x, y >> 1) > 0.94 ? 0.2 : 0), x, y, 0.8));
  }
  for (const [cx, cy, rx, ry] of [[268, 400, 82, 15], [92, 512, 124, 26]]) {
    img.fill(img.mask().ell(cx, cy + 4, rx, ry), hex('#1a100e'));
    img.fill(img.mask().ell(cx, cy, rx, ry), (x, y) => ramp(DIRT, 0.7 - Math.hypot((x - cx) / rx, (y - cy) / ry) * 0.4 + (noise(x / 5, y / 2, 8) - 0.5) * 0.3, x, y));
  }
  return img.grade([1, 0.86, 0.86]);
}

/** Blank die faces; the rolled number is text drawn by the interface. */
export function die(sides) {
  const img = new Img(48, 48);
  const c = { 4: pal('1a4a3a 2a7a5a 4ab080 90e8b8'), 6: pal('24366e 3a5cb0 6090e8 b0d0ff'), 8: pal('4a2470 7440a8 a870e0 dcb8ff'), 10: pal('5a3a08 a06c14 e0a830 ffe890'), 12: pal('14464e 1f7880 48b0b0 a8f0e4'), 20: pal('5a1420 9a2430 d8443c f88a6a') }[sides];
  const tri = (pts, t) => img.fill(img.mask().poly(pts), (x, y) => ramp(c, t, x, y, 0.5));
  if (sides === 4) { tri([[24, 3], [45, 42], [3, 42]], 0.6); tri([[24, 3], [24, 9], [10, 38], [3, 42]], 1); tri([[3, 42], [10, 38], [38, 38], [45, 42]], 0.1); }
  if (sides === 6) { tri([[9, 5], [39, 5], [43, 9], [43, 39], [39, 43], [9, 43], [5, 39], [5, 9]], 0.35); tri([[9, 7], [37, 7], [39, 9], [39, 37], [37, 39], [9, 39], [7, 37], [7, 9]], 0.7); img.rect(9, 7, 28, 2, c[3]); }
  if (sides === 8) { tri([[24, 1], [45, 24], [24, 47], [3, 24]], 0.35); tri([[24, 1], [38, 32], [10, 32]], 0.72); tri([[24, 1], [10, 32], [3, 24]], 1); tri([[10, 32], [38, 32], [24, 47]], 0.12); }
  if (sides === 10) { tri([[24, 1], [46, 25], [24, 47], [2, 25]], 0.3); tri([[24, 1], [36, 28], [24, 34], [12, 28]], 0.72); tri([[24, 1], [12, 28], [2, 25]], 1); tri([[2, 25], [12, 28], [24, 34], [24, 47]], 0.4); tri([[46, 25], [36, 28], [24, 34], [24, 47]], 0.1); }
  if (sides === 12) {
    const ring = (r, turn) => Array.from({ length: 5 }, (_, k) => { const a = -Math.PI / 2 + turn + k * Math.PI * 0.4; return [24 + Math.cos(a) * r, 24 + Math.sin(a) * r]; });
    const [o, i] = [ring(22, 0), ring(13, 0)], mid = ring(22, Math.PI / 5);
    [0.75, 0.35, 0.1, 0.45, 1].forEach((t, k) => tri([i[k], o[k], mid[k], o[(k + 1) % 5], i[(k + 1) % 5]], t));
    tri(i, 0.7);
  }
  if (sides === 20) {
    const o = [[24, 1], [44, 12], [44, 36], [24, 47], [4, 36], [4, 12]], i = [[24, 9], [38, 33], [10, 33]];
    tri([o[0], i[0], o[5]], 1); tri([o[0], i[0], o[1]], 0.75); tri([o[5], i[0], i[2]], 0.85); tri([o[1], i[0], i[1]], 0.45); tri([o[5], i[2], o[4]], 0.55); tri([o[1], i[1], o[2]], 0.2); tri([o[4], i[2], o[3]], 0.25); tri([o[2], i[1], o[3]], 0.05); tri([i[2], i[1], o[3]], 0.12); tri(i, 0.68);
    for (const [a, b] of [[i[0], i[1]], [i[1], i[2]], [i[2], i[0]]]) img.line(...a, ...b, c[3], 1);
  }
  return img.outline(INK);
}
