// The deep biomes: ground tiles, walls, decorations and battle backdrops of the mire, graveyard,
// desert, frozen pass, caverns, ashen wastes and citadel.
import { Img, pal, hex, ramp, noise, fbm, hash, clamp } from './lib.mjs';

const T = 32;
const INK = hex('#120e1a');
const EMBER = pal('8a1c14 d84420 f89030 ffe070 fffbd8');
const BONE = pal('6a5c50 a4947c d8ccac fbf4dc');
const tn = (x, y, cell, s) => noise(x / cell, y / cell, s, T / cell, T / cell);
const at = (i, seed, k, from, span) => from + Math.floor(hash(i, seed, k) * span);

/** Colours of a land, the small things that lie on its ground and the scene of its battles. */
export const LANDS = {
  swamp: {
    folder: 'swamp', ground: pal('1e2e26 304634 46603c 627a46 8a9c5a'), dirt: pal('2a221c 41352a 5c4c38 7a6748 988560'), shade: '#1a2620',
    speck: (i, x, y, n) => { i.rect(x, y - 2, 1, 3, hex(n % 2 ? '#8a9c5a' : '#b0a860')); i.rect(x + 2, y, 2, 1, hex('#1e3a3a')); },
    sky: pal('26343a 3c5250 5c7466 8a9c7c b4bc94'), ridges: [pal('4c6458 5e7864'), pal('32483e 44604c'), pal('22342c 324c38')],
  },
  graveyard: {
    folder: 'graveyard', ground: pal('20242e 303844 455058 5e6a6a 7e8a80'), dirt: pal('2a2630 3e3a46 565060 726c7a 928c96'), shade: '#181a22',
    speck: (i, x, y, n) => { if (n % 3) i.rect(x, y - 1, 1, 2, hex('#7e8a80')); else { i.rect(x, y, 3, 1, BONE[2]); i.set(x, y + 1, BONE[1]); } },
    sky: pal('14142a 24264a 3e4070 6a689a a89cc0'), ridges: [pal('38385e 4a4a72'), pal('282a44 383c58'), pal('1c2030 2c3444')],
  },
  desert: {
    folder: 'desert', ground: pal('b07c3c cc9a50 e2b868 f2d288 fdeab0'), dirt: pal('8a5c34 a87848 c4965c dcb478 f0d09a'), shade: '#a87038',
    speck: (i, x, y) => { i.rect(x, y, 5, 1, hex('#c08c48')); i.rect(x + 1, y - 1, 3, 1, hex('#fdeab0')); },
    sky: pal('e07840 f09c50 f8c070 fce0a0 fff4d0'), ridges: [pal('d08c58 e4a86c'), pal('c0803c dca050'), pal('b47834 d49c4c')],
  },
  frostpeak: {
    folder: 'frostpeak', ground: pal('8ca8cc b0c8e4 d0e2f4 e8f4fc ffffff'), dirt: pal('4c5a78 667694 8494b0 a4b4cc c8d6e6'), shade: '#7c98c0',
    speck: (i, x, y, n) => { i.rect(x, y, 4, 1, hex('#b0c8e4')); if (n % 2) i.set(x + 1, y - 2, hex('#ffffff')); },
    sky: pal('5078b8 7ca0d4 a8c4e8 d0e2f4 f4faff'), ridges: [pal('8ca8d0 c4d8f0'), pal('6c88b8 b0c8e8'), pal('90acd4 e0eefa')], peaks: true,
  },
  cavern: {
    folder: 'cavern', ground: pal('1c1a2e 2c2a44 40405e 585a7a 787c98'), dirt: pal('342a34 4c3e48 685660 847078 a08c90'), shade: '#12101e',
    speck: (i, x, y, n) => { i.rect(x, y, 3, 2, hex('#585a7a')); i.rect(x, y + 2, 3, 1, hex('#1c1a2e')); if (n === 1) i.set(x + 1, y - 2, hex('#70f0e8')); },
    sky: pal('0c0a18 141226 201e38 2e2c4c 403e62'), ridges: [pal('24223e 343256'), pal('1a1830 2a2846'), pal('121022 201e36')], roof: true,
  },
  wastes: {
    folder: 'ashen_wastes', ground: pal('242026 38323a 504850 6a6066 8a7e80'), dirt: pal('3a2422 543430 704840 8c6052 a87c68'), shade: '#18141a',
    speck: (i, x, y, n) => { if (n % 2) { i.line(x, y, x + 3, y + 2, hex('#d84420')); i.set(x + 1, y + 1, hex('#ffb040')); } else i.rect(x, y, 3, 1, hex('#8a7e80')); },
    sky: pal('28101c 541c20 943020 d86030 f8a850'), ridges: [pal('4c2024 6c2c28'), pal('341a20 4c2628'), pal('201418 342024')], volcano: true,
  },
  castle: {
    folder: 'castle', ground: pal('16121e 241e30 362e46 4c4260 685c7e'), dirt: pal('4a0e20 701830 982440 c03c54 e06c70'), shade: '#0c0812',
    speck: () => {},
    sky: pal('0c0812 181024 2a1c3c 402c58 5c4078'), ridges: [], hall: true,
  },
};

