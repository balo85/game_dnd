// Monsters of the deep biomes, 64x64, and the later forms of Malakor.
import { bayer, fbm, Img, pal, hex, ramp, noise, hash } from './lib.mjs';
import { malakor } from './figures.mjs';

const INK = hex('#140e1c');
const BONE = pal('5c5048 948470 ccbc98 f8f0d4');
const STEEL = pal('3a3e50 626a80 98a0b4 dce0ec');
const RUST = pal('3a2a28 6a4a40 98705c c8a084');
const FIRE = pal('8a1c14 d84420 f89030 ffe070 fffbd8');
const make = (fn) => { const i = new Img(64, 64); fn(i, () => i.mask()); return i.outline(INK); };
const eyes = (i, list, c) => { for (const [x, y, w = 3, h = 2] of list) { i.rect(x, y, w, h, hex(c)); i.set(x, y, hex('#ffffff')); } };

/** Skull seen from the front. */
function skull(i, m, x, y, s = 1, cols = BONE) {
  i.part(m().ell(x, y, 9 * s, 8.5 * s), cols); i.part(m().poly([[x - 5 * s, y + 5 * s], [x + 5 * s, y + 5 * s], [x + 4 * s, y + 12 * s], [x - 4 * s, y + 12 * s]]), cols);
  for (const d of [-3.6, 3.6]) i.fill(m().ell(x + d * s, y + 1 * s, 2.6 * s, 2.9 * s), INK);
  i.fill(m().poly([[x, y + 3 * s], [x + 2 * s, y + 6 * s], [x - 2 * s, y + 6 * s]]), INK);
  for (let d = -3; d <= 3; d += 2) i.rect(Math.round(x + d * s), Math.round(y + 8 * s), 1, Math.max(2, Math.round(3 * s)), INK);
}

