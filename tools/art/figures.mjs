// Characters and monsters drawn as shaded parts.
import { Img, pal, hex, ramp, noise } from './lib.mjs';

const INK = hex('#140e1c');
const ROBE = pal('140c1e 241632 3a244c 563868 7a5488');
const IRON = pal('1c1a26 34323f 565464 84828e b8b6bc');
const ASH = pal('4a4450 746c74 a09a9c cac4c0');
const EMBER = pal('c8341c f8802a ffd860 fffbd0');

export function malakor(reach = false) {
  const img = new Img(150, 176);
  const tatter = Array.from({ length: 13 }, (_, i) => [124 - i * 8.2, i % 2 ? 160 : 173 - (i % 3) * 3]);
  img.part(img.mask().poly([[62, 46], [88, 46], [108, 74], [120, 120], ...tatter, [28, 120], [42, 74]]), pal('0e0814 1a0f26 2c1a3c 442852'), { tex: 0.3, scale: 7 });
  img.part(img.mask().spline([[58, 60], [92, 60], [98, 100], [106, 168], [75, 172], [44, 168], [52, 100]]), ROBE, { tex: 0.35, scale: 5 });
  for (const fx of [62, 75, 88]) img.fill(img.mask().limb(75 + (fx - 75) * 0.5, 104, fx + (fx - 75) * 0.5, 168, 1), ROBE[0]);
  img.part(img.mask().spline([[56, 58], [94, 58], [90, 84], [82, 100], [68, 100], [60, 84]]), IRON, { tex: 0.25 });
  img.line(75, 62, 75, 98, IRON[0], 1); img.line(62, 78, 88, 78, IRON[1], 1); img.line(65, 88, 85, 88, IRON[1], 1);
  img.part(img.mask().poly([[60, 99], [90, 99], [92, 107], [58, 107]]), pal('4a2e14 8a5a20 c8923a'));
  img.part(img.mask().ell(75, 103, 5), EMBER);
  // Staff arm (viewer's left).
  img.part(img.mask().limb(27, 34, 31, 172, 2), pal('2a1a16 4a3026 6e4a36'), { tex: 0.5 });
  for (const [a, b, c, d] of [[27, 34, 16, 22], [16, 22, 20, 8], [27, 34, 38, 22], [38, 22, 34, 8]]) img.part(img.mask().limb(a, b, c, d, 2.4, 1.2), IRON);
  img.fill(img.mask().poly([[27, 6], [34, 17], [27, 30], [20, 17]]), (x, y) => ramp(EMBER, 1 - Math.hypot(x - 25, y - 14) / 15, x, y));
  img.part(img.mask().limb(56, 64, 42, 88, 10, 8), ROBE, { tex: 0.3 });
  img.part(img.mask().limb(42, 88, 32, 84, 8, 5), ROBE);
  img.part(img.mask().ell(30, 83, 5.5, 5), ASH);
  if (reach) {
    img.part(img.mask().limb(94, 64, 114, 66, 10, 8), ROBE, { tex: 0.3 });
    img.part(img.mask().poly([[108, 58], [130, 58], [132, 70], [122, 92], [114, 78], [106, 82]]), ROBE, { tex: 0.3 });
    img.part(img.mask().ell(134, 63, 5, 4.5), ASH);
    for (const [ex, ey] of [[146, 55], [148, 61], [147, 67], [141, 73]]) img.part(img.mask().limb(135, 63, ex, ey, 1.7, 0.8), ASH, { edge: false });
  } else {
    img.part(img.mask().limb(94, 64, 110, 88, 10, 8), ROBE, { tex: 0.3 });
    img.part(img.mask().limb(110, 88, 118, 76, 8, 5), ROBE);
    img.part(img.mask().ell(120, 72, 5), ASH);
    for (const [ex, ey] of [[113, 62], [118, 59], [124, 59], [129, 64]]) img.part(img.mask().limb(120, 71, ex, ey, 1.7, 0.9), ASH, { edge: false });
  }
  for (const s of [-1, 1]) {
    img.part(img.mask().spline([[75 + s * 12, 56], [75 + s * 26, 48], [75 + s * 38, 56], [75 + s * 34, 68], [75 + s * 18, 68]]), IRON, { tex: 0.2 });
    img.part(img.mask().poly([[75 + s * 24, 51], [75 + s * 34, 32], [75 + s * 32, 53]]), IRON);
    img.part(img.mask().poly([[75 + s * 32, 55], [75 + s * 46, 42], [75 + s * 37, 62]]), IRON);
  }
  // Hood, mask and horns.
  img.part(img.mask().spline([[75, 16], [90, 26], [94, 44], [88, 60], [75, 66], [62, 60], [56, 44], [60, 26]]), ROBE, { tex: 0.25 });
  img.fill(img.mask().spline([[75, 26], [86, 34], [86, 50], [75, 62], [64, 50], [64, 34]]), hex('#08040e'));
  img.part(img.mask().spline([[75, 31], [84, 37], [83, 48], [78, 60], [72, 60], [67, 48], [66, 37]]), ASH, { tex: 0.15 });
  img.fill(img.mask().poly([[66, 41], [73, 45], [72, 49], [66, 46]]), hex('#08040e')); img.fill(img.mask().poly([[84, 41], [77, 45], [78, 49], [84, 46]]), hex('#08040e'));
  img.rect(68, 44, 4, 2, EMBER[2]); img.rect(79, 44, 4, 2, EMBER[2]); img.rect(69, 44, 2, 1, EMBER[3]); img.rect(80, 44, 2, 1, EMBER[3]);
  for (let x = 71; x < 80; x += 2) img.rect(x, 54, 1, 4, INK);
  for (const s of [-1, 1]) img.part(img.mask().spline([[75 + s * 12, 30], [75 + s * 22, 24], [75 + s * 26, 10], [75 + s * 22, 0], [75 + s * 32, 12], [75 + s * 29, 28], [75 + s * 16, 38]]), pal('2a2420 54483e 8a7a66 c4b496'), { tex: 0.3 });
  img.outline(INK);
  return img.rim(hex('#c868f0'), 1, 0, 0.75);
}

