// The Sunlit Meadows: bright grass, hills, ruins, battle backdrop, bandit, giant insects and the astrolabe.
import { Img, pal, hex, ramp, noise, fbm, hash, clamp } from './lib.mjs';

const T = 32;
const INK = hex('#1c2018');
const LAWN = pal('3c7430 569038 78ae44 a0c854 cce074');
const SAND = pal('8a6638 ac8648 cca660 e4c480 f6e0a4');
const HILL = pal('2c6034 447c38 689c40 92bc4c c4dc6c');
const LEAF = pal('24542c 3c7834 609c3c 90c048 c8e068');
const BARK = pal('3a2620 5c3e2c 825c3c a88054');
const RUIN = pal('5a5468 837c88 aca49c d2c8b0 f2ead0');
const FLOWERS = pal('ff6a70 ffd850 fff6f0 b890f8');
const tn = (x, y, cell, s) => noise(x / cell, y / cell, s, T / cell, T / cell);
const shadow = (img, x, y, rx, ry) => img.fill(img.mask().ell(x, y, rx, ry), hex('#3a6430'));

export function grass(seed) {
  const img = new Img(T, T);
  img.rect(0, 0, T, T, (x, y) => ramp(LAWN, 0.5 + (tn(x, y, 8, 91) - 0.5) * 0.35 + (hash(x, y >> 1, seed + 90) - 0.5) * 0.14, x, y, 0.5));
  for (let i = 0; i < 6; i++) { const x = 2 + Math.floor(hash(i, seed, 91) * 27), y = 4 + Math.floor(hash(i, seed, 92) * 25); img.rect(x, y - 2, 1, 3, LAWN[4]); img.set(x + 1, y - 1, LAWN[1]); }
  if (seed > 1) for (let i = 0; i < seed * 2 - 1; i++) { const x = 3 + Math.floor(hash(i, seed, 93) * 25), y = 4 + Math.floor(hash(i, seed, 94) * 23); img.set(x, y - 1, FLOWERS[(i + seed) % 4]); img.set(x, y + 1, FLOWERS[(i + seed) % 4]); img.set(x - 1, y, FLOWERS[(i + seed) % 4]); img.set(x + 1, y, FLOWERS[(i + seed) % 4]); img.set(x, y, hex('#f8b830')); img.set(x, y + 2, LAWN[0]); }
  return img;
}

export function path(seed) {
  const img = new Img(T, T);
  img.rect(0, 0, T, T, (x, y) => ramp(SAND, 0.58 + (tn(x, y, 8, 95) - 0.5) * 0.4 + (hash(x, y, seed + 95) - 0.5) * 0.12, x, y, 0.6));
  for (let i = 0; i < 4; i++) { const x = 3 + Math.floor(hash(i, seed, 96) * 24), y = 3 + Math.floor(hash(i, seed, 97) * 25); img.rect(x, y, 3, 2, SAND[4]); img.rect(x, y + 2, 3, 1, SAND[0]); }
  return img;
}

export function edge(side) {
  const img = new Img(T, T);
  for (let i = 0; i < T; i++) {
    const depth = 3 + Math.floor(noise(i / 4, 3, 29, 8) * 6);
    for (let d = 0; d <= depth; d++) {
      const [x, y] = { n: [i, d], s: [i, T - 1 - d], w: [d, i], e: [T - 1 - d, i] }[side];
      img.set(x, y, d === depth ? SAND[0] : ramp(LAWN, 0.56 - (d / depth) * 0.22 + (hash(i, d) - 0.5) * 0.3, i, d));
    }
  }
  return img;
}