export const fiends = {
  skeleton: () => make((i, m) => {
    for (const [a, b] of [[27, 23], [37, 42]]) { i.part(m().limb(a, 43, b, 51, 2.2, 1.6), BONE, { edge: false }); i.part(m().limb(b, 51, b, 59, 1.8, 1.6), BONE, { edge: false }); i.part(m().ell(b - 1, 60, 4.6, 2), BONE); }
    i.part(m().limb(32, 26, 32, 42, 1.8), BONE); for (const y of [28, 32, 36]) i.part(m().limb(24, y + 1, 40, y + 1, 1.5), BONE, { edge: false });
    i.part(m().spline([[24, 41], [40, 41], [37, 47], [27, 47]]), BONE);
    i.part(m().poly([[24, 44], [40, 44], [38, 54], [33, 48], [28, 55]]), pal('3a1420 6a2430 8c3c40'));
    i.part(m().limb(23, 27, 15, 35, 2.2, 1.7).limb(15, 35, 13, 42, 1.7), BONE, { edge: false });
    i.part(m().ell(11, 43, 9.5, 9.5), pal('4a2a14 7a4a24 ac7038 d8a060'), { tex: 0.3 }); i.part(m().ell(11, 43, 3.4), STEEL);
    i.part(m().limb(41, 27, 49, 33, 2.2, 1.7).limb(49, 33, 52, 28, 1.7), BONE, { edge: false });
    i.part(m().poly([[50, 25], [51, 6], [54, 2], [56, 7], [55, 25]]), STEEL); i.rect(47, 25, 12, 3, RUST[2]); i.rect(51, 28, 4, 5, RUST[1]);
    skull(i, m, 32, 13); eyes(i, [[27, 13, 2, 2], [35, 13, 2, 2]], '#60e0ff');
  }),
  zombie: () => make((i, m) => {
    const S = pal('2c3c2c 4c6444 76905c a4b880'), C = pal('2a2438 463c58 6a5c78 94849c');
    for (const [a, b] of [[26, 24], [38, 41]]) { i.part(m().limb(a, 44, b, 58, 5, 3.6), pal('28241e 4a4034 6e6048'), { tex: 0.3 }); i.part(m().ell(b - 2, 60, 5.4, 2.6), S); }
    i.part(m().spline([[21, 25], [43, 24], [45, 40], [42, 50], [22, 50], [19, 38]]), C, { tex: 0.35, scale: 3 });
    i.fill(m().poly([[28, 34], [38, 33], [36, 43], [29, 42]]), hex('#4a1420')); for (const y of [36, 39]) i.rect(29, y, 7, 1, BONE[2]);
    i.part(m().limb(22, 29, 8, 31, 5, 3.6), C, { tex: 0.3 }); i.part(m().limb(9, 31, 3, 31, 3.4, 2.8), S); for (const y of [28, 31, 34]) i.rect(0, y, 4, 1, S[3]);
    i.part(m().limb(42, 29, 20, 36, 5, 3.4), C, { tex: 0.3 }); i.part(m().limb(20, 36, 13, 38, 3.4, 2.8), S);
    i.part(m().spline([[24, 10], [32, 4], [42, 9], [42, 20], [36, 28], [27, 27], [22, 19]]), S, { tex: 0.3, scale: 3 });
    i.part(m().spline([[25, 9], [33, 3], [42, 8], [40, 11], [33, 9], [28, 13]]), pal('1c1820 34303c 4c4854'));
    eyes(i, [[26, 14, 4, 4], [35, 14, 3, 3]], '#f8f4a0'); i.rect(27, 16, 2, 2, INK); i.rect(36, 15, 1, 2, INK);
    i.rect(26, 22, 10, 3, hex('#3a1018')); i.rect(28, 22, 2, 2, BONE[3]); i.rect(33, 23, 2, 2, BONE[3]); i.line(38, 10, 40, 17, S[0]);
  }),
  giant_toad: () => make((i, m) => {
    const G = pal('24381c 46602c 74903c a8bc58 dce090'), B = pal('9c8450 ccb878 f0e4b0');
    for (const s of [-1, 1]) { i.part(m().spline([[32 + s * 12, 40], [32 + s * 27, 38], [32 + s * 29, 52], [32 + s * 16, 57]]), G, { tex: 0.5, scale: 2.4 }); i.part(m().ell(32 + s * 21, 58, 9, 3), G); }
    i.part(m().spline([[32, 20], [50, 26], [54, 44], [44, 58], [20, 58], [10, 44], [14, 26]]), G, { tex: 0.5, scale: 2.4 });
    i.part(m().spline([[32, 40], [45, 42], [44, 56], [20, 56], [19, 42]]), B, { tex: 0.1 });
    for (const s of [-1, 1]) { i.part(m().limb(32 + s * 13, 48, 32 + s * 15, 58, 3.6, 3), G); i.part(m().ell(32 + s * 16, 60, 6, 2.2), G); i.part(m().ell(32 + s * 12, 20, 7, 7), G); i.fill(m().ell(32 + s * 12, 19, 4.6), hex('#ffc030')); i.rect(32 + s * 12 - 3, 18, 6, 2, INK); }
    i.line(13, 35, 24, 39, INK, 2); i.line(24, 39, 40, 39, INK, 2); i.line(40, 39, 51, 35, INK, 2); i.rect(29, 31, 2, 1, INK); i.rect(34, 31, 2, 1, INK);
    for (const [x, y] of [[16, 45], [49, 47], [25, 27], [40, 28], [33, 24], [13, 50]]) i.part(m().ell(x, y, 2), pal('5c3c60 9c70a0 e0b0e0'), { edge: false });
    i.fill(m().ell(20, 42, 1.6, 2.6), hex('#a0f060'));
  }),
  ghoul: () => make((i, m) => {
    const S = pal('38304a 5c5470 8c8498 c0bcc4');
    i.part(m().limb(42, 42, 50, 50, 5, 4).limb(50, 50, 44, 59, 4, 3), S); i.part(m().ell(41, 60, 6, 2.4), S);
    i.part(m().spline([[22, 26], [38, 18], [52, 28], [50, 44], [38, 50], [26, 42]]), S, { tex: 0.35, scale: 3 });
    for (let n = 0; n < 5; n++) i.part(m().ell(32 + n * 4.4, 21 + (n - 1.4) ** 2 * 0.7, 2), S, { edge: false }); for (const y of [34, 38, 42]) i.line(36, y, 46, y - 3, S[0]);
    i.part(m().poly([[30, 42], [50, 40], [48, 52], [42, 47], [37, 53], [33, 47]]), RUST, { tex: 0.4 });
    i.part(m().limb(33, 44, 28, 52, 4.4, 3.4).limb(28, 52, 31, 59, 3.4, 2.6), S); i.part(m().ell(28, 60, 6, 2.4), S);
    i.part(m().limb(44, 28, 28, 40, 4, 3).limb(28, 40, 12, 42, 3, 2.4), S); i.part(m().limb(26, 28, 14, 38, 4.4, 3).limb(14, 38, 8, 52, 3, 2.4), S);
    for (const [x, y] of [[8, 53], [11, 42]]) for (const d of [-4, 0, 4]) i.part(m().limb(x, y, x - 4 + d * 0.6, y + 7 - Math.abs(d) * 0.3, 1.2, 0.5), BONE, { edge: false });
    i.part(m().poly([[30, 14], [42, 5], [33, 20]]), S); i.part(m().spline([[14, 10], [25, 7], [32, 15], [29, 26], [19, 32], [10, 24], [9, 15]]), S, { tex: 0.2 });
    i.fill(m().spline([[9, 20], [20, 21], [24, 19], [20, 30], [12, 28]]), hex('#4a0c1c')); for (const x of [10, 13, 16, 19]) { i.fill(m().poly([[x, 20], [x + 3, 20], [x + 1.5, 25]]), BONE[3]); i.fill(m().poly([[x + 1, 30], [x + 3, 30], [x + 2, 26]]), BONE[3]); }
    eyes(i, [[11, 14, 4, 3], [19, 14, 4, 3]], '#ff5040');
  }),
  specter: () => {
    const i = new Img(64, 64), m = () => i.mask(), G = pal('20386c 3c70a8 78c0e0 c8f4f8 ffffff');
    i.glow(32, 32, 32, pal('183060 60b0e0'), 0.5);
    i.part(m().spline([[32, 4], [45, 12], [47, 28], [52, 44], [46, 60], [42, 50], [36, 62], [31, 52], [24, 63], [21, 50], [13, 58], [15, 40], [18, 26], [20, 11]]), G, { tex: 0.35, scale: 4, bias: 0.1 });
    i.part(m().limb(20, 30, 7, 34, 4.4, 2.6), G); i.part(m().limb(46, 30, 57, 26, 4.4, 2.6), G);
    for (const [x, y, s] of [[7, 34, -1], [57, 26, 1]]) for (const d of [-4, 0, 4]) i.part(m().limb(x, y, x + s * 5, y + d + 3, 1.3, 0.5), G, { edge: false });
    i.fill(m().spline([[32, 9], [40, 15], [40, 26], [32, 32], [24, 26], [24, 15]]), hex('#14204c')); eyes(i, [[26, 17, 4, 3], [34, 17, 4, 3]], '#f0ffff'); i.fill(m().ell(32, 26, 2.4, 4), hex('#78c0e0'));
    for (const x of [24, 32, 40]) i.line(x, 38, x + (x - 32) * 0.5, 54, G[1]);
    for (let k = 3; k < i.d.length; k += 4) i.d[k] = Math.round(i.d[k] * 0.93);
    return i;
  },
  animated_bones: () => make((i, m) => {
    for (const [a, b, c, d, r] of [[8, 58, 26, 52, 2.4], [38, 54, 58, 59, 2.4], [20, 60, 44, 58, 2.2], [14, 46, 26, 38, 2], [50, 48, 40, 38, 2], [9, 30, 18, 22, 2], [55, 32, 47, 22, 2], [16, 12, 24, 7, 1.7], [47, 10, 41, 5, 1.7]]) { i.part(m().limb(a, b, c, d, r), BONE, { edge: false }); for (const [x, y] of [[a, b], [c, d]]) i.part(m().ell(x, y - r * 0.7, r * 1.2).ell(x + r, y + r * 0.7, r * 1.2), BONE, { edge: false }); }
    for (const [x, y, s] of [[32, 45, 1.3], [32, 37, 1.2], [32, 30, 1]]) for (const d of [-1, 1]) i.part(m().limb(x, y - 3, x + d * 10 * s, y, 1.8, 1.4).limb(x + d * 10 * s, y, x + d * 7 * s, y + 5, 1.4, 1), BONE, { edge: false });
    i.part(m().limb(32, 26, 32, 52, 2.4), BONE); skull(i, m, 32, 17, 1.05); eyes(i, [[27, 17, 3, 3], [35, 17, 3, 3]], '#c060ff');
    for (const [x, y] of [[6, 18], [58, 20], [12, 36], [54, 40], [30, 3]]) { i.rect(x, y, 2, 2, hex('#c060ff')); i.set(x, y, hex('#ffffff')); }
  }),
  giant_scorpion: () => make((i, m) => {
    const C = pal('3c1c18 6c3020 a8522c dc8844 fcc880');
    const tail = [[48, 42], [57, 34], [58, 23], [52, 13], [42, 8]]; tail.forEach(([x, y], n) => i.part(m().ell(x, y, 6 - n * 0.5, 5.6 - n * 0.4), C, { tex: 0.15 }));
    i.part(m().spline([[40, 4], [33, 4], [27, 12], [30, 14], [37, 12]]), C); i.part(m().poly([[31, 6], [23, 17], [33, 11]]), pal('4c7c20 90d040 e0ff90'));
    for (const [a, b, c] of [[24, 14, 58], [31, 24, 61], [39, 41, 61], [45, 55, 58]]) i.part(m().limb(a, 45, (a + b) / 2, 41, 2.4, 2).limb((a + b) / 2, 41, b, c, 2, 1), C, { edge: false });
    i.part(m().spline([[14, 42], [26, 34], [44, 35], [52, 44], [42, 53], [24, 54], [14, 50]]), C, { tex: 0.2 }); for (const x of [28, 35, 42]) i.line(x, 36, x + 2, 52, C[0]);
    for (const [x, y, s] of [[9, 26, 1], [9, 50, 0.9]]) { i.part(m().limb(18, 45, 14, y + (y > 40 ? 0 : 8), 3, 2.6), C); i.part(m().spline([[x + 7 * s, y + 2], [x + 5, y - 8 * s], [x - 4, y - 11 * s], [x - 1, y - 3], [x - 8 * s, y - 5], [x - 6, y + 4 * s], [x, y + 7 * s]]), C, { tex: 0.1 }); }
    eyes(i, [[16, 41, 3, 3], [21, 39, 3, 3]], '#ff4030'); i.rect(13, 48, 4, 2, C[0]);
  }),
  mummy: () => make((i, m) => {
    const W = pal('5c4c34 948058 ccb884 f4e8c0');
    const wrap = (mask, s) => { i.part(mask, W, { tex: 0.25, scale: 3 }); mask.each((x, y) => { if ((y * 2 + Math.round(Math.sin(x / 5 + s) * 3) + 64) % 9 < 1) i.set(x, y, W[0]); }); };
    for (const [a, b, s] of [[26, 23, 1], [38, 41, 4]]) { wrap(m().limb(a, 42, b, 58, 5.4, 4), s); wrap(m().ell(b - 2, 60, 6, 2.8), s); }
    wrap(m().limb(43, 26, 52, 36, 5, 4).limb(52, 36, 48, 46, 4, 3.4), 2);
    wrap(m().spline([[20, 22], [44, 22], [46, 34], [40, 48], [24, 48], [18, 34]]), 0); i.rect(22, 41, 21, 4, hex('#b88020')); i.part(m().ell(32, 43, 4), pal('184870 2890c8 78e0f8'));
    wrap(m().limb(21, 26, 11, 28, 5, 4).limb(11, 28, 4, 22, 3.6, 3), 5);
    wrap(m().spline([[24, 8], [32, 3], [41, 8], [42, 18], [36, 25], [28, 25], [23, 18]]), 3); i.fill(m().poly([[24, 11], [41, 12], [41, 17], [24, 16]]), hex('#1c1420')); eyes(i, [[27, 13, 3, 3], [35, 13, 3, 3]], '#50f0c0');
    for (const [x, y, l] of [[5, 26, 12], [46, 49, 9], [41, 22, 14]]) for (let n = 0; n < l; n++) i.rect(Math.round(x + Math.sin(n / 3) * 2), y + n, 2, 1, W[n % 4 === 0 ? 1 : 2]);
  }),
  yeti: () => make((i, m) => {
    const F = pal('6c84ac 9cb4d4 d0e0f0 ffffff'), S = pal('2c3c60 48608c 6c88b4');
    const fur = { tex: 0.6, scale: 2.4 };
    for (const x of [22, 43]) { i.part(m().limb(x, 44, x, 56, 8, 6.5), F, fur); i.part(m().ell(x - 2, 60, 8, 3), S); }
    i.part(m().spline([[14, 20], [32, 12], [51, 20], [53, 38], [44, 52], [20, 52], [11, 38]]), F, fur);
    i.part(m().ell(32, 38, 9, 10), S, { tex: 0.2 }); i.line(32, 31, 32, 45, S[0]);
    i.part(m().limb(14, 24, 8, 40, 7.5, 6), F, fur); i.part(m().ell(8, 47, 6, 5.4), S); for (const x of [3, 7, 11]) i.part(m().limb(x, 50, x - 1, 56, 1.4, 0.6), BONE, { edge: false });
    i.part(m().limb(50, 24, 57, 14, 7.5, 6), F, fur); i.part(m().ell(57, 8, 6, 5.4), S); for (const x of [52, 56, 60]) i.part(m().limb(x, 5, x, 0, 1.4, 0.6), BONE, { edge: false });
    i.part(m().spline([[21, 10], [32, 2], [43, 10], [44, 23], [32, 31], [20, 23]]), F, fur); i.part(m().spline([[25, 12], [32, 14], [39, 12], [40, 21], [32, 27], [24, 21]]), S);
    for (const s of [-1, 1]) i.part(m().spline([[32 + s * 10, 9], [32 + s * 18, 8], [32 + s * 19, 0], [32 + s * 14, 5]]), BONE);
    eyes(i, [[26, 14, 4, 3], [35, 14, 4, 3]], '#ffe040'); i.rect(27, 20, 11, 4, INK); for (const x of [28, 35]) i.fill(m().poly([[x, 24], [x + 2.4, 24], [x + 1.2, 18]]), BONE[3]);
  }),
  winter_wolf: () => make((i, m) => {
    const F = pal('5478b0 88acd8 c4dcf0 ffffff'), D = pal('405c94 6888bc 94b4dc'), fur = { tex: 0.5, scale: 2.2 };
    i.part(m().spline([[50, 30], [62, 20], [62, 6], [54, 13], [44, 24]]), F, fur);
    for (const [a, b] of [[24, 19], [52, 56]]) { i.part(m().limb(a, 42, b, 57, 5, 3), D); i.part(m().ell(b - 2, 60, 4.6, 2.4), D); }
    i.part(m().spline([[17, 24], [34, 18], [54, 24], [59, 37], [49, 47], [34, 45], [21, 49], [12, 37]]), F, fur);
    i.part(m().limb(30, 42, 28, 57, 5.4, 3.2), F); i.part(m().ell(26, 60, 5, 2.6), F); i.part(m().ell(50, 40, 8, 9), F, fur); i.part(m().limb(49, 45, 54, 51, 4.4, 3).limb(54, 51, 48, 58, 3, 2.6), F); i.part(m().ell(46, 60, 5, 2.6), F);
    for (const [x, h] of [[26, 13], [33, 11], [40, 10], [47, 8]]) i.part(m().poly([[x - 3, 25], [x + 3, 25 - h], [x + 5, 25]]), pal('3878b8 78c8f0 f0ffff'));
    i.part(m().poly([[15, 36], [23, 20], [35, 22], [34, 32], [38, 40], [29, 42], [27, 50], [19, 44], [15, 48]]), F, { tex: 0.6, scale: 2 });
    i.part(m().poly([[15, 18], [17, 3], [25, 16]]), F); i.part(m().poly([[23, 19], [30, 5], [32, 22]]), F);
    i.part(m().spline([[13, 17], [24, 14], [32, 22], [28, 34], [16, 34], [2, 32], [1, 27], [9, 23]]), F, { tex: 0.25 });
    i.fill(m().poly([[3, 32], [17, 32], [15, 39], [6, 38]]), hex('#28408c')); i.part(m().poly([[6, 38], [17, 35], [21, 36], [15, 42], [7, 41]]), D); for (const x of [4, 8, 12]) i.fill(m().poly([[x, 31], [x + 3, 31], [x + 1, 37]]), hex('#ffffff'));
    i.rect(0, 26, 4, 3, INK); eyes(i, [[13, 22, 6, 3]], '#40e8ff'); i.line(11, 20, 19, 22, F[0]);
    for (const [x, y] of [[2, 42], [6, 47], [1, 50]]) i.rect(x, y, 2, 2, hex('#d8ffff'));
  }),
  kobold: () => make((i, m) => {
    const S = pal('4c1c1c 88342c c05c40 ec9868'), L = pal('2c2c20 545034 807850 b0a878');
    i.part(m().spline([[40, 48], [54, 54], [61, 44], [57, 58], [44, 60], [36, 52]]), S);
    for (const [a, b] of [[27, 24], [37, 41]]) { i.part(m().limb(a, 46, b, 55, 4.4, 2.8), S); i.part(m().ell(b - 3, 59, 6, 2.6), S); }
    i.part(m().spline([[22, 32], [41, 31], [43, 46], [32, 52], [21, 46]]), L, { tex: 0.35, scale: 3 }); i.rect(22, 43, 20, 3, RUST[1]); i.rect(30, 42, 5, 5, hex('#e0b040'));
    i.part(m().limb(40, 35, 49, 41, 3.6, 2.8), S); i.part(m().limb(52, 46, 47, 14, 1.4), RUST); i.part(m().ell(47, 11, 5, 5.6), pal('d87820 ffc040 fff8c0')); i.rect(43, 4, 9, 2, RUST[1]); i.rect(43, 16, 9, 2, RUST[1]); i.part(m().ell(51, 41, 3.2), S);
    i.part(m().limb(23, 35, 13, 42, 3.6, 2.8), S); i.part(m().poly([[11, 40], [1, 33], [3, 38], [9, 44]]), STEEL); i.part(m().ell(12, 42, 3.2), S);
    for (const s of [-1, 1]) i.part(m().limb(31 + s * 6, 13, 31 + s * 11, 2, 2.4, 0.8), BONE); for (const s of [-1, 1]) i.part(m().poly([[31 + s * 9, 17], [31 + s * 20, 12], [31 + s * 10, 24]]), S);
    i.part(m().spline([[22, 14], [31, 9], [41, 14], [42, 22], [32, 26], [22, 24]]), S, { tex: 0.2 }); i.part(m().spline([[23, 21], [33, 21], [34, 29], [24, 34], [13, 31], [14, 26]]), S, { tex: 0.2 });
    eyes(i, [[24, 16, 4, 4], [34, 16, 4, 4]], '#ffe850'); i.rect(26, 16, 1, 4, INK); i.rect(36, 16, 1, 4, INK); i.set(15, 26, INK); i.set(18, 25, INK); i.line(15, 31, 31, 29, INK); for (const x of [17, 21, 25]) i.rect(x, 31, 1, 2, BONE[3]);
  }),
  gray_ooze: () => {
    const i = new Img(64, 64), m = () => i.mask(), G = pal('2c3440 4c5c68 7c909c b4c8cc f0ffff');
    i.part(m().spline([[6, 58], [8, 44], [18, 36], [19, 20], [28, 13], [37, 18], [40, 32], [52, 38], [58, 50], [59, 60], [30, 62]]), G, { tex: 0.35, scale: 5 });
    i.part(m().limb(15, 40, 6, 26, 5, 3.4).ell(5, 22, 4.4), G, { tex: 0.2 }); i.part(m().limb(47, 40, 56, 28, 4.4, 3).ell(57, 25, 4), G, { tex: 0.2 });
    for (const [x, y, r] of [[29, 26, 5], [22, 45, 3.6], [44, 49, 4.4], [32, 40, 2.6], [14, 53, 2.4]]) { i.fill(m().ell(x, y, r), G[1]); i.fill(m().ell(x, y, r - 1), hex('#c8f070')); i.fill(m().ell(x - r * 0.3, y - r * 0.3, r * 0.35), hex('#ffffff')); }
    i.fill(m().ell(29, 26, 1.8, 3), INK); i.part(m().limb(30, 52, 40, 55, 1.6), BONE, { edge: false }); i.part(m().poly([[20, 57], [27, 50], [29, 52], [23, 59]]), STEEL);
    for (const [x, y, w] of [[24, 17, 5], [12, 42, 4], [47, 41, 5]]) i.rect(x, y, w, 2, G[4]);
    return i.outline(INK);
  },
  cave_troll: () => make((i, m) => {
    const S = pal('1c3834 346050 54886c 84b888'), H = pal('241c2c 40304c 604868');
    for (const [a, b] of [[24, 21], [41, 45]]) { i.part(m().limb(a, 44, b, 56, 6.6, 5), S); i.part(m().ell(b - 2, 60, 8, 3), S); }
    i.part(m().spline([[14, 20], [33, 13], [51, 21], [50, 40], [42, 50], [22, 50], [15, 38]]), S, { tex: 0.35, scale: 3 }); i.part(m().ell(32, 38, 9, 9), pal('54886c 84b888 b8d8a8'), { edge: false });
    i.part(m().poly([[19, 44], [47, 43], [45, 55], [38, 50], [32, 57], [26, 50], [21, 54]]), RUST, { tex: 0.4 });
    i.part(m().limb(50, 24, 57, 37, 6.4, 5).limb(57, 37, 53, 48, 5, 4), S); i.part(m().ell(52, 51, 5), S); for (const x of [48, 52, 56]) i.part(m().limb(x, 54, x - 1, 59, 1.3, 0.5), BONE, { edge: false });
    i.part(m().limb(15, 24, 8, 34, 6.4, 5).limb(8, 34, 12, 40, 5, 4), S); i.part(m().limb(13, 46, 5, 6, 2, 5), pal('3a2414 64401f 946434 c09058'), { tex: 0.4 }); for (const [x, y] of [[1, 8], [10, 6], [3, 16], [11, 15]]) i.part(m().ell(x, y, 1.8), STEEL, { edge: false }); i.part(m().ell(12, 41, 4.8), S);
    i.part(m().spline([[21, 10], [32, 3], [43, 9], [41, 20], [32, 25], [22, 21]]), S, { tex: 0.2 }); i.part(m().spline([[23, 7], [32, 0], [43, 6], [47, 18], [41, 11], [32, 7], [25, 12], [20, 18]]), H, { tex: 0.5, scale: 2 });
    for (const s of [-1, 1]) i.part(m().poly([[32 + s * 9, 12], [32 + s * 18, 7], [32 + s * 10, 18]]), S); i.part(m().spline([[31, 11], [35, 20], [29, 22], [27, 18]]), S);
    eyes(i, [[24, 12, 4, 3], [36, 12, 4, 3]], '#ffb030'); i.rect(26, 23, 13, 2, INK); for (const x of [26, 36]) i.fill(m().poly([[x, 24], [x + 3, 24], [x + 1.5, 17]]), BONE[3]);
  }),
  fire_elemental: () => {
    const i = new Img(64, 64), m = () => i.mask();
    const body = m().spline([[18, 60], [12, 46], [18, 32], [15, 18], [22, 24], [24, 8], [30, 15], [35, 1], [39, 15], [46, 9], [45, 24], [51, 20], [47, 34], [53, 46], [46, 60]]).limb(18, 34, 5, 28, 6, 4).limb(5, 28, 4, 12, 4, 0.8).limb(47, 34, 58, 30, 6, 4).limb(58, 30, 60, 13, 4, 0.8);
    i.fill(body, (x, y) => ramp(FIRE, 0.95 - Math.hypot((x - 32) / 27, (y - 38) / 34) * 0.95 + (noise(x / 4, y / 7, 5) - 0.5) * 0.5, x, y, 0.6));
    for (const s of [-1, 1]) i.fill(m().poly([[32 + s * 3, 29], [32 + s * 12, 24], [32 + s * 10, 32]]), hex('#6a1010')); i.rect(24, 28, 3, 2, hex('#ffffff')); i.rect(37, 28, 3, 2, hex('#ffffff'));
    i.fill(m().spline([[24, 38], [32, 41], [40, 38], [37, 47], [27, 47]]), hex('#6a1010')); for (const x of [27, 32, 36]) i.fill(m().poly([[x, 39], [x + 3, 39], [x + 1.5, 44]]), FIRE[3]);
    for (let n = 0; n < 9; n++) i.rect(Math.floor(hash(n, 1) * 60), Math.floor(hash(n, 2) * 22), 2, 2, FIRE[2 + (n % 2)]);
    return i.outline(hex('#5a1010'));
  },
  hell_hound: () => make((i, m) => {
    const F = pal('1c1018 3c2028 643438 94504c'), D = pal('140c14 2c1820 482830'), fur = { tex: 0.4, scale: 2.4 };
    i.part(m().spline([[50, 32], [60, 26], [63, 12], [56, 18], [46, 27]]), F); i.part(m().spline([[60, 18], [58, 9], [63, 1], [63, 14]]), FIRE, { edge: false });
    for (const [a, b] of [[24, 20], [52, 56]]) { i.part(m().limb(a, 42, b, 57, 4.6, 2.8), D); i.part(m().ell(b - 2, 60, 4.6, 2.4), D); }
    i.part(m().spline([[17, 27], [34, 23], [53, 27], [57, 38], [48, 46], [34, 44], [21, 48], [13, 38]]), F, fur);
    for (const [x, h] of [[24, 14], [30, 17], [36, 13], [42, 15], [48, 11]]) i.part(m().poly([[x - 4, 29], [x + 2, 28 - h], [x + 5, 29]]), FIRE, { edge: false });
    i.part(m().limb(30, 42, 28, 57, 5, 3), F); i.part(m().ell(26, 60, 5, 2.6), F); i.part(m().ell(49, 40, 7, 8), F, fur); i.part(m().limb(48, 44, 53, 51, 4, 3).limb(53, 51, 47, 58, 3, 2.4), F); i.part(m().ell(45, 60, 5, 2.6), F);
    for (const pts of [[[36, 32], [39, 38], [36, 43]], [[45, 34], [49, 39], [47, 44]], [[24, 36], [27, 42]]]) pts.slice(1).forEach((p, n) => i.line(...pts[n], ...p, FIRE[2]));
    for (const [a, b, c] of [[20, 19, 27], [27, 32, 24]]) i.part(m().limb(a, 18, b, 8, 2.6, 2).limb(b, 8, c, 2, 2, 0.7), BONE);
    i.part(m().spline([[13, 20], [24, 16], [32, 24], [28, 35], [16, 35], [2, 33], [1, 28], [9, 25]]), F, { tex: 0.25 });
    i.fill(m().poly([[3, 33], [18, 33], [15, 41], [5, 40]]), FIRE[2]); i.fill(m().poly([[6, 35], [15, 34], [13, 39], [7, 38]]), FIRE[4]); i.part(m().poly([[5, 40], [17, 36], [22, 37], [15, 44], [6, 43]]), D); for (const x of [4, 8, 12]) i.fill(m().poly([[x, 32], [x + 3, 32], [x + 1, 38]]), BONE[3]);
    i.part(m().spline([[3, 42], [8, 46], [6, 55], [2, 49]]), FIRE, { edge: false }); i.rect(1, 27, 3, 2, INK); eyes(i, [[13, 24, 6, 3]], '#ffd840');
  }),
  cult_fanatic: () => make((i, m) => {
    const R = pal('24081c 4c1430 80243c b44850'), S = pal('7a4a44 b07c6c e0b89c');
    i.part(m().spline([[20, 28], [44, 28], [47, 46], [52, 61], [12, 61], [17, 46]]), R, { tex: 0.3, scale: 4 }); for (const x of [23, 32, 41]) i.line(x, 44, x + (x - 32) * 0.5, 60, R[0]);
    i.rect(29, 32, 7, 29, (x, y) => ramp(pal('8a5a18 d8a83a fff0a0'), 0.6 - (x - 29) / 14, x, y)); i.fill(m().ell(32, 44, 2.6), hex('#4c1430')); i.rect(18, 42, 29, 3, R[0]);
    i.part(m().limb(22, 32, 12, 38, 6, 5), R, { tex: 0.2 }); i.part(m().ell(9, 38, 3.4), S); i.part(m().poly([[7, 35], [4, 20], [8, 12], [7, 20], [12, 35]]), STEEL); i.rect(4, 34, 11, 2, hex('#d8a83a'));
    i.part(m().limb(42, 32, 53, 32, 6, 5), R, { tex: 0.2 }); i.part(m().ell(56, 30, 3.4), S); i.part(m().spline([[50, 26], [51, 17], [54, 19], [56, 7], [59, 16], [62, 15], [61, 26], [56, 29]]), pal('4a10a0 9c40e0 e898ff fff0ff'), { edge: false });
    i.part(m().spline([[32, 2], [42, 10], [46, 24], [40, 33], [24, 33], [18, 24], [22, 10]]), R, { tex: 0.25 }); i.fill(m().spline([[32, 9], [39, 16], [38, 27], [32, 31], [26, 27], [25, 16]]), INK);
    i.part(m().spline([[32, 13], [37, 18], [36, 27], [32, 30], [28, 27], [27, 18]]), BONE); for (const x of [28, 34]) { i.rect(x, 19, 3, 3, INK); i.set(x + 1, 20, hex('#ff50f0')); } i.rect(30, 26, 5, 1, INK); i.line(32, 13, 32, 17, hex('#b44850'));
  }),
  animated_armor: () => make((i, m) => {
    const A = pal('282c44 4c5474 8490ac c8d0e0 ffffff'), P = pal('6a1c9c b048e0 f0a0ff');
    i.part(m().poly([[20, 24], [44, 24], [52, 58], [44, 54], [38, 60], [30, 55], [22, 60], [13, 57]]), pal('4a0e20 701830 982440'), { tex: 0.3 });
    for (const [a, b] of [[26, 24], [38, 40]]) { i.part(m().limb(a, 42, b, 56, 5, 4), A, { tex: 0.06 }); i.part(m().ell(b, 49, 4.6, 3.4), A); i.part(m().ell(b - 2, 60, 6.6, 3), A); }
    i.part(m().spline([[21, 22], [43, 22], [44, 34], [38, 45], [26, 45], [20, 34]]), A, { tex: 0.06 }); i.line(32, 24, 32, 43, A[1]); i.part(m().poly([[25, 41], [39, 41], [43, 50], [35, 47], [32, 51], [29, 47], [21, 50]]), A); i.part(m().ell(32, 32, 3.6), P);
    for (const s of [-1, 1]) i.part(m().spline([[32 + s * 9, 20], [32 + s * 18, 18], [32 + s * 21, 27], [32 + s * 11, 30]]), A, { tex: 0.06 });
    i.part(m().limb(50, 28, 53, 38, 4.4, 3.6), A); i.part(m().ell(53, 42, 4.6), A);
    i.part(m().limb(14, 28, 10, 37, 4.4, 3.6), A); i.part(m().poly([[7, 38], [5, 6], [9, 0], [13, 6], [12, 38]]), pal('383c58 6c7494 a8b4cc f0f4ff')); i.rect(2, 36, 15, 3, hex('#d8a83a')); i.part(m().ell(10, 41, 4.4), A);
    i.part(m().spline([[24, 8], [32, 4], [40, 8], [41, 19], [32, 24], [23, 19]]), A, { tex: 0.06 }); i.fill(m().poly([[24, 12], [40, 12], [39, 16], [25, 16]]), INK); eyes(i, [[27, 13, 3, 2], [35, 13, 3, 2]], '#f080ff'); for (const x of [29, 32, 35]) i.rect(x, 18, 1, 4, INK);
    i.part(m().spline([[31, 5], [34, 0], [46, 2], [50, 13], [42, 7]]), pal('701830 b03048 e87078'), { tex: 0.4, scale: 2 });
  }),
};

