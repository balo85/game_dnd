// The Whispering Woods: 32x32 tiles, trees, decorations, battle backdrop, boar and key item.
import { Img, pal, hex, ramp, noise, fbm, hash, clamp, lerp } from './lib.mjs';

const T = 32;
const INK = hex('#0e1418');
const MOSS = pal('12302c 1c463a 2a6044 3f7c4c 68a058');
const SOIL = pal('2e2a28 463c34 625242 806c52 a08c68');
const BARK = pal('221a1c 3a2a28 584034 7a5a42 a07c58');
const PINE = pal('0a2226 12383a 1c544a 2f7458 58a070');
const OAK = pal('14301e 20502a 387434 5c9a40 98c860');
const STONE = pal('28303a 414c58 64707a 8c989c b8c4c0');
const tn = (x, y, cell, s) => noise(x / cell, y / cell, s, T / cell, T / cell);

export function grass(seed) {
  const img = new Img(T, T);
  img.rect(0, 0, T, T, (x, y) => ramp(MOSS, 0.4 + (tn(x, y, 8, 31) - 0.5) * 0.4 + (hash(x, y >> 1, seed + 40) - 0.5) * 0.16, x, y, 0.5));
  for (let i = 0; i < 6; i++) {
    const x = 2 + Math.floor(hash(i, seed, 41) * 27), y = 4 + Math.floor(hash(i, seed, 42) * 25);
    img.rect(x, y - 2, 1, 3, MOSS[3]); img.set(x + 1, y - 1, MOSS[4]); img.set(x - 1, y, MOSS[0]);
  }
  // Fallen leaves.
  if (seed > 1) for (let i = 0; i < 3; i++) { const x = 3 + Math.floor(hash(i, seed, 43) * 25), y = 3 + Math.floor(hash(i, seed, 44) * 25), c = pal('b0602c d89038 90a040')[(i + seed) % 3]; img.rect(x, y, 2, 1, c); img.set(x + 1, y + 1, c); }
  return img;
}

export function path(seed) {
  const img = new Img(T, T);
  img.rect(0, 0, T, T, (x, y) => ramp(SOIL, 0.55 + (tn(x, y, 8, 51) - 0.5) * 0.45 + (hash(x, y, seed + 50) - 0.5) * 0.14, x, y, 0.6));
  for (let i = 0; i < 4; i++) { const x = 3 + Math.floor(hash(i, seed, 55) * 24), y = 3 + Math.floor(hash(i, seed, 56) * 25); img.rect(x, y, 3, 2, i % 2 ? SOIL[4] : MOSS[2]); img.rect(x, y + 2, 3, 1, SOIL[0]); }
  return img;
}

export function edge(side) {
  const img = new Img(T, T);
  for (let i = 0; i < T; i++) {
    const depth = 4 + Math.floor(noise(i / 4, 3, 19, 8) * 6);
    for (let d = 0; d <= depth; d++) {
      const [x, y] = { n: [i, d], s: [i, T - 1 - d], w: [d, i], e: [T - 1 - d, i] }[side];
      img.set(x, y, d === depth ? SOIL[0] : ramp(MOSS, 0.5 - (d / depth) * 0.22 + (hash(i, d) - 0.5) * 0.3, i, d));
    }
  }
  return img;
}

/** Tall ferns, laid out like the village tall grass so the same crop hides the feet. */
export function fern() {
  const img = new Img(T, T);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) {
    const x = 1 + Math.floor(i * 5.4 + hash(i, row, 60) * 3), base = 13 + row * 9, h = 9 + Math.floor(hash(i, row, 61) * 5), lean = hash(i, row, 62) > 0.5 ? 1 : -1;
    for (let k = 0; k < h; k++) {
      const c = ramp(pal('1c4a2c 3c8a3c 78c048 c8f078'), k / h, x, k, 0.6), px = x + Math.round((k / h) ** 2 * 3) * lean;
      img.set(clamp(px, 0, 31), base - k, c);
      if (k > 2 && k % 2) for (const s of [-1, 1]) for (let w = 1; w <= Math.ceil((h - k) / 4); w++) img.set(clamp(px + s * w, 0, 31), base - k + (w > 1 ? 1 : 0), c);
    }
  }
  return img;
}

export function pine() {
  const img = new Img(40, 64);
  img.fill(img.mask().ell(20, 59, 13, 4), hex('#0c201c'));
  img.part(img.mask().limb(20, 44, 20, 59, 3, 3.6), BARK, { tex: 0.4 });
  for (const [y, w, h] of [[51, 18, 22], [38, 15, 20], [26, 12, 19], [15, 8, 14]]) {
    const pts = [[20, y - h]];
    for (let i = 0; i <= 6; i++) pts.push([20 + w - (w * 2 * i) / 6, y - (i % 2 ? 4 : 0) - Math.abs(i - 3) * -0.6]);
    img.part(img.mask().poly(pts), PINE, { tex: 0.45, scale: 2 });
  }
  return img.outline(INK);
}