/** Ripe wild wheat: same height as the other tall grasses, so its lower part hides the feet. */
export function wheat() {
  const img = new Img(T, T);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 8; i++) {
    const x = 1 + Math.floor(i * 4 + hash(i, row, 98) * 2), base = 13 + row * 9, h = 10 + Math.floor(hash(i, row, 99) * 4), lean = hash(i, row, 100) > 0.4 ? 1 : -1;
    for (let k = 0; k < h; k++) {
      const px = clamp(x + (k > h * 0.6 ? lean : 0), 0, 30), ear = k > h - 6;
      img.set(px, base - k, ramp(ear ? pal('b07820 e0a830 ffe070') : pal('5c7a28 8c9c34 c0b848'), k / h, x, k, 0.6));
      if (ear && k % 2) { img.set(clamp(px - 1, 0, 31), base - k, hex('#f0c040')); img.set(px + 1, base - k, hex('#c08a24')); }
    }
  }
  return img;
}

/** Grassy knoll that closes the way. Neighbours overlap into a rolling ridge. */
export function hill(kind) {
  const img = new Img(48, 44);
  const tall = kind === 2 ? 5 : 0;
  img.part(img.mask().spline([[2, 42], [4, 27 - tall], [15, 14 - tall], [25, 9 - tall + 1], [36, 14 - tall / 2], [44, 28], [46, 42]]), HILL, { tex: 0.28, scale: 5 });
  for (let i = 0; i < 7; i++) { const x = 9 + Math.floor(hash(i, kind, 101) * 30), y = 21 + Math.floor(hash(i, kind, 102) * 17); img.rect(x, y - 2, 1, 3, HILL[4]); img.set(x + 1, y - 1, HILL[1]); }
  if (kind === 2) for (const [x, y, c] of [[16, 20, 0], [30, 17, 1], [34, 29, 2]]) { img.rect(x, y, 2, 2, FLOWERS[c]); img.set(x, y + 2, HILL[0]); }
  return img.outline(hex('#1e4428'));
}

export function tree() {
  const img = new Img(46, 62);
  shadow(img, 23, 57, 15, 4);
  img.part(img.mask().spline([[19, 59], [21, 38], [27, 38], [29, 59], [24, 56]]), BARK, { tex: 0.4, scale: 2 });
  for (const [x, y, r] of [[12, 30, 11], [34, 30, 11], [16, 17, 12], [30, 17, 12], [23, 27, 14]]) img.part(img.mask().ell(x, y, r, r * 0.9), LEAF, { tex: 0.55, scale: 2.4 });
  for (const [x, y] of [[12, 22], [27, 12], [35, 27], [20, 33], [8, 32]]) { img.rect(x, y, 3, 3, hex('#f0503c')); img.set(x, y, hex('#ffc0a0')); }
  return img.outline(INK);
}

export function column() {
  const img = new Img(T, 54);
  shadow(img, 16, 50, 13, 3);
  img.rect(5, 43, 22, 8, (x, y) => ramp(RUIN, 0.9 - x / 42 - (y === 50 ? 0.3 : 0), x, y));
  img.rect(8, 12, 16, 31, (x, y) => (y < 17 - Math.abs(x - 13) * 0.6 + hash(x, 3, 103) * 5 ? null : ramp(RUIN, 0.95 - (x - 8) / 22 - (x % 4 === 3 ? 0.22 : 0) - (y % 11 === 0 ? 0.2 : 0), x, y)));
  img.line(20, 42, 14, 28, LEAF[1]); img.line(14, 28, 18, 18, LEAF[2]); for (const [x, y] of [[18, 37], [13, 31], [17, 24], [15, 20]]) img.rect(x, y, 3, 2, LEAF[3]);
  return img.outline(INK);
}

export function wall() {
  const img = new Img(T, 40);
  shadow(img, 16, 36, 15, 3);
  img.rect(1, 10, 30, 27, (x, y) => {
    if (y < 12 + Math.abs(x - 11) * 0.55 + (hash(x >> 2, 1, 104) - 0.5) * 5) return null;
    const row = Math.floor(y / 7), seam = y % 7 === 0 || (x + (row % 2) * 5) % 11 === 0;
    return ramp(RUIN, 0.72 - x / 90 + (hash((x + (row % 2) * 5) / 11 | 0, row, 105) - 0.5) * 0.3 - (seam ? 0.45 : 0), x, y);
  });
  img.rect(3, 31, 6, 4, LEAF[2]); img.rect(5, 29, 4, 2, LEAF[3]); img.rect(23, 33, 6, 3, LEAF[2]);
  return img.outline(INK);
}