export function ground(k, seed) {
  const { ground: g, speck } = LANDS[k], img = new Img(T, T);
  if (k === 'castle') {
    // Polished slabs.
    img.rect(0, 0, T, T, (x, y) => (x % 16 === 0 || y % 16 === 0 ? g[0] : ramp(g, 0.42 + (hash(x >> 4, y >> 4, seed) - 0.5) * 0.18 + (x % 16 === 1 || y % 16 === 1 ? 0.18 : 0) + (tn(x, y, 8, 31) - 0.5) * 0.12, x, y, 0.5)));
    if (seed === 3) { img.line(4, 20, 12, 26, g[0]); img.line(12, 26, 10, 30, g[0]); }
    return img;
  }
  img.rect(0, 0, T, T, (x, y) => ramp(g, 0.5 + (tn(x, y, 8, 31) - 0.5) * 0.42 + (hash(x, y >> 1, seed + 40) - 0.5) * 0.12, x, y, 0.5));
  if (k === 'desert' || k === 'frostpeak') for (let y = 6; y < T; y += 10) for (let x = 0; x < T; x++) img.set(x, (y + Math.round(Math.sin((x / T) * Math.PI * 2 + y) * 2) + T) % T, g[1], 0.55);
  for (let i = 0; i < 2 + seed * 2; i++) speck(img, at(i, seed, 41, 3, 24), at(i, seed, 42, 4, 24), i);
  return img;
}

export function path(k, seed) {
  const { dirt: d } = LANDS[k], img = new Img(T, T);
  if (k === 'castle') {
    // Crimson carpet.
    img.rect(0, 0, T, T, (x, y) => ramp(d, 0.45 + ((x + y) % 8 === 0 || (x - y + 64) % 8 === 0 ? 0.16 : 0) + (hash(x, y, seed) - 0.5) * 0.12, x, y, 0.4));
    return img;
  }
  img.rect(0, 0, T, T, (x, y) => ramp(d, 0.55 + (tn(x, y, 8, 51) - 0.5) * 0.45 + (hash(x, y, seed + 50) - 0.5) * 0.14, x, y, 0.6));
  for (let i = 0; i < 4; i++) { const x = at(i, seed, 55, 3, 24), y = at(i, seed, 56, 3, 25); img.rect(x, y, 3, 2, d[4]); img.rect(x, y + 2, 3, 1, d[0]); }
  return img;
}

export function edge(k, side) {
  const { ground: g, dirt: d } = LANDS[k], img = new Img(T, T);
  for (let i = 0; i < T; i++) {
    const depth = k === 'castle' ? 3 : 4 + Math.floor(noise(i / 4, 3, 19, 8) * 6);
    for (let n = 0; n <= depth; n++) {
      const [x, y] = { n: [i, n], s: [i, T - 1 - n], w: [n, i], e: [T - 1 - n, i] }[side];
      img.set(x, y, k === 'castle' ? hex(n === depth ? '#7a4c10' : n === 1 ? '#fff2b0' : '#d8a83a') : n === depth ? d[0] : ramp(g, 0.5 - (n / depth) * 0.22 + (hash(i, n) - 0.5) * 0.3, i, n));
    }
  }
  return img;
}

// --- Tall growth that hides monsters. The lower part of each tile covers the feet. ---

/** Rows of stems, from the back to the front. */
function stems(cols, { count = 6, height = 11, curl = 2, tip = null } = {}) {
  const img = new Img(T, T);
  for (let row = 0; row < 3; row++) for (let i = 0; i < count; i++) {
    const x = 1 + Math.floor((i * T) / count + hash(i, row, 60) * 3), base = 13 + row * 9, h = height + at(i, row, 61, -2, 5), lean = hash(i, row, 62) > 0.5 ? 1 : -1;
    for (let k = 0; k < h; k++) { const px = clamp(x + Math.round((k / h) ** 2 * curl) * lean, 0, 30); img.set(px, base - k, ramp(cols, k / h, x, k, 0.6)); img.set(px + 1, base - k, ramp(cols, k / h - 0.3, x, k, 0.6)); }
    if (tip && i % 2 === 0) tip(img, clamp(x + curl * lean, 1, 29), base - h);
  }
  return img;
}
/** Rippled patch that swallows the feet. */
function patch(cols, wave, extra = () => {}) {
  const img = new Img(T, T);
  for (let y = 5; y < T; y++) for (let x = 0; x < T; x++) {
    const d = Math.hypot((x - 15.5) / 17, (y - 19) / 13);
    if (d < 1.02 + (hash(x >> 1, y >> 1, 9) - 0.5) * 0.2) img.set(x, y, ramp(cols, wave(x, y, d), x, y, 0.6), 0.94);
  }
  extra(img);
  return img;
}
export const growth = {
  reeds: () => stems(pal('26402c 4a6c34 7c9444 b4b868'), { height: 13, curl: 1, tip: (i, x, y) => i.rect(x - 1, y - 2, 3, 5, hex('#7a4a24')) }),
  dead_grass: () => stems(pal('2c3438 525c58 828a78 b4b898'), { curl: 4 }),
  quicksand: () => patch(pal('9a6830 bc8840 dcac58 f4d088'), (x, y, d) => 0.55 + Math.sin(d * 14 + Math.atan2(y - 19, x - 15.5) * 2) * 0.35),
  snow_brush: () => stems(pal('4c6c88 88a8c8 d0e4f4 ffffff'), { curl: 3, count: 7 }),
  glow_fungus: () => stems(pal('1c4c5c 2c8c94 60d8d0 c8fff0'), { count: 5, height: 9, curl: 1, tip: (i, x, y) => { i.rect(x - 2, y - 1, 6, 2, hex('#70f0e8')); i.rect(x - 1, y - 2, 4, 1, hex('#e0fff8')); i.rect(x - 2, y + 1, 6, 1, hex('#2c8c94')); } }),
  ash_drift: () => patch(pal('3c363c 5c545a 847a7c b0a6a4'), (x, y, d) => 0.6 - d * 0.25 + (noise(x / 4, y / 2, 5) - 0.5) * 0.7, (i) => { for (let n = 0; n < 7; n++) i.set(at(n, 1, 7, 5, 22), at(n, 2, 7, 12, 16), EMBER[2 + (n % 2)]); }),
  cursed_shadow: () => patch(pal('0a0612 1c1030 3a1c58 6c34a0'), (x, y, d) => 0.3 + Math.sin(x * 0.7 + Math.sin(y * 0.5) * 2) * 0.3 + (1 - d) * 0.25, (i) => { for (const [x, y] of [[9, 15], [21, 20], [13, 26]]) { i.rect(x, y, 2, 1, hex('#f080ff')); i.rect(x + 4, y, 2, 1, hex('#f080ff')); } }),
};