export function goblin() {
  const img = new Img(64, 64);
  const G = pal('1e3a1c 35602a 568c38 82b44a b4d66c'), L = pal('3a2214 5e3a20 8a5a30 b4804a');
  img.part(img.mask().limb(25, 46, 22, 56, 4, 3.5), G); img.part(img.mask().limb(37, 46, 41, 56, 4, 3.5), G);
  img.part(img.mask().ell(20, 59, 6, 3), G); img.part(img.mask().ell(43, 59, 6, 3), G);
  img.part(img.mask().limb(20, 34, 12, 44, 4, 3), G); img.part(img.mask().ell(11, 46, 3.5), G);
  img.part(img.mask().spline([[21, 30], [42, 30], [43, 44], [32, 50], [20, 44]]), L, { tex: 0.35, scale: 3 });
  img.line(22, 32, 40, 46, L[0], 2);
  img.part(img.mask().poly([[21, 44], [42, 44], [40, 54], [35, 49], [31, 55], [27, 49], [23, 53]]), pal('4a1c1c 7a2e28 a84a38'));
  img.rect(29, 43, 5, 4, hex('#d8a83a'));
  img.part(img.mask().limb(42, 34, 50, 40, 4, 3), G);
  img.part(img.mask().poly([[50, 38], [53, 16], [57, 13], [57, 38]]), pal('5a5a68 9a9aa8 dcdce4')); img.rect(54, 24, 2, 3, hex('#a8562c'));
  img.rect(48, 37, 12, 3, L[1]); img.rect(52, 40, 4, 5, L[2]); img.part(img.mask().ell(53, 42, 3.5), G);
  img.part(img.mask().spline([[20, 18], [2, 9], [6, 20], [18, 28]]), G); img.part(img.mask().spline([[42, 18], [61, 9], [57, 20], [44, 28]]), G);
  img.fill(img.mask().poly([[17, 20], [7, 13], [9, 19], [17, 25]]), hex('#b85a5a')); img.fill(img.mask().poly([[45, 20], [56, 13], [53, 19], [45, 25]]), hex('#8a3c44'));
  img.part(img.mask().spline([[31, 6], [43, 12], [44, 23], [37, 32], [31, 34], [25, 32], [18, 23], [19, 12]]), G, { tex: 0.2 });
  for (const x of [22, 34]) { img.rect(x, 18, 7, 5, hex('#fff08a')); img.rect(x + (x < 30 ? 3 : 2), 19, 2, 4, INK); }
  img.line(20, 15, 29, 18, G[0], 2); img.line(42, 15, 33, 18, G[0], 2);
  img.part(img.mask().spline([[31, 19], [34, 25], [31, 28], [28, 25]]), G);
  img.rect(24, 28, 15, 3, hex('#4a1018')); for (const x of [25, 29, 33, 37]) img.rect(x, x % 4 === 1 ? 27 : 28, 1, 3, hex('#fff8dc'));
  return img.outline(INK);
}

