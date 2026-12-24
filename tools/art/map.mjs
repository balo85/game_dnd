// Parchment world map with one landmark per biome. Positions match public/data/world_map.json.
import { readFileSync } from 'node:fs';
import { Img, pal, hex, ramp, fbm, noise, hash, lerp } from './lib.mjs';

const INK = hex('#4a2c1a');
const PAPER = pal('8a6234 b88c50 d8b274 ecd09a f8e6bc');
const W = 320, H = 200;

/** Small temple with a light above its roof. */
function sanctum(i, x, y, roof, light) {
  i.rect(x - 7, y + 3, 15, 3, hex('#a8a4a0'));
  for (const dx of [-5, 0, 5]) i.rect(x + dx - 1, y - 3, 3, 6, hex('#e8e4dc'));
  i.fill(i.mask().poly([[x - 9, y - 3], [x + 0.5, y - 10], [x + 10, y - 3]]), hex(roof));
  i.fill(i.mask().ell(x + 0.5, y - 12, 2.5), hex(light));
}

const LANDMARKS = {
  village_outskirts: (i, x, y) => { for (const [dx, c] of [[-12, '#b04838'], [4, '#4868a8']]) { i.rect(x + dx, y - 5, 11, 8, hex('#e8c890')); i.fill(i.mask().poly([[x + dx - 2, y - 5], [x + dx + 5.5, y - 13], [x + dx + 13, y - 5]]), hex(c)); i.rect(x + dx + 4, y - 1, 3, 4, INK); } },
  whispering_woods: (i, x, y) => { for (const [dx, dy] of [[-13, -2], [-4, -6], [6, -3], [-8, 3], [2, 4], [13, 3]]) { i.rect(x + dx - 1, y + dy, 2, 4, INK); i.part(i.mask().poly([[x + dx - 6, y + dy + 1], [x + dx, y + dy - 12], [x + dx + 6, y + dy + 1]]), pal('1e4a2c 34743c 5ca050')); } },
  dawn_shrine: (i, x, y) => { i.rect(x - 11, y + 2, 23, 4, hex('#a8a4a0')); for (const dx of [-9, -3, 4, 9]) i.rect(x + dx - 1, y - 6, 3, 8, hex('#e8e4dc')); i.fill(i.mask().poly([[x - 13, y - 6], [x + 0.5, y - 14], [x + 14, y - 6]]), hex('#c8c0b8')); i.part(i.mask().ell(x + 0.5, y - 17, 4), pal('e0a030 ffd860 fff4b0')); },
  moon_shrine: (i, x, y) => sanctum(i, x, y, '#b0a8e0', '#f4f0ff'),
  star_shrine: (i, x, y) => sanctum(i, x, y, '#88b8e8', '#fff0a0'),
  last_shrine: (i, x, y) => sanctum(i, x, y, '#b08070', '#ffb040'),
  sunlit_meadows: (i, x, y) => { for (const [dx, r] of [[-10, 10], [8, 12]]) i.part(i.mask().poly(Array.from({ length: 12 }, (_, a) => [x + dx + Math.cos(Math.PI * a / 11) * r, y + 3 - Math.sin(Math.PI * a / 11) * r * 0.8])), pal('5a8a34 86b448 b8d868')); i.part(i.mask().ell(x - 1, y - 14, 4), pal('e0a030 ffd860 fff4b0')); },
  mire_of_sighs: (i, x, y) => { i.part(i.mask().ell(x, y, 19, 7), pal('2a4a44 446a58 6a9070')); for (const dx of [-12, -5, 6, 13]) { i.line(x + dx, y, x + dx, y - 10, hex('#5a5a2a'), 1); i.rect(x + dx - 1, y - 12, 3, 4, hex('#7a4a24')); } },
  cursed_graveyard: (i, x, y) => { for (const [dx, dy] of [[-12, 0], [0, -4], [11, 1]]) { i.part(i.mask().ell(x + dx, y + dy - 5, 4.5).poly([[x + dx - 4, y + dy - 5], [x + dx + 5, y + dy - 5], [x + dx + 5, y + dy + 4], [x + dx - 4, y + dy + 4]]), pal('4a4a5c 74748a a4a4b8')); i.rect(x + dx, y + dy - 7, 1, 6, INK); i.rect(x + dx - 2, y + dy - 5, 5, 1, INK); } },
  dune_sea: (i, x, y) => { for (const [dx, dy] of [[-8, -4], [9, 0], [-3, 5]]) i.part(i.mask().poly([[x + dx - 12, y + dy + 2], [x + dx, y + dy - 8], [x + dx + 12, y + dy + 2]]), pal('b07830 e0a848 ffd880')); },
  frostpeak_pass: (i, x, y) => { for (const [dx, h] of [[-9, 18], [8, 23]]) { i.part(i.mask().poly([[x + dx - 13, y + 5], [x + dx, y + 5 - h], [x + dx + 13, y + 5]]), pal('4a5a80 7890b8 a8c0dc')); i.fill(i.mask().poly([[x + dx - 6, y + 5 - h * 0.55], [x + dx, y + 5 - h], [x + dx + 6, y + 5 - h * 0.55], [x + dx, y + 5 - h * 0.65]]), hex('#ffffff')); } },
  echoing_caverns: (i, x, y) => { i.part(i.mask().spline([[x - 18, y + 5], [x - 12, y - 11], [x + 3, y - 15], [x + 16, y - 7], [x + 18, y + 5]]), pal('4a3c44 74606a a08a90')); i.fill(i.mask().ell(x, y + 2, 7, 8), hex('#1c1420')); i.rect(x - 9, y - 1, 3, 6, hex('#70e0e8')); i.rect(x + 9, y - 3, 3, 8, hex('#c080f0')); },
  ashen_wastes: (i, x, y) => { i.part(i.mask().poly([[x - 19, y + 5], [x - 5, y - 13], [x + 5, y - 13], [x + 19, y + 5]]), pal('2c2028 50363c 785050')); i.rect(x - 5, y - 14, 11, 3, hex('#ff8030')); i.line(x, y - 12, x - 4, y + 3, hex('#ffb040'), 2); i.line(x + 3, y - 12, x + 8, y, hex('#f06020'), 1); },
  malakor_citadel: (i, x, y) => { const c = pal('1c1428 382848 5c4470'); i.part(i.mask().poly([[x - 14, y - 6], [x + 14, y - 6], [x + 14, y + 6], [x - 14, y + 6]]), c); for (const [dx, h] of [[-15, 18], [0, 25], [15, 18]]) { i.part(i.mask().poly([[x + dx - 4, y - h + 8], [x + dx + 4, y - h + 8], [x + dx + 4, y + 6], [x + dx - 4, y + 6]]), c); i.part(i.mask().poly([[x + dx - 6, y - h + 8], [x + dx, y - h - 3], [x + dx + 6, y - h + 8]]), pal('5a1838 9a2850')); i.rect(x + dx - 1, y - h + 13, 2, 4, hex('#ffb040')); } },
};