export function rock() {
  const img = new Img(T, T);
  shadow(img, 16, 28, 13, 3);
  img.part(img.mask().spline([[4, 27], [6, 16], [14, 9], [24, 12], [28, 20], [27, 28], [15, 29]]), RUIN, { tex: 0.3, scale: 3 });
  return img.outline(INK);
}

export function sunflowers() {
  const img = new Img(T, 40);
  shadow(img, 16, 36, 12, 3);
  for (const [x, y] of [[8, 14], [24, 17], [16, 8]]) {
    img.line(x, y, 16 + (x - 16) * 0.6, 36, LEAF[1], 2); img.rect(x - 3, y + 13, 4, 2, LEAF[3]); img.rect(x + 1, y + 17, 4, 2, LEAF[2]);
    for (let a = 0; a < 8; a++) img.part(img.mask().ell(x + Math.cos(a * Math.PI / 4) * 5, y + Math.sin(a * Math.PI / 4) * 5, 2.4), pal('d08010 ffc020 fff080'), { edge: false });
    img.part(img.mask().ell(x, y, 3.6), pal('3a1c10 6a3818 8a5428'));
  }
  return img.outline(INK);
}

export function battle() {
  const img = new Img(360, 640), sky = pal('3c88d0 60a8e4 90cbf0 c4e6f4 fbf0d0');
  img.rect(0, 0, 360, 360, (x, y) => ramp(sky, 0.05 + (y / 350) * 0.95, x, y, 0.8));
  img.fill(img.mask().ell(70, 268, 15), hex('#fffbe0'));
  for (const [cx, cy, s] of [[210, 262, 1], [320, 285, 0.7], [90, 210, 1.2], [250, 150, 1.4], [40, 110, 1]]) for (const [dx, dy, r] of [[-22, 4, 12], [-6, -4, 16], [14, 0, 14], [30, 5, 9]]) img.part(img.mask().ell(cx + dx * s, cy + dy * s, r * s, r * 0.75 * s), pal('b8d8ec e4f2f8 ffffff'), { edge: false, tex: 0.1, scale: 6 });
  [[318, 16, 70, pal('6ca888 88c098 a4d0a4')], [334, 12, 46, pal('5c9c50 78b458 98c868')], [346, 7, 30, pal('4c8c3c 68a844 8cc050')]].forEach(([base, amp, scale, c], k) => {
    for (let x = 0; x < 360; x++) { const top = Math.floor(base - noise(x / scale, k, 106 + k) * amp * 2); for (let y = top; y < 360; y++) img.set(x, y, ramp(c, 0.95 - (y - top) / 40, x, y, 0.7)); }
  });
  // Ruined arches on the ridge.
  for (const [x, h] of [[150, 46], [172, 58], [194, 40]]) { img.rect(x, 340 - h, 9, h, (px, py) => ramp(RUIN, 0.85 - (px - x) / 14, px, py)); img.rect(x - 2, 336, 13, 5, RUIN[2]); }
  img.rect(148, 280, 36, 6, (x, y) => ramp(RUIN, 0.9 - (y - 280) / 9, x, y));
  for (let y = 346; y < 640; y++) for (let x = 0; x < 360; x++) { const z = 60 / (y - 335); img.set(x, y, ramp(LAWN, 0.38 + (y - 346) / 520 + (fbm((x * z) / 6, (y * z) / 3, 24) - 0.5) * 0.6, x, y, 0.8)); }
  for (let i = 0; i < 90; i++) { const y = 356 + Math.floor(hash(i, 1, 107) ** 1.4 * 270), x = Math.floor(hash(i, 2, 107) * 360), s = y > 470 ? 3 : 2; img.rect(x, y, s, s, FLOWERS[i % 4]); img.rect(x, y + s, 1, s, LAWN[0]); }
  for (const [cx, cy, rx, ry] of [[268, 400, 82, 15], [92, 512, 124, 26]]) {
    img.fill(img.mask().ell(cx, cy + 4, rx, ry), hex('#3c6c30'));
    img.fill(img.mask().ell(cx, cy, rx, ry), (x, y) => ramp(SAND, 0.85 - Math.hypot((x - cx) / rx, (y - cy) / ry) * 0.4 + (noise(x / 5, y / 2, 28) - 0.5) * 0.3, x, y));
  }
  return img;
}