export function wolf() {
  const img = new Img(64, 64);
  const F = pal('22242e 3c404c 5e6470 8c929a c4c6c4'), D = pal('181a22 2c2f3a 464b56');
  img.part(img.mask().spline([[52, 34], [62, 24], [63, 14], [58, 22], [48, 28]]), F, { tex: 0.5, scale: 2 });
  for (const [a, b] of [[25, 21], [50, 54]]) { img.part(img.mask().limb(a, 42, b, 56, 4, 2.4), D); img.part(img.mask().ell(b - 2, 58, 4, 2.4), D); }
  img.part(img.mask().spline([[18, 28], [34, 24], [52, 28], [56, 38], [48, 46], [34, 44], [22, 48], [14, 38]]), F, { tex: 0.5, scale: 2.4 });
  img.part(img.mask().ell(49, 40, 7, 8), F, { tex: 0.4 });
  img.part(img.mask().limb(30, 42, 29, 56, 4.4, 2.6), F); img.part(img.mask().ell(27, 59, 4.4, 2.6), F);
  img.part(img.mask().limb(47, 44, 52, 50, 4, 3), F); img.part(img.mask().limb(52, 50, 47, 57, 3, 2.4), F); img.part(img.mask().ell(45, 59, 4.4, 2.6), F);
  img.part(img.mask().poly([[16, 34], [24, 22], [34, 24], [32, 32], [36, 38], [28, 40], [28, 46], [20, 42], [16, 46]]), F, { tex: 0.6, scale: 2 });
  img.part(img.mask().poly([[17, 20], [18, 7], [25, 18]]), F); img.part(img.mask().poly([[23, 21], [28, 9], [31, 23]]), F);
  img.part(img.mask().spline([[14, 19], [24, 16], [31, 24], [27, 34], [16, 34], [3, 33], [2, 28], [10, 25]]), F, { tex: 0.25 });
  img.fill(img.mask().poly([[4, 32], [17, 32], [15, 38], [6, 37]]), hex('#6a1c24'));
  img.part(img.mask().poly([[6, 37], [16, 35], [20, 36], [15, 41], [7, 40]]), D);
  for (const x of [5, 9, 13]) img.fill(img.mask().poly([[x, 31], [x + 3, 31], [x + 1, 36]]), hex('#fff8e4'));
  for (const x of [8, 12]) img.rect(x, 35, 1, 3, hex('#fff8e4'));
  img.rect(1, 27, 4, 3, INK); img.rect(14, 24, 5, 3, hex('#ffd030')); img.rect(15, 25, 2, 2, INK); img.line(12, 22, 19, 24, F[0], 1);
  return img.outline(INK);
}