export function oak() {
  const img = new Img(44, 60);
  img.fill(img.mask().ell(22, 55, 15, 4.5), hex('#0c201c'));
  img.part(img.mask().spline([[17, 57], [19, 36], [26, 36], [28, 57], [23, 54]]), BARK, { tex: 0.4, scale: 2 });
  for (const [x, y, r] of [[12, 30, 11], [32, 30, 11], [15, 17, 12], [29, 17, 12], [22, 28, 13]]) img.part(img.mask().ell(x, y, r, r * 0.9), OAK, { tex: 0.6, scale: 2.4, bias: -0.08 });
  return img.outline(INK);
}

export function bush() {
  const img = new Img(T, T);
  img.fill(img.mask().ell(16, 28, 13, 3), hex('#0c201c'));
  for (const [x, y, r] of [[9, 21, 7], [23, 21, 7], [16, 17, 9]]) img.part(img.mask().ell(x, y, r, r * 0.9), OAK, { tex: 0.55, scale: 2 });
  for (const [x, y] of [[10, 18], [18, 13], [23, 20], [15, 22]]) { img.rect(x, y, 2, 2, hex('#d83c4c')); img.set(x, y, hex('#ffb0a0')); }
  return img.outline(INK);
}

export function stump() {
  const img = new Img(T, T);
  img.part(img.mask().spline([[4, 28], [8, 23], [8, 14], [24, 14], [24, 23], [28, 28], [16, 27]]), BARK, { tex: 0.4, scale: 2 });
  img.fill(img.mask().ell(16, 14, 8.5, 4.5), (x, y) => BARK[Math.round(Math.hypot((x - 16) / 1.9, y - 14)) % 2 ? 3 : 4]);
  img.rect(7, 20, 4, 3, MOSS[3]); img.rect(20, 24, 5, 2, MOSS[4]);
  return img.outline(INK);
}

export function mushrooms() {
  const img = new Img(T, T);
  for (const [x, y, r] of [[10, 17, 7], [22, 20, 6], [15, 25, 4]]) {
    img.part(img.mask().limb(x, y, x, y + r * 0.9, r * 0.35), pal('a89880 d8ccb0 f8f0d8'));
    img.part(img.mask().poly(Array.from({ length: 9 }, (_, i) => [x - Math.cos((Math.PI * i) / 8) * r, y - Math.sin((Math.PI * i) / 8) * r * 0.95])), pal('5a2468 8a3c98 c068c8 f0a8e8'), { tex: 0.1 });
    img.rect(x - 3, y - 4, 2, 2, hex('#fff0ff')); img.rect(x + 1, y - 3, 2, 1, hex('#fff0ff'));
  }
  return img.outline(INK);
}

export function rock() {
  const img = new Img(T, T);
  img.fill(img.mask().ell(16, 28, 13, 3), hex('#0c201c'));
  img.part(img.mask().spline([[4, 27], [6, 15], [14, 8], [24, 11], [28, 20], [27, 28], [15, 29]]), STONE, { tex: 0.35, scale: 3 });
  img.part(img.mask().spline([[7, 15], [14, 8], [23, 10], [19, 14], [12, 15]]), MOSS, { tex: 0.4, scale: 2 });
  return img.outline(INK);
}

export function battle() {
  const img = new Img(360, 640), sky = pal('0a1c28 123440 1e5450 3c7c60 8cb870');
  img.rect(0, 0, 360, 352, (x, y) => ramp(sky, 0.1 + (y / 352) * 0.75 + (fbm(x / 40, y / 40, 6) - 0.5) * 0.25 - Math.abs(x - 210) / 700, x, y, 0.8));
  // Three rows of trunks, darker as they get closer.
  [[17, 6, pal('2a5a54 34685c 427a66'), 350], [9, 13, pal('163838 1e4844 2a5a50'), 354], [5, 24, pal('0c1c22 142a2e 203c3a'), 360]].forEach(([n, w, c, base], row) => {
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * 380 - 10 + (hash(i, row, 70) - 0.5) * 22, ww = w * (0.7 + hash(i, row, 71) * 0.6);
      if (row === 2 && x > 60 && x < 325) continue;
      img.part(img.mask().poly([[x - ww / 2, 0], [x + ww / 2, 0], [x + ww * 0.6, base], [x - ww * 0.6, base]]), c, { tex: 0.35, scale: 4 });
    }
  });
  for (let y = 0; y < 350; y++) for (let x = 0; x < 360; x++) for (const [o, w] of [[120, 24], [205, 38], [285, 18]]) {
    const d = Math.abs(x - (o - (y - 100) * 0.35)) / w;
    if (d < 1 && (1 - d) * 0.5 * clamp((y - 60) / 200) > hash(x >> 1, y >> 1, 72) * 0.9) img.set(x, y, hex('#d8e890'), 0.22);
  }
  for (let i = 0; i < 46; i++) img.part(img.mask().ell(hash(i, 1, 73) * 360, 150 + hash(i, 2, 73) * 60, 24 + hash(i, 3, 73) * 18, 15 + hash(i, 4, 73) * 10), pal('0c2a28 143c34 205040'), { tex: 0.6, scale: 4 });
  img.rect(0, 0, 360, 160, (x, y) => (y < 146 + noise(x / 9, 1, 75) * 20 ? ramp(pal('08181c 0e2826 163a32'), fbm(x / 12, y / 10, 74), x, y) : null));
  for (let y = 346; y < 640; y++) for (let x = 0; x < 360; x++) { const z = 60 / (y - 335); img.set(x, y, ramp(MOSS, 0.3 + (y - 346) / 460 + (fbm((x * z) / 6, (y * z) / 3, 14) - 0.5) * 0.7, x, y, 0.8)); }
  for (const [cx, cy, rx, ry] of [[268, 400, 82, 15], [92, 512, 124, 26]]) {
    img.fill(img.mask().ell(cx, cy + 4, rx, ry), hex('#0c2220'));
    img.fill(img.mask().ell(cx, cy, rx, ry), (x, y) => ramp(SOIL, 0.8 - Math.hypot((x - cx) / rx, (y - cy) / ry) * 0.45 + (noise(x / 5, y / 2, 18) - 0.5) * 0.3, x, y));
  }
  return img;
}