export function bandit() {
  const img = new Img(64, 64), S = pal('6a3c28 a86c48 d8a070 f4cc9c'), C = pal('3c1a1c 6c2a28 a04034 cc6448'), L = pal('2a1c18 4c3424 745034 a07850'), P = pal('24222e 3c3a4a 5a586a'), I = pal('5a6070 98a0b0 e4ecf4');
  for (const [x, f] of [[25, 22], [38, 42]]) { img.part(img.mask().limb(x, 42, f, 56, 4.6, 3.6), P); img.part(img.mask().spline([[f - 6, 61], [f - 4, 54], [f + 4, 54], [f + 5, 61]]), L); }
  img.part(img.mask().spline([[40, 22], [56, 32], [54, 52], [40, 48]]), C, { tex: 0.3 });
  img.part(img.mask().spline([[21, 24], [42, 24], [43, 38], [41, 46], [22, 46], [20, 36]]), L, { tex: 0.25, scale: 3 });
  img.line(23, 25, 40, 42, L[0], 2); img.rect(20, 41, 23, 3, L[0]); img.rect(30, 40, 5, 5, hex('#e0b040'));
  img.part(img.mask().limb(41, 27, 48, 38, 4.6, 3.6), C); img.part(img.mask().ell(48, 40, 3.6), S);
  // Scimitar arm, towards the hero.
  img.part(img.mask().limb(22, 27, 13, 36, 4.6, 3.6), C);
  img.part(img.mask().spline([[13, 36], [6, 26], [3, 12], [8, 3], [8, 14], [13, 25], [17, 33]]), I, { tex: 0.05 });
  img.rect(9, 36, 11, 3, hex('#d8a030')); img.part(img.mask().ell(14, 39, 3.6), S);
  // Hooded head with a scarf over the mouth.
  img.part(img.mask().spline([[31, 3], [43, 9], [45, 21], [39, 29], [23, 29], [18, 21], [20, 9]]), C, { tex: 0.25 });
  img.part(img.mask().ell(30, 17, 8.4, 8.4), S);
  img.part(img.mask().spline([[21, 19], [39, 19], [37, 28], [30, 31], [23, 28]]), L);
  for (const x of [24, 31]) { img.rect(x, 14, 5, 3, hex('#fff8e8')); img.rect(x + 1, 14, 2, 3, INK); }
  img.line(23, 11, 28, 13, L[0], 2); img.line(37, 11, 32, 13, L[0], 2);
  return img.outline(INK);
}

export function centipede() {
  const img = new Img(64, 64), B = pal('4a1c18 803020 bc5428 e88c3c ffc860'), G = pal('5a3a10 a87820 e8b840');
  const spine = [[57, 20], [54, 28], [56, 37], [51, 46], [42, 50], [33, 47], [29, 39], [25, 31], [17, 27]];
  spine.forEach(([x, y], i) => { for (const s of [-1, 1]) { const vertical = i < 4 || (i > 4 && i < 8); const ex = x + (vertical ? s * 9 : s * 4), ey = y + (vertical ? 4 : 10 * (s > 0 ? 1 : 0.9)); img.part(img.mask().limb(x, y, ex, ey, 1.7, 0.8), G, { edge: false }); } });
  spine.forEach(([x, y], i) => img.part(img.mask().ell(x, y, 5.4 + Math.min(i, 5) * 0.5, 5 + Math.min(i, 5) * 0.4), B, { tex: 0.2, scale: 3 }));
  img.part(img.mask().spline([[21, 15], [27, 24], [22, 35], [11, 36], [5, 28], [9, 17]]), B, { tex: 0.2, scale: 3 });
  for (const [a, b, c, d] of [[11, 17, 5, 3], [18, 15, 20, 2]]) img.part(img.mask().limb(a, b, c, d, 1.5, 0.8), G, { edge: false });
  for (const s of [0, 1]) img.part(img.mask().spline([[8 + s * 9, 33], [4 + s * 11, 40], [8 + s * 5, 45], [8 + s * 5, 39], [12 + s * 3, 35]]), pal('3a1410 8a2c20 e06a40'));
  for (const x of [8, 17]) { img.rect(x, 23, 5, 5, hex('#fff6a0')); img.rect(x, 24, 3, 3, INK); }
  return img.outline(INK);
}