export function rat() {
  const img = new Img(64, 64);
  const F = pal('2e1e1c 4e342c 755040 9c7258 c49c7c'), P = pal('7a3a42 b0646a dc9a98');
  img.part(img.mask().limb(50, 48, 60, 52, 2.6, 2).limb(60, 52, 60, 40, 2, 1.6).limb(60, 40, 54, 32, 1.6, 0.8), P);
  img.part(img.mask().spline([[20, 34], [34, 24], [50, 28], [57, 44], [50, 56], [30, 56], [18, 48]]), F, { tex: 0.55, scale: 2.2 });
  img.part(img.mask().ell(46, 47, 9, 9), F, { tex: 0.4, scale: 2.2 });
  img.part(img.mask().ell(44, 58, 7, 2.6), P); img.part(img.mask().limb(25, 48, 22, 56, 3.4, 2.4), F); img.part(img.mask().ell(20, 58, 5, 2.4), P);
  img.part(img.mask().spline([[25, 26], [30, 36], [26, 46], [14, 48], [3, 45], [2, 41], [12, 32]]), F, { tex: 0.35, scale: 2.4 });
  img.part(img.mask().ell(26, 24, 6.4, 7), F); img.part(img.mask().ell(26, 25, 3.8, 4.6), P);
  img.part(img.mask().ell(15, 28, 4, 5), F); img.fill(img.mask().ell(15, 29, 2, 3), P[1]);
  img.rect(12, 36, 4, 4, hex('#ff4a30')); img.rect(13, 36, 2, 2, hex('#ffd0a0')); img.rect(1, 41, 4, 3, P[1]);
  img.rect(5, 46, 2, 5, hex('#fff4c8')); img.rect(8, 46, 2, 4, hex('#fff4c8'));
  for (const d of [-3, 0, 3]) img.line(8, 43, 0, 47 + d, hex('#c8b8a8'), 1);
  return img.outline(INK);
}

/** The commoner hero seen from behind, pitchfork in hand. */
export function villagerBack() {
  const img = new Img(76, 104);
  const S = pal('7a4a34 b07850 dca878 f8d4a0'), T = pal('28442c 3e6a3c 5e9250 8ab86a'), V = pal('4a2c1a 704626 9c6a3a c89454'), P = pal('26283c 3c4058 5a607a'), HR = pal('2e1a10 54301a 804c26 b07838');
  img.part(img.mask().limb(62, 14, 57, 100, 1.7), V);
  for (const x of [54, 62, 70]) img.part(img.mask().limb(x, 12, x + 0.6, 1, 1.3, 0.7), pal('6a6a78 a8a8b4 e8e8ec'));
  img.part(img.mask().limb(54, 13, 70, 13, 1.5), pal('6a6a78 a8a8b4 e8e8ec'));
  for (const [a, b] of [[27, 25], [41, 43]]) { img.part(img.mask().limb(a, 66, b, 92, 7, 5.5), P, { tex: 0.25 }); img.part(img.mask().spline([[b - 7, 88], [b + 6, 88], [b + 7, 101], [b - 7, 101]]), V, { tex: 0.2 }); }
  img.part(img.mask().limb(20, 42, 13, 62, 6, 4.6), T, { tex: 0.2 }); img.part(img.mask().ell(12, 66, 4.4, 5), S);
  img.part(img.mask().spline([[20, 36], [34, 32], [48, 36], [49, 56], [52, 76], [34, 79], [16, 76], [19, 56]]), T, { tex: 0.25 });
  img.part(img.mask().spline([[25, 35], [43, 35], [45, 58], [44, 66], [24, 66], [23, 58]]), V, { tex: 0.3 });
  img.line(34, 37, 34, 65, V[0], 1);
  img.part(img.mask().poly([[18, 61], [50, 61], [51, 66], [17, 66]]), pal('2e1a10 5a3418 8a5a2a')); img.rect(31, 61, 6, 5, hex('#d8a83a'));
  img.part(img.mask().limb(48, 42, 58, 52, 6, 4.6), T, { tex: 0.2 }); img.part(img.mask().ell(60, 52, 4.6), S);
  img.part(img.mask().ell(34, 32, 6, 5), S);
  img.part(img.mask().ell(21, 22, 3, 4), S); img.part(img.mask().ell(47, 22, 3, 4), S);
  img.part(img.mask().spline([[34, 4], [46, 9], [49, 20], [45, 31], [38, 28], [34, 33], [29, 28], [23, 31], [19, 20], [22, 9]]), HR, { tex: 0.5, scale: 2.6 });
  img.outline(INK);
  return img.rim(hex('#ffb050'), 0, -1, 0.55).rim(hex('#ff8a3a'), 1, 0, 0.6);
}
