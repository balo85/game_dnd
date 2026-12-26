// 9-slice frames, touch controls, icons and key badges.
import { Img, pal, hex, ramp, glyphs, noise, fbm } from './lib.mjs';

const GOLD = pal('5a3414 9a6420 d8a03a ffdc7a fff6c8');
const NIGHT = pal('0c1026 141a3a 1e2850 2c3a6a');
const INK = hex('#0a0814');

function roundRect(img, x, y, w, h, r, c) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = Math.max(r - i - 0.5, i + 0.5 - (w - r), 0), dy = Math.max(r - j - 0.5, j + 0.5 - (h - r), 0);
    if (dx * dx + dy * dy <= r * r) img.set(x + i, y + j, typeof c === 'function' ? c(x + i, y + j) : c);
  }
}

/** 48x48 frame with 16px slices. */
export function frame({ border = GOLD, body = NIGHT, corner = true, hollow = false } = {}) {
  const img = new Img(48, 48);
  roundRect(img, 0, 0, 48, 48, 6, INK);
  roundRect(img, 1, 1, 46, 46, 5, (x, y) => (x + y < 47 ? border[3] : border[1]));
  roundRect(img, 3, 3, 42, 42, 4, border[0]);
  roundRect(img, 4, 4, 40, 40, 4, (x, y) => (x + y < 47 ? border[1] : border[2]));
  roundRect(img, 5, 5, 38, 38, 3, INK);
  roundRect(img, 6, 6, 36, 36, 3, body[1]);
  if (corner) for (const [cx, cy] of [[6, 6], [41, 6], [6, 41], [41, 41]]) {
    for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
      const d = Math.abs(i) + Math.abs(j);
      if (d <= 5) img.set(cx + i, cy + j, d === 5 ? INK : d > 2 ? border[i + j < 0 ? 3 : 1] : hex(d ? '#e0503a' : '#ffd0a0'));
    }
  }
  if (hollow) for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) if (img.get(x, y).join() === body[1].join()) img.d[(y * 48 + x) * 4 + 3] = 0;
  return img;
}

export function dpad(pressed) {
  const img = new Img(128, 128);
  const c = pal('14121e 282636 403e52 5e5c74 8482a0');
  const cross = (o, g) => img.mask().poly([[46 - g, 6 - g + o], [82 + g, 6 - g + o], [82 + g, 46 - g + o], [122 + g, 46 - g + o], [122 + g, 82 + g + o], [82 + g, 82 + g + o], [82 + g, 122 + g + o], [46 - g, 122 + g + o], [46 - g, 82 + g + o], [6 - g, 82 + g + o], [6 - g, 46 - g + o], [46 - g, 46 - g + o]]);
  img.fill(cross(2, 3), INK); img.fill(cross(3, 1), c[0]);
  img.fill(cross(-2, 0), (x, y) => {
    const m = pressed && y < 44 ? -0.3 : 0;
    const edge = (x < 9 || y < 7 || (x > 45 && x < 49 && (y < 45 || y > 79)) || (y > 43 && y < 47 && (x < 47 || x > 81)));
    return ramp(c, (edge ? 0.95 : 0.6 - (x + y) / 900) + m, x, y, 0.4);
  });
  const arrow = (pts, lit) => img.fill(img.mask().poly(pts), lit ? GOLD[3] : c[4]);
  arrow([[64, 14], [74, 28], [54, 28]], pressed); arrow([[64, 110], [74, 96], [54, 96]]); arrow([[14, 62], [28, 52], [28, 72]]); arrow([[114, 62], [100, 52], [100, 72]]);
  img.part(img.mask().ell(64, 62, 11), c.slice(0, 4).reverse(), { edge: false });
  return img;
}

export function roundButton(letter, cols) {
  const img = new Img(80, 80);
  img.fill(img.mask().ell(40, 43, 35), INK);
  img.fill(img.mask().ell(40, 42, 33), cols[0]);
  img.fill(img.mask().ell(40, 38, 32), (x, y) => ramp(cols, 0.95 - Math.hypot(x - 30, y - 22) / 62, x, y, 0.8));
  img.fill(img.mask().ell(28, 21, 8, 4), cols[4]);
  glyphs(img, letter, 31, 25, cols[0], 4); glyphs(img, letter, 30, 24, hex('#fffaf0'), 4);
  return img;
}