export function worldMap() {
  const nodes = JSON.parse(readFileSync('public/data/world_map.json', 'utf8'));
  const img = new Img(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const edge = Math.min(x, y, W - 1 - x, H - 1 - y), torn = 1 + noise(x / 5, y / 5, 9) * 3;
    if (edge < torn) continue;
    img.set(x, y, ramp(PAPER, 0.72 + (fbm(x / 34, y / 34, 3) - 0.5) * 0.6 - (edge < 12 ? (12 - edge) * 0.04 : 0) - (hash(x, y) > 0.985 ? 0.15 : 0), x, y, 0.7));
  }
  for (let i = 0; i + 1 < nodes.length; i++) {
    const [a, b] = [nodes[i], nodes[i + 1]], n = Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 7);
    for (let j = 3; j < n - 2; j++) img.rect(Math.round(lerp(a.x, b.x, j / n)) - 1, Math.round(lerp(a.y, b.y, j / n) + Math.sin((j / n) * Math.PI) * 5), 3, 2, hex('#9a3c28'));
  }
  for (const n of nodes) LANDMARKS[n.id](img, n.x, n.y);
  return img.outline(INK);
}

/** Cloud bank that hides an undiscovered place. */
export function mapFog() {
  const img = new Img(64, 48), m = img.mask();
  for (const [x, y, r] of [[18, 27, 12], [32, 20, 15], [46, 27, 12], [25, 34, 10], [40, 34, 10]]) m.ell(x, y, r, r * 0.9);
  return img.part(m, pal('a08a68 c8b48c e8d8b4 fbf2dc'), { tex: 0.35, scale: 6 }).outline(hex('#8a7050'));
}