export function boar() {
  const img = new Img(64, 64), F = pal('241818 402a24 624034 885c44 b08460'), D = pal('1a1214 2e1e1e 463028'), I = pal('b0a080 e8dcb8 fffbe8');
  img.part(img.mask().limb(56, 34, 62, 40, 1.6, 1), F);
  for (const x of [26, 49]) { img.part(img.mask().limb(x, 46, x + 1, 56, 4, 2.8), D); img.rect(x - 2, 57, 6, 3, INK); }
  img.part(img.mask().spline([[20, 26], [32, 17], [48, 20], [58, 32], [57, 45], [46, 51], [28, 51], [18, 42]]), F, { tex: 0.5, scale: 2.4 });
  for (const x of [20, 43]) { img.part(img.mask().limb(x, 46, x, 57, 4.6, 3), F); img.rect(x - 3, 58, 7, 3, INK); }
  // Bristling mane.
  for (let i = 0; i < 9; i++) img.part(img.mask().poly([[20 + i * 3.6, 25 - Math.sin((i / 8) * Math.PI) * 6], [25 + i * 3.6, 10 + Math.abs(i - 3) * 1.4], [27 + i * 3.4, 26 - Math.sin((i / 8) * Math.PI) * 5]]), D, { tex: 0.4 });
  img.part(img.mask().spline([[27, 24], [31, 36], [26, 46], [13, 48], [3, 45], [3, 38], [13, 31], [18, 24]]), F, { tex: 0.35, scale: 2.4 });
  img.part(img.mask().poly([[21, 28], [23, 15], [30, 25]]), F);
  img.part(img.mask().ell(4.5, 41.5, 3.6, 4.6), pal('6a3840 a86068 d89890')); img.rect(3, 40, 1, 3, INK); img.rect(6, 40, 1, 3, INK);
  for (const [x, y] of [[10, 45], [16, 46]]) img.part(img.mask().limb(x, y, x - 3, y - 8, 1.9, 0.8), I, { edge: false });
  img.rect(14, 32, 4, 4, hex('#ff5030')); img.rect(14, 33, 2, 2, hex('#ffe0a0')); img.line(12, 29, 19, 32, D[0], 2);
  return img.outline(INK);
}

/** Sunwood Emblem: a wooden disc with a glowing sun. */
export function emblem() {
  const img = new Img(24, 24), gold = pal('8a5010 d89020 ffd050 fff6c0');
  img.part(img.mask().ell(12, 12, 10.5), pal('4a2a16 7a4a24 a87038 d8a058'), { tex: 0.3, scale: 2 });
  for (let a = 0; a < 8; a++) { const c = Math.cos(a * Math.PI / 4), s = Math.sin(a * Math.PI / 4); img.line(12 + c * 5, 12 + s * 5, 12 + c * 8, 12 + s * 8, gold[2], 1); }
  img.fill(img.mask().ell(12, 12, 4.6), (x, y) => ramp(gold, 1 - Math.hypot(x - 10, y - 10) / 8, x, y));
  return img.outline(INK);
}

/** Broken heart shown over a monster that is already wounded. */
export function wounded() {
  const img = new Img(13, 12), c = pal('7a1424 c82840 ff6a70');
  ['.##...##.', '####.####', '###.#####', '####.####', '.###.###.', '..#.###..', '...#.#...', '....#....'].forEach((row, y) => [...row].forEach((v, x) => { if (v === '#') img.set(x + 2, y + 2, c[y < 2 && x < 3 ? 2 : y > 5 ? 0 : 1]); }));
  return img.outline(INK);
}