/** Second form: the bones of the hall rise around the wizard. */
export function malakorBones() {
  const img = new Img(150, 176), m = () => img.mask();
  for (const s of [-1, 1]) for (let n = 0; n < 5; n++) img.part(m().limb(75 + s * 26, 74 + n * 7, 75 + s * (56 + (n % 2) * 10), 24 + n * 21, 4, 2.4).limb(75 + s * (56 + (n % 2) * 10), 24 + n * 21, 75 + s * (68 - n * 2), 8 + n * 23, 2.4, 0.8), BONE, { tex: 0.2 });
  img.blit(malakor(), 0, 0);
  for (let n = 0; n < 5; n++) for (const s of [-1, 1]) img.part(m().limb(75, 70 + n * 8, 75 + s * (24 - n * 2), 66 + n * 9, 2.6, 2.2).limb(75 + s * (24 - n * 2), 66 + n * 9, 75 + s * (19 - n * 2), 76 + n * 9, 2.2, 1), BONE, { edge: false });
  for (const [x, y, s] of [[39, 58, 1], [111, 58, 1], [75, 116, 0.95]]) skull(img, m, x, y, s);
  for (const [x, y] of [[34, 57], [41, 57], [106, 57], [113, 57], [70, 116], [77, 116]]) img.rect(x, y, 3, 3, hex('#c060ff'));
  return img.outline(INK);
}