export function wasp() {
  const img = new Img(64, 64), Y = pal('8a5008 d08c10 ffc828 fff080'), K = pal('14101c 2c2434 4c4254'), W = pal('88b0c8 b8dcec f0fcff');
  for (const pts of [[[34, 24], [40, 6], [54, 1], [59, 9], [48, 22]], [[36, 26], [52, 14], [63, 16], [60, 25], [44, 29]]]) { img.part(img.mask().spline(pts), W, { tex: 0.1, edge: false }); img.line(pts[0][0] + 2, pts[0][1], pts[2][0] - 2, pts[2][1] + 4, W[0]); }
  for (const [a, b, c] of [[26, 22, 58], [32, 31, 60], [38, 40, 59]]) { img.part(img.mask().limb(a, 36, b, 48, 1.8, 1.4), K); img.part(img.mask().limb(b, 48, b - 3, c, 1.4, 0.8), K, { edge: false }); }
  img.part(img.mask().spline([[38, 28], [50, 30], [58, 40], [57, 50], [50, 56], [42, 48], [36, 37]]), Y, { tex: 0.12 });
  img.fill(img.mask().poly([[43, 28], [47, 29], [40, 45], [37, 40]]), K[1]); img.fill(img.mask().poly([[51, 31], [55, 35], [46, 53], [42, 48]]), K[1]); img.fill(img.mask().poly([[58, 40], [58, 46], [53, 55], [50, 56]]), K[1]);
  img.part(img.mask().poly([[50, 53], [56, 52], [57, 63]]), K);
  img.part(img.mask().ell(31, 31, 9, 8), K, { tex: 0.3 }); img.part(img.mask().ell(29, 27, 5, 3), Y);
  img.part(img.mask().spline([[21, 18], [27, 25], [24, 36], [14, 38], [7, 32], [9, 22]]), Y, { tex: 0.12 });
  img.part(img.mask().ell(12, 27, 5, 6.4), pal('4a1020 a02838 f06a60')); img.rect(10, 23, 2, 3, hex('#ffe0d0'));
  for (const [a, b, c, d] of [[14, 19, 8, 6], [19, 18, 19, 4]]) img.part(img.mask().limb(a, b, c, d, 1.4, 1), K, { edge: false });
  img.part(img.mask().poly([[9, 35], [3, 40], [11, 41]]), K); img.part(img.mask().poly([[16, 37], [12, 44], [19, 41]]), K);
  return img.outline(INK);
}

export function astrolabe() {
  const img = new Img(24, 24), B = pal('6a4010 b07820 e8b848 fff0a8');
  img.part(img.mask().ell(12, 13.5, 9.6), B, { tex: 0.1 });
  img.fill(img.mask().ell(12, 13.5, 7), hex('#284a78')); img.fill(img.mask().ell(12, 12.5, 6), hex('#386aa0'));
  img.line(6, 17, 18, 9, B[2]); img.line(7, 9, 17, 18, B[1]); img.fill(img.mask().ell(12, 13.5, 2), B[3]);
  for (const [x, y] of [[9, 9], [15, 15], [10, 17]]) img.set(x, y, hex('#ffffff'));
  img.fill(img.mask().ell(12, 2.8, 2.6), B[2]); img.set(12, 3, hex('#4a2c0c'));
  return img.outline(INK);
}