// --- Walls and decorations ---

const shaded = (w, h, fn, ink = INK) => { const i = new Img(w, h); fn(i, () => i.mask()); return i.outline(ink); };
const shadow = (i, k, x, y, rx, ry) => i.fill(i.mask().ell(x, y, rx, ry), hex(LANDS[k].shade));

/** Pool with an uneven rim that joins the ones around it. */
function pool(seed, cols, rim, glint) {
  const img = new Img(40, 40);
  for (let y = 0; y < 40; y++) for (let x = 0; x < 40; x++) {
    const d = Math.max(Math.abs(x - 19.5), Math.abs(y - 21.5)) + (noise(x / 4, y / 4, seed) - 0.5) * 6;
    if (d > 18.5) continue;
    img.set(x, y, d > 17 ? rim : ramp(cols, 0.45 + (noise(x / 7, y / 3, seed + 3) - 0.5) * 0.9, x, y, 0.6));
  }
  glint(img);
  return img;
}
const bare = (k, w, h, cols, lean) => shaded(w, h, (i, m) => {
  shadow(i, k, w / 2, h - 4, 11, 3.5);
  const b = h - 4, c = w / 2;
  i.part(m().limb(c, b, c + lean, h * 0.42, 4, 2.6), cols, { tex: 0.4, scale: 2 });
  for (const [x1, y1, x2, y2] of [[0, 0.55, -13, 0.3], [0.6, 0.48, 14, 0.24], [1, 0.42, -5, 0.08], [1, 0.42, 7, 0.06], [-13, 0.3, -16, 0.14], [14, 0.24, 11, 0.1]]) i.part(m().limb(c + (Math.abs(x1) <= 1 ? x1 * lean : x1), h * y1, c + x2, h * y2, 1.8, 0.8), cols, { edge: false });
});
const ridge = (k, w, h, pts, cols, extra = () => {}) => shaded(w, h, (i, m) => { i.part(m().poly(pts), cols, { tex: 0.4, scale: 3 }); extra(i, m); });