/** Last form: the wizard drinks the light of the relic. */
export function malakorHeart() {
  const img = new Img(150, 176), m = () => img.mask();
  img.glow(75, 90, 86, pal('5a1008 d84420 ffc050'), 0.75);
  for (let n = 0; n < 13; n++) { const x = 16 + n * 10, h = 40 + hash(n, 3) * 60; img.fill(m().spline([[x - 9, 172], [x - 5, 172 - h * 0.6], [x + (n % 2 ? 6 : -6), 172 - h], [x + 7, 172 - h * 0.5], [x + 9, 172]]), (px, py) => ramp(FIRE, 0.9 - (172 - py) / h * 0.7 + (noise(px / 4, py / 6, 2) - 0.5) * 0.3, px, py)); }
  img.blit(malakor(true).grade([1.15, 0.72, 0.62], [34, 6, 0]), 0, 0);
  for (const pts of [[[60, 70], [66, 88], [58, 112], [64, 140]], [[90, 68], [84, 92], [94, 118], [88, 150]], [[75, 108], [72, 130], [79, 160]]]) pts.slice(1).forEach((p, i) => img.line(...pts[i], ...p, FIRE[3], 2));
  img.glow(75, 84, 26, FIRE, 1); img.part(m().poly([[75, 100], [61, 84], [62, 74], [69, 71], [75, 77], [81, 71], [88, 74], [89, 84]]), pal('a81c28 e85038 ffb050 fff8d0')); img.fill(m().ell(70, 78, 3), hex('#ffffff'));
  return img;
}