const L = hex('#ffe8b0'), O = hex('#d8a03a'), K = INK;
export const icons = {
  icon_menu(i) { for (const y of [5, 11, 17]) { i.rect(4, y, 16, 3, L); i.rect(4, y + 2, 16, 1, O); } },
  icon_speed_1x(i) { i.fill(i.mask().poly([[2, 5], [9, 12], [2, 19]]), L); glyphs(i, '1x', 11, 9, L); },
  icon_speed_2x(i) { i.fill(i.mask().poly([[0, 5], [6, 12], [0, 19]]), O); i.fill(i.mask().poly([[5, 5], [11, 12], [5, 19]]), L); glyphs(i, '2x', 12, 9, L); },
  icon_sound_on(i) { speaker(i); for (const [r, c] of [[5, L], [9, O]]) for (let a = -0.8; a <= 0.8; a += 0.05) i.rect(12 + Math.cos(a) * r, 12 + Math.sin(a) * r, 2, 1, c); },
  icon_sound_off(i) { speaker(i); i.line(15, 8, 21, 15, hex('#f06050'), 2); i.line(21, 8, 15, 15, hex('#f06050'), 2); },
  icon_map(i) { i.fill(i.mask().poly([[2, 5], [8, 3], [15, 6], [22, 3], [22, 19], [15, 21], [8, 18], [2, 20]]), (x) => (x < 8 || (x > 14 && x < 19) ? L : hex('#e0c080'))); i.line(5, 15, 11, 9, hex('#a8482c'), 1); i.line(11, 9, 17, 13, hex('#a8482c'), 1); i.rect(16, 11, 3, 3, hex('#d83a2c')); },
  icon_lock(i) { for (let a = Math.PI; a <= Math.PI * 2; a += 0.05) i.rect(11 + Math.cos(a) * 5, 9 + Math.sin(a) * 5, 2, 2, L); i.rect(5, 9, 2, 3, L); i.rect(16, 9, 2, 3, L); i.rect(4, 11, 16, 10, (_, y) => (y > 18 ? O : L)); i.rect(11, 14, 2, 4, K); },
};
function speaker(i) { i.rect(3, 9, 4, 6, L); i.fill(i.mask().poly([[6, 9], [12, 4], [12, 20], [6, 15]]), L); i.rect(3, 14, 4, 1, O); }
export function icon(name) { const i = new Img(24, 24); icons[name](i); return i.outline(K); }

/** Old parchment with a red double border, behind the picture of a monster to share. */
export function cardParchment() {
  const W = 216, H = 270, i = new Img(W, H), paper = pal('8a6234 b88c50 d8b274 ecd09a f8e6bc'), red = hex('#8a2a2c');
  i.rect(0, 0, W, H, hex('#1a1020'));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const edge = Math.min(x, y, W - 1 - x, H - 1 - y);
    if (edge < 2 + noise(x / 5, y / 5, 9) * 4) continue;
    i.set(x, y, ramp(paper, 0.84 + (fbm(x / 30, y / 30, 5) - 0.5) * 0.45 - (edge < 14 ? (14 - edge) * 0.05 : 0), x, y, 0.6));
  }
  for (const [d, t] of [[10, 2], [14, 1]]) { i.rect(d, d, W - 2 * d, t, red); i.rect(d, H - d - t, W - 2 * d, t, red); i.rect(d, d, t, H - 2 * d, red); i.rect(W - d - t, d, t, H - 2 * d, red); }
  for (const x of [12, W - 13]) for (const y of [12, H - 13]) i.fill(i.mask().poly([[x - 6, y], [x, y - 6], [x + 6, y], [x, y + 6]]), red);
  for (const y of [163, 239]) { i.rect(40, y, W - 80, 1, red); i.fill(i.mask().poly([[W / 2 - 4, y + 0.5], [W / 2, y - 3], [W / 2 + 4, y + 0.5], [W / 2, y + 4]]), red); }
  return i;
}

export function backpack() {
  const i = new Img(24, 24), c = pal('4a2814 7a4420 b06a32 e0a052');
  i.part(i.mask().spline([[8, 6], [16, 6], [20, 12], [20, 21], [4, 21], [4, 12]]), c);
  i.fill(i.mask().ell(12, 5, 4, 3), c[1]); i.fill(i.mask().ell(12, 5, 2, 1.4), K);
  i.part(i.mask().spline([[6, 8], [18, 8], [18, 13], [12, 15], [6, 13]]), c); i.rect(11, 12, 3, 4, O); i.rect(7, 16, 10, 4, c[1]);
  return i.outline(K);
}

export function key(text, w = 22) {
  const i = new Img(w, 22), tw = text.length * 6 - 1;
  drawKey(i, 0, 0, w, text, tw);
  return i;
}
function drawKey(i, x, y, w, text, tw) {
  roundRect(i, x, y, w, 22, 4, INK); roundRect(i, x + 1, y + 1, w - 2, 20, 3, hex('#8a88a4')); roundRect(i, x + 1, y + 1, w - 2, 16, 3, hex('#f0eadc'));
  glyphs(i, text, x + Math.floor((w - tw) / 2), y + 5, hex('#2a2440'));
}
export function keyWasd() {
  const i = new Img(68, 45);
  drawKey(i, 23, 0, 22, 'W', 5); drawKey(i, 0, 23, 22, 'A', 5); drawKey(i, 23, 23, 22, 'S', 5); drawKey(i, 46, 23, 22, 'D', 5);
  return i;
}
export { GOLD };
export const RED = pal('5a1420 9a2430 d8443c f47a54 ffc090');
export const BLUE = pal('14285a 24489a 3c78d0 66a8ec b0dcff');
export const desktopFrame = () => frame({ border: pal('2a2030 4a3a4c 746078 a890a0 d8c4cc'), hollow: true });
export const menuPanel = () => frame({ border: pal('2a2440 4a4270 7a70a8 b0a4d8 e4dcff'), body: pal('100c20 1c1634 2a2248 3a305e'), corner: false });