export const pieces = {
  swamp: {
    water_1: () => pool(3, pal('16302e 20443e 2e5c50 4a7c68'), hex('#4a5a34'), (i) => { i.rect(9, 14, 7, 1, hex('#8ab89c')); i.rect(22, 27, 8, 1, hex('#8ab89c')); }),
    water_2: () => pool(8, pal('16302e 20443e 2e5c50 4a7c68'), hex('#4a5a34'), (i) => { for (const [x, y] of [[12, 16], [25, 25], [17, 30]]) { i.fill(i.mask().ell(x, y, 5, 3), hex('#5c8c3c')); i.fill(i.mask().ell(x - 1, y - 1, 3, 1.5), hex('#8cbc50')); i.set(x + 4, y, hex('#20443e')); } i.rect(24, 22, 3, 2, hex('#f8c0d8')); }),
    willow: () => { const i = bare('swamp', 44, 62, pal('241e20 3c3230 5c4c40 7c6a54'), 3); for (const [x, y, l] of [[8, 14, 20], [13, 10, 13], [20, 8, 9], [28, 8, 12], [34, 14, 22], [38, 11, 15], [5, 20, 14]]) for (let n = 0; n < l; n++) { i.set(x + Math.round(Math.sin(n / 4)), y + n, hex(n % 3 ? '#5c7c44' : '#8ca858')); i.set(x + 1 + Math.round(Math.sin(n / 4)), y + n, hex('#3c5834')); } return i; },
    moss: () => shaded(T, T, (i, m) => { shadow(i, 'swamp', 16, 28, 12, 3); for (const [x, y, r] of [[9, 23, 6], [22, 23, 7], [15, 18, 8]]) i.part(m().ell(x, y, r, r * 0.8), pal('1c5c34 38903c 78c848 d0f880'), { tex: 0.6, scale: 1.6 }); for (const [x, y] of [[11, 14], [19, 12], [25, 18]]) { i.rect(x, y - 4, 1, 5, hex('#d0f880')); i.rect(x - 1, y - 5, 3, 2, hex('#f8f0a0')); } }),
    log: () => shaded(T, T, (i, m) => { shadow(i, 'swamp', 16, 28, 14, 3); i.part(m().limb(6, 22, 26, 19, 6, 5), pal('2c2220 4a3a30 6c5844 8c7858'), { tex: 0.5, scale: 2 }); i.part(m().ell(26, 19, 4, 5), pal('6c5844 a48c64 d0b888')); i.fill(m().ell(26, 19, 1.5, 2), hex('#6c5844')); i.rect(9, 15, 8, 2, hex('#78c848')); i.rect(11, 13, 4, 2, hex('#a8e060')); }),
  },
  graveyard: {
    hedge: () => shaded(T, 42, (i, m) => { shadow(i, 'graveyard', 16, 38, 15, 3); for (const x of [3, 11, 19, 27]) { i.part(m().limb(x + 1, 39, x + 1, 10, 1.3), pal('24242e 4a4c5c 7c8094')); i.part(m().poly([[x - 1, 11], [x + 1.5, 3], [x + 4, 11]]), pal('4a4c5c 7c8094 b4b8c8')); } i.rect(0, 15, T, 2, hex('#4a4c5c')); i.rect(0, 32, T, 2, hex('#34343f')); for (const [x, y] of [[6, 36], [15, 37], [24, 35]]) i.part(m().ell(x, y, 5, 3.4), pal('24322c 3c5040 5c7454'), { tex: 0.6, scale: 1.5 }); }),
    dead_tree: () => bare('graveyard', 44, 62, pal('1e1a24 342e3a 504858 746a78'), -3),
    tombstone: () => shaded(T, T, (i, m) => { shadow(i, 'graveyard', 16, 28, 12, 3); i.part(m().ell(16, 12, 8.5, 8).poly([[7.5, 12], [24.5, 12], [25, 28], [7, 28]]), pal('3c404e 5c6272 888e9c b4bac4'), { tex: 0.35, scale: 3 }); i.rect(15, 9, 3, 11, hex('#34384a')); i.rect(12, 12, 9, 3, hex('#34384a')); i.rect(8, 25, 6, 3, hex('#5c7454')); i.rect(20, 26, 5, 2, hex('#7c9464')); }),
    cross: () => shaded(T, 38, (i, m) => { shadow(i, 'graveyard', 16, 34, 10, 3); i.part(m().poly([[13, 5], [19, 4], [20, 34], [13, 34]]), pal('3a302c 5c4c40 80705c')); i.part(m().poly([[6, 12], [27, 10], [27, 15], [6, 17]]), pal('3a302c 5c4c40 80705c')); i.rect(7, 31, 16, 4, hex('#3e3a46')); }),
    urn: () => shaded(T, T, (i, m) => { shadow(i, 'graveyard', 16, 28, 10, 3); i.part(m().spline([[12, 9], [20, 9], [25, 17], [20, 28], [12, 28], [7, 17]]), pal('44384c 7c5c80 b088a8 e8c8d8'), { tex: 0.15 }); i.rect(11, 6, 11, 3, hex('#e0b040')); i.rect(9, 17, 15, 2, hex('#e0b040')); }),
  },
  desert: {
    dune_1: () => ridge('desert', 48, 42, [[0, 41], [6, 28], [16, 17], [28, 9], [33, 20], [41, 31], [47, 41]], LANDS.desert.ground, (i) => { for (let n = 0; n < 5; n++) for (let x = 0; x < 16; x++) { const px = 12 + n * 2 + x, y = 22 + n * 4 + Math.round(Math.sin(x / 3) * 1.4); if (i.alpha(px, y)) i.set(px, y, LANDS.desert.ground[1]); } }),
    dune_2: () => ridge('desert', 48, 36, [[0, 35], [9, 22], [21, 13], [34, 18], [42, 26], [47, 35]], LANDS.desert.ground),
    cactus: () => shaded(T, 44, (i, m) => { shadow(i, 'desert', 16, 40, 10, 3); const c = pal('1c5038 34804c 60b05c a8e080'); i.part(m().limb(16, 38, 16, 9, 5, 4.6), c, { tex: 0.1 }); i.part(m().limb(12, 25, 6, 24, 2.6).limb(6, 24, 6, 15, 2.6), c); i.part(m().limb(20, 21, 26, 20, 2.6).limb(26, 20, 26, 11, 2.6), c); for (const [x, y] of [[14, 12], [18, 18], [14, 25], [18, 32], [6, 18], [26, 14]]) i.set(x, y, hex('#ffffe0')); i.fill(m().ell(16, 5, 2.6), hex('#f8609c')); }),
    column: () => shaded(T, 52, (i) => { const c = pal('7c5834 a88050 d4ac70 f4d8a0'); shadow(i, 'desert', 16, 48, 13, 3); i.rect(5, 42, 22, 7, (x, y) => ramp(c, 0.9 - x / 42, x, y)); i.rect(8, 12, 16, 30, (x, y) => (y < 16 + Math.abs(x - 18) * 0.7 ? null : ramp(c, 0.95 - (x - 8) / 22 - (x % 4 === 3 ? 0.2 : 0), x, y))); for (const y of [24, 31]) { i.rect(12, y, 4, 1, c[0]); i.rect(13, y + 2, 2, 2, c[0]); } }),
    skull: () => shaded(T, T, (i, m) => { shadow(i, 'desert', 16, 27, 13, 3); i.part(m().spline([[5, 14], [14, 7], [25, 10], [27, 18], [22, 23], [10, 25], [4, 21]]), BONE); i.fill(m().ell(12, 16, 3, 3.4), INK); i.fill(m().ell(20, 16, 2.6, 3), INK); for (const s of [[5, 12, 1, 3], [25, 10, 30, 2]]) i.part(m().limb(...s, 2, 0.8), BONE); for (let x = 10; x < 22; x += 3) i.rect(x, 22, 1, 4, INK); }),
    rock: () => boulder('desert', pal('6a4430 94644a bc8a60 e4b888')),
  },
  frostpeak: {
    cliff: () => ridge('frostpeak', 48, 46, [[1, 45], [4, 26], [12, 12], [20, 5], [31, 9], [41, 22], [47, 45]], pal('44506c 5e6e90 8494b4 b0c0d8'), (i, m) => { i.fill(m().poly([[6, 22], [12, 12], [20, 5], [31, 9], [40, 20], [34, 19], [29, 25], [24, 18], [18, 24], [13, 19]]), (x, y) => ramp(LANDS.frostpeak.ground, 1.1 - x / 60, x, y)); i.line(17, 30, 21, 42, hex('#44506c')); i.line(32, 28, 29, 38, hex('#44506c')); }),
    pine: () => shaded(40, 62, (i, m) => { shadow(i, 'frostpeak', 20, 58, 12, 3.5); i.part(m().limb(20, 44, 20, 57, 3), pal('2a1e24 4c3838 705650')); for (const [y, w, h] of [[50, 17, 21], [37, 14, 19], [25, 11, 18]]) { const pts = [[20, y - h]]; for (let n = 0; n <= 6; n++) pts.push([20 + w - (w * 2 * n) / 6, y - (n % 2 ? 4 : 0)]); i.part(m().poly(pts), pal('16384c 245c6c 3c8490'), { tex: 0.4, scale: 2 }); i.fill(m().poly([[20, y - h], [20 + w * 0.6, y - h * 0.38], [20 + w * 0.2, y - h * 0.5], [20 - w * 0.1, y - h * 0.3], [20 - w * 0.6, y - h * 0.4]]), LANDS.frostpeak.ground[3]); } }),
    ice: () => shaded(T, 40, (i, m) => { shadow(i, 'frostpeak', 16, 36, 13, 3); for (const p of [[[4, 36], [6, 20], [10, 14], [13, 36]], [[18, 36], [21, 16], [26, 22], [28, 36]], [[9, 36], [12, 9], [16, 2], [20, 11], [22, 36]]]) i.part(m().poly(p), pal('3878b8 68b4e4 a8e4fc f4ffff'), { tex: 0.1 }); i.line(15, 8, 14, 28, hex('#ffffff')); }),
    rock: () => { const i = boulder('frostpeak', pal('44506c 66769a 94a4c0 c8d4e4')); i.fill(i.mask().spline([[7, 15], [14, 9], [23, 12], [26, 17], [20, 16], [13, 18]]), hex('#ffffff')); return i; },
  },
  cavern: {
    stalagmite_1: () => ridge('cavern', 44, 60, [[1, 59], [5, 34], [9, 26], [12, 38], [17, 14], [21, 3], [26, 18], [30, 36], [34, 22], [38, 36], [43, 59]], pal('201c30 342e48 504866 766c8c')),
    stalagmite_2: () => ridge('cavern', 48, 46, [[1, 45], [5, 24], [12, 16], [22, 11], [33, 13], [42, 22], [47, 45]], pal('241f34 3a344e 564e6c 7a7090'), (i) => { for (const [x, y] of [[14, 24], [30, 20], [24, 34]]) { i.rect(x, y, 2, 3, hex('#70f0e8')); i.set(x, y, hex('#ffffff')); } }),
    crystal: () => shaded(T, 40, (i, m) => { shadow(i, 'cavern', 16, 36, 13, 3); [[[3, 36], [4, 24], [8, 17], [13, 36]], [[18, 36], [23, 14], [28, 22], [28, 36]], [[9, 36], [11, 11], [16, 3], [21, 12], [22, 36]]].forEach((p, n) => i.part(m().poly(p), n === 1 ? pal('1c7c90 38c0c8 90f8f0 f0ffff') : pal('5c2c9c 9850dc d090ff ffe8ff'), { tex: 0.08 })); i.line(15, 9, 14, 28, hex('#ffffff')); }),
    rock: () => { const i = boulder('cavern', pal('342e48 504866 766c8c a498b4')); for (const [x, y] of [[12, 17], [19, 14], [21, 22]]) { i.rect(x, y, 2, 2, hex('#d8885c')); i.set(x, y, hex('#ffd0a0')); } return i; },
  },
  wastes: {
    basalt: () => shaded(T, 50, (i) => { shadow(i, 'wastes', 16, 46, 15, 3); for (const [x, top, w] of [[1, 20, 9], [21, 14, 10], [9, 5, 13]]) { i.rect(x, top, w, 46 - top, (px, py) => ramp(pal('1c181e 302a32 4a424a 6a6066'), 0.85 - (px - x) / w * 0.8 + (hash(px >> 1, py >> 2) - 0.5) * 0.2, px, py)); i.rect(x, top, w, 3, hex('#7c7074')); i.rect(x + w - 1, top, 1, 46 - top, hex('#141016')); } i.line(12, 28, 15, 38, EMBER[1]); i.line(15, 38, 13, 45, EMBER[2]); }),
    lava: () => pool(5, EMBER, hex('#2a1a1c'), (i) => { for (const [x, y, r] of [[13, 14, 4], [27, 21, 5], [16, 29, 4]]) { i.fill(i.mask().ell(x, y, r, r * 0.6), hex('#3a2224')); i.fill(i.mask().ell(x - 1, y - 1, r * 0.6, r * 0.3), hex('#5a3a34')); } }),
    vent: () => shaded(T, 36, (i, m) => { shadow(i, 'wastes', 16, 32, 13, 3); i.part(m().poly([[3, 32], [10, 15], [22, 15], [29, 32]]), pal('2a2228 443a40 6a5c60'), { tex: 0.4, scale: 2 }); i.fill(m().ell(16, 15, 6, 2.6), EMBER[1]); i.fill(m().ell(16, 15, 3.6, 1.4), EMBER[3]); i.part(m().poly([[11, 14], [13, 5], [16, 9], [18, 2], [21, 14]]), EMBER, { edge: false }); }),
    rock: () => { const i = boulder('wastes', pal('242026 443c44 6a6066 948888')); i.line(10, 17, 15, 22, EMBER[1]); i.line(15, 22, 21, 20, EMBER[2]); return i; },
    bones: () => shaded(T, T, (i, m) => { shadow(i, 'wastes', 16, 27, 14, 3); for (let n = 0; n < 4; n++) i.part(m().limb(6 + n * 6, 26, 8 + n * 6, 13, 1.5).limb(8 + n * 6, 13, 13 + n * 5, 9, 1.4, 0.7), BONE, { edge: false }); i.part(m().limb(3, 26, 29, 25, 2), BONE); }),
  },
  castle: {
    wall: () => battlement(),
    tapestry: () => { const i = battlement(); i.rect(8, 16, 16, 26, (x, y) => (y > 38 - Math.abs(x - 15.5) * 0.5 ? ramp(LANDS.castle.dirt, 0.2, x, y) : ramp(LANDS.castle.dirt, 0.6 - (x - 8) / 40 + Math.sin(x * 0.9) * 0.12, x, y))); i.rect(6, 14, 20, 2, hex('#d8a83a')); i.fill(i.mask().ell(16, 26, 4.5, 4), hex('#180818')); for (const x of [13, 17]) i.rect(x, 25, 2, 2, hex('#ffb040')); i.rect(8, 41, 16, 1, hex('#d8a83a')); return i; },
    pillar: () => shaded(T, 58, (i) => { const c = pal('1a1424 322844 54466c 8474a0'); shadow(i, 'castle', 16, 54, 13, 3); i.rect(5, 47, 22, 8, (x, y) => ramp(c, 0.9 - x / 40, x, y)); i.rect(9, 11, 14, 36, (x, y) => ramp(c, 0.95 - (x - 9) / 18 - (x % 4 === 3 ? 0.2 : 0), x, y)); i.rect(5, 5, 22, 7, (x, y) => ramp(c, 1 - x / 40, x, y)); i.rect(9, 28, 14, 3, hex('#d8a83a')); }),
    brazier: () => shaded(T, 42, (i, m) => { shadow(i, 'castle', 16, 38, 9, 3); const c = pal('24202c 4a4454 7c7488'); for (const x of [8, 16, 24]) i.part(m().limb(16, 24, x, 38, 1.4), c, { edge: false }); i.part(m().poly([[6, 19], [26, 19], [21, 27], [11, 27]]), c); i.part(m().poly([[8, 19], [10, 9], [13, 13], [16, 2], [20, 12], [23, 8], [24, 19]]), pal('6a1c9c b048e0 f090ff fff0ff'), { edge: false }); }),
    statue: () => shaded(T, 54, (i, m) => { const c = pal('24202e 443c54 6c6080 9c90b0'); shadow(i, 'castle', 16, 50, 13, 3); i.rect(5, 42, 22, 9, (x, y) => ramp(c, 0.8 - x / 44, x, y)); i.part(m().spline([[9, 42], [10, 24], [16, 18], [22, 24], [23, 42]]), c, { tex: 0.2 }); i.part(m().ell(16, 13, 5.5, 6), c); for (const s of [-1, 1]) i.part(m().limb(16 + s * 4, 9, 16 + s * 9, 3, 1.8, 0.8), c, { edge: false }); i.part(m().limb(16, 22, 16, 42, 1.5), hex2('8474a0')); for (const x of [13, 17]) i.rect(x, 12, 2, 2, hex('#f080ff')); }),
    throne: () => shaded(64, 84, (i, m) => { const c = pal('140e1c 2c2238 4c3e60 7c6c98'); i.fill(m().ell(32, 80, 30, 4), hex('#0c0812')); for (const s of [-1, 1]) i.part(m().poly([[32 + s * 14, 78], [32 + s * 14, 26], [32 + s * 20, 4], [32 + s * 25, 28], [32 + s * 26, 78]]), c, { tex: 0.15 }); i.part(m().poly([[18, 78], [18, 16], [32, 1], [46, 16], [46, 78]]), c, { tex: 0.15 }); i.rect(23, 24, 18, 32, (x, y) => ramp(LANDS.castle.dirt, 0.6 - (x - 23) / 40, x, y)); i.part(m().poly([[12, 56], [52, 56], [55, 66], [9, 66]]), LANDS.castle.dirt); i.rect(10, 66, 44, 12, (x, y) => ramp(c, 0.7 - x / 90, x, y)); i.part(m().ell(32, 14, 5), pal('6a1c9c b048e0 ffd0ff')); for (const y of [22, 57]) i.rect(20, y, 24, 2, hex('#d8a83a')); }),
  },
};