/** Death, scythe in hand, under a pale moon. */
export function death() {
  const i = new Img(256, 160), m = () => i.mask(), CLOAK = pal('08060e 14101e 262038 40385c'), BONE = pal('6c6458 a8a090 dcd8c4 fffcec'), WOODEN = pal('2c1c14 543820 80603c'), IRON = pal('3a4458 7080a0 b8c8dc f8fcff');
  i.rect(0, 0, 256, 160, (x, y) => ramp(pal('0a0818 141030 262050 40386c'), 0.9 - y / 170 + (fbm(x / 30, y / 12, 4) - 0.5) * 0.3, x, y));
  for (let k = 0; k < 46; k++) i.set((k * 73) % 256, (k * 37) % 90, hex(k % 3 ? '#8c88c0' : '#f0f0ff'));
  i.glow(196, 42, 62, pal('343070 7470b0 d0d0f0'), 0.6); i.fill(m().ell(196, 42, 25), (x, y) => ramp(pal('a8a8c8 d8d8e8 fafaff'), 0.9 - fbm(x / 7, y / 7, 2) * 0.6, x, y));
  // Hills and tombstones.
  i.fill(m().spline([[-20, 170], [0, 132], [60, 122], [128, 134], [200, 120], [270, 134], [280, 170]]), (x, y) => ramp(pal('0c0a16 1a1628 2a243c'), 0.7 - (y - 120) / 60, x, y));
  for (const [x, y, w] of [[30, 126, 9], [62, 132, 7], [206, 126, 9], [236, 134, 8]]) { i.part(m().ell(x, y - 12, w, w).poly([[x - w, y - 12], [x + w, y - 12], [x + w, y + 8], [x - w, y + 8]]), pal('242236 3c3a54 5c5a78'), { tex: 0.3 }); i.rect(x - 1, y - 14, 2, 9, hex('#14121e')); i.rect(x - 4, y - 11, 8, 2, hex('#14121e')); }
  // Scythe behind the figure.
  i.part(m().limb(86, 156, 98, 14, 2.4), WOODEN, { tex: 0.2 });
  i.part(m().spline([[97, 14], [76, 9], [52, 18], [34, 42], [52, 30], [74, 23], [97, 25]]), IRON, { tex: 0.05 });
  // Cloak and hood.
  i.part(m().spline([[128, 24], [150, 34], [160, 66], [170, 110], [180, 158], [152, 154], [128, 160], [104, 154], [76, 158], [86, 110], [96, 66], [106, 34]]), CLOAK, { tex: 0.35, scale: 7 });
  for (const [a, b] of [[112, 100], [128, 128], [146, 158]]) i.line(a, 90, b, 154, CLOAK[0], 2);
  i.part(m().limb(108, 70, 92, 92, 10, 8), CLOAK, { tex: 0.2 }); i.part(m().limb(148, 70, 160, 96, 10, 8), CLOAK, { tex: 0.2 });
  i.part(m().spline([[128, 10], [150, 22], [153, 48], [142, 66], [128, 70], [114, 66], [103, 48], [106, 22]]), CLOAK, { tex: 0.2 });
  i.fill(m().ell(128, 44, 17, 21), CLOAK[0]);
  // Skull.
  i.part(m().ell(128, 40, 12.5, 13).poly([[120, 48], [136, 48], [134, 60], [122, 60]]), BONE, { tex: 0.08 });
  for (const x of [122.5, 133.5]) { i.fill(m().ell(x, 41, 3.8, 4.4), hex('#0a0610')); i.fill(m().ell(x, 41.5, 1.3), hex('#70e0ff')); }
  i.fill(m().poly([[128, 46], [130, 51], [126, 51]]), hex('#0a0610')); for (const x of [123, 126, 129, 132]) i.rect(x, 54, 1, 5, BONE[0]);
  // One hand holds the scythe, the other asks for the toll.
  for (const y of [88, 92, 96]) i.part(m().limb(87, y, 96, y - 1, 1.7), BONE);
  i.part(m().ell(165, 101, 5, 4), BONE); for (const [x, y] of [[176, 97], [178, 101], [176, 105]]) i.part(m().limb(167, 101, x, y, 1.4), BONE);
  i.fill(m().spline([[-10, 170], [20, 150], [80, 153], [130, 148], [190, 154], [240, 148], [270, 170]]), (x, y) => (bayer(x, y) < 0.55 ? hex('#6c6898') : null));
  return i;
}