function hex2(c) { return [hex('#241c34'), hex(`#${c}`)]; }
function boulder(k, cols) { return shaded(T, T, (i, m) => { shadow(i, k, 16, 28, 13, 3); i.part(m().spline([[4, 27], [6, 16], [14, 9], [24, 12], [28, 20], [27, 28], [15, 29]]), cols, { tex: 0.35, scale: 3 }); }); }
function battlement() {
  return shaded(T, 48, (i) => {
    const c = pal('14101c 261e34 3e3252 5c4e74');
    i.rect(0, 10, T, 37, (x, y) => { const row = Math.floor(y / 8), sx = x + (row % 2) * 8; return ramp(c, 0.55 - y / 160 + (hash(sx >> 4, row, 7) - 0.5) * 0.25 - (y % 8 === 0 || sx % 16 === 0 ? 0.45 : 0), x, y); });
    for (const x of [0, 12, 24]) i.rect(x, 3, 8, 8, (px, py) => ramp(c, 0.9 - (py - 3) / 20, px, py));
    i.rect(0, 10, T, 2, c[3]);
  });
}

// --- Battle backdrops ---

const scenes = {
  swamp(i) { for (const [x, s] of [[40, 1], [128, -1], [312, 1]]) tree(i, x, 350, 120, s, pal('1c2a26 283a32')); for (let n = 0; n < 16; n++) i.rect(at(n, 1, 9, 0, 340), at(n, 2, 9, 300, 40), 26, 1, hex('#b4bc94'), 0.25); },
  graveyard(i) { i.fill(i.mask().ell(80, 215, 26), hex('#f4ecd0')); i.fill(i.mask().ell(72, 209, 7, 5), hex('#dcd0b8')); tree(i, 330, 350, 130, -1, pal('14141e 20222e')); for (const [x, h] of [[40, 30], [96, 22], [150, 34], [216, 26]]) { i.part(i.mask().ell(x, 346 - h, 10, 9).poly([[x - 10, 346 - h], [x + 10, 346 - h], [x + 11, 350], [x - 11, 350]]), pal('34384a 4c5264 6c7284'), { tex: 0.3 }); i.rect(x - 1, 340 - h, 2, 12, hex('#262a38')); i.rect(x - 4, 343 - h, 8, 2, hex('#262a38')); } },
  desert(i) { i.fill(i.mask().ell(96, 226, 20), hex('#fffbe0')); for (const [x, w, h] of [[200, 90, 74], [286, 60, 46]]) { i.fill(i.mask().poly([[x, 346 - h], [x + w * 0.62, 347], [x - w * 0.5, 347]]), hex('#c88850')); i.fill(i.mask().poly([[x, 346 - h], [x + w * 0.62, 347], [x + w * 0.1, 347]]), hex('#9c6440')); } },
  frostpeak() {},
  cavern(i) { for (const [x, h, c] of [[36, 50, 0], [150, 34, 1], [226, 44, 0], [330, 60, 1]]) { i.glow(x, 340, 46, c ? pal('10283a 207888') : pal('241040 5c2c9c'), 0.6); for (const d of [-9, 0, 9]) i.part(i.mask().poly([[x + d - 5, 348], [x + d - 2, 348 - h + Math.abs(d) * 2], [x + d + 2, 348 - h + 5 + Math.abs(d) * 2], [x + d + 6, 348]]), c ? pal('1c7c90 38c0c8 c0fff8') : pal('5c2c9c 9850dc f0c8ff'), { tex: 0.05 }); } },
  wastes(i) { for (const x of [60, 130, 290]) for (let n = 0; n < 3; n++) i.rect(x + n * 10, 310 + n * 9, 11, 40 - n * 9, (px, py) => ramp(pal('141016 2c2428 443638'), 0.9 - (px - x - n * 10) / 13, px, py)); },
  castle(i) {
    const c = pal('14101c 221a30 34284a 4c3c68');
    i.rect(0, 0, 360, 350, (x, y) => { const row = Math.floor(y / 18), sx = x + (row % 2) * 18; return ramp(c, 0.2 + y / 700 + (hash(sx / 36 | 0, row, 4) - 0.5) * 0.16 - (y % 18 === 0 || sx % 36 === 0 ? 0.2 : 0), x, y, 0.6); });
    for (const x of [104, 208, 312]) { i.fill(i.mask().ell(x, 176, 22, 40).poly([[x - 22, 176], [x + 22, 176], [x + 22, 292], [x - 22, 292]]), (px, py) => ramp(pal('30104c 6a2490 b050d8 f0a0ff'), (292 - py) / 170 * 0.5 + 0.15 + (px === x || (py + 8) % 28 < 2 ? -0.4 : 0), px, py)); }
    for (const x of [52, 156, 260]) { i.rect(x - 14, 120, 28, 190, (px, py) => (py > 300 - Math.abs(px - x) * 0.8 ? null : ramp(LANDS.castle.dirt, 0.4 + Math.sin(px * 0.6) * 0.15, px, py))); i.rect(x - 17, 116, 34, 4, hex('#d8a83a')); i.fill(i.mask().ell(x, 190, 8, 9), hex('#180818')); for (const d of [-5, 2]) i.rect(x + d, 188, 3, 3, hex('#ffb040')); }
    i.rect(0, 344, 360, 6, hex('#0c0812'));
  },
};
function tree(img, x, base, h, s, c) {
  const l = (a, b, d, e, r1, r2) => img.fill(img.mask().limb(x + a * s, base - b, x + d * s, base - e, r1, r2), (px, py) => ramp(c, 0.5 + noise(px / 3, py / 6, 4) * 0.5, px, py));
  l(0, 0, 6, h * 0.6, 10, 6); l(6, h * 0.6, 34, h * 0.95, 5, 2); l(5, h * 0.5, -26, h * 0.85, 5, 2); l(6, h * 0.6, -4, h, 4, 1.5); l(20, h * 0.78, 44, h * 0.72, 3, 1); l(-14, h * 0.7, -40, h * 0.66, 3, 1);
}

export function battle(k) {
  const L = LANDS[k], img = new Img(360, 640);
  img.rect(0, 0, 360, 360, (x, y) => ramp(L.sky, 0.05 + (y / 350) * 0.95 + (L.roof ? (fbm(x / 40, y / 30, 5) - 0.5) * 0.4 : 0), x, y, 0.8));
  if (L.roof) for (let n = 0; n < 15; n++) { const x = n * 26 + at(n, 1, 3, -6, 12), h = at(n, 2, 3, 60, 130); img.part(img.mask().poly([[x - 16, 0], [x + 16, 0], [x + 2, h]]), pal('14122a 24223e 3a3858'), { tex: 0.3, scale: 6 }); }
  if (L.volcano) { img.fill(img.mask().poly([[120, 340], [196, 190], [236, 190], [330, 340]]), (x, y) => ramp(pal('2c161c 4c2428 703430'), 0.8 - (x - 150) / 240, x, y)); img.glow(216, 188, 60, pal('943020 f8a850'), 0.7); for (const pts of [[[210, 192], [206, 230], [214, 262], [204, 320]], [[222, 192], [232, 236], [246, 300]]]) pts.slice(1).forEach((p, i) => img.line(...pts[i], ...p, EMBER[2], 3)); }
  L.ridges.forEach((c, r) => {
    const [base, amp, scale] = [[318, 26, 60], [334, 16, 40], [346, 8, 26]][r];
    for (let x = 0; x < 360; x++) {
      const spike = L.peaks ? (1 - Math.abs(((x / scale + r * 0.37) % 1) * 2 - 1)) * amp * 2.6 : 0;
      const top = Math.floor(base - noise(x / scale, r, 86 + r) * amp * 2 - spike);
      for (let y = top; y < 360; y++) img.set(x, y, L.peaks && y - top < 6 + spike * 0.3 ? hex('#f4faff') : ramp(c, 0.95 - (y - top) / 40, x, y, 0.7));
    }
  });
  scenes[k](img);
  for (let y = 346; y < 640; y++) for (let x = 0; x < 360; x++) {
    const z = 60 / (y - 335);
    // Slabs in perspective in the throne room, open ground elsewhere.
    const slab = L.hall ? ((Math.abs((x - 180) * z * 0.55) % 14 < 0.6 || (900 / (y - 335)) % 6 < 0.35) ? -0.3 : 0) : (fbm((x * z) / 6, (y * z) / 3, 24) - 0.5) * 0.6;
    img.set(x, y, ramp(L.ground, 0.34 + (y - 346) / 560 + slab, x, y, 0.8));
  }
  if (k !== 'castle') for (let i = 0; i < 46; i++) { const y = 356 + Math.floor(hash(i, 1, 107) ** 1.4 * 270); L.speck(img, at(i, 2, 107, 0, 356), y, i); }
  for (const [cx, cy, rx, ry] of [[268, 400, 82, 15], [92, 512, 124, 26]]) {
    img.fill(img.mask().ell(cx, cy + 4, rx, ry), hex(L.shade));
    img.fill(img.mask().ell(cx, cy, rx, ry), (x, y) => ramp(L.dirt, 0.85 - Math.hypot((x - cx) / rx, (y - cy) / ry) * 0.45 + (noise(x / 5, y / 2, 28) - 0.5) * 0.3, x, y));
  }
  return img;
}
