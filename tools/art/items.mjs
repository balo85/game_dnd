// Item icons, 24x24, and the signs of the village services.
import { Img, pal, hex, ramp } from './lib.mjs';

const INK = hex('#140e1c');
const STEEL = pal('4a5064 8088a0 c0c8d8 f4f8ff');
const DARK = pal('3a3e50 626a80 98a0b4 ccd2e0');
const WOOD = pal('4a2a14 7a4a24 ac7038 d8a060');
const GOLD = pal('7a4c10 b88020 ecc04c fff2b0');
const LEATHER = pal('4a2814 7a4420 b06a32 e0a052');
const RED = pal('5a1018 a02830 e05848 ffa890');
const make = (fn) => { const i = new Img(24, 24); fn(i, () => i.mask()); return i.outline(INK); };

const blade = (len, w, cols = STEEL) => (i, m) => {
  const x = 4 + len, y = 20 - len;
  i.part(m().limb(7, 17, x, y, w, w * 0.6), cols, { tex: 0.04 });
  i.part(m().limb(4.5, 12.5, 11.5, 19.5, 1.3), GOLD);
  i.part(m().limb(3, 21, 7, 17, 1.3), LEATHER); i.fill(m().ell(3, 21, 1.6), GOLD[2]);
};
const potion = (cols, big) => (i, m) => {
  const r = big ? 7.4 : 6;
  i.part(m().ell(12, 21.5 - r, r), pal('88a8b8 c0dce4 f0ffff'), { edge: false });
  i.part(m().ell(12, 22 - r, r - 1.4).poly([]), cols); i.fill(m().ell(9.5, 19 - r, 1.3, 1.8), hex('#ffffff'));
  i.rect(10, 5, 5, 21 - 2 * r - 3, hex('#d4ecf0')); i.rect(9, 3, 7, 3, WOOD[2]); if (big) i.rect(9, 7, 7, 1, GOLD[2]);
};
const armor = (cols, detail) => (i, m) => {
  i.part(m().spline([[8, 3], [12, 6], [16, 3], [21, 6], [20, 11], [17, 11], [18, 21], [6, 21], [7, 11], [4, 11], [3, 6]]), cols, { tex: 0.05 });
  detail(i, m);
  i.rect(7, 17, 11, 1, LEATHER[1]);
};
const mail = (i) => { for (let y = 7; y < 21; y++) for (let x = 7 + (y % 2); x < 18; x += 2) if (y !== 17 && i.alpha(x, y)) i.set(x, y, DARK[0]); };
const scales = (i) => { for (let y = 8; y < 21; y += 3) for (let x = 7 + ((y / 3) % 2 | 0) * 2; x < 18; x += 4) if (i.alpha(x, y)) { i.rect(x, y, 3, 1, DARK[0]); i.set(x + 1, y + 1, STEEL[3]); } };
const strips = (i) => { for (let x = 8; x < 18; x += 3) i.rect(x, 7, 1, 10, DARK[0]); };
const breast = (i, m) => { i.line(12, 7, 12, 16, DARK[0]); i.fill(m().ell(9.5, 9, 1.4, 1), STEEL[3]); };
const trimmed = (i, m) => { breast(i, m); i.line(6, 6, 9, 5, GOLD[2]); i.line(15, 5, 19, 6, GOLD[2]); i.rect(11, 9, 3, 3, GOLD[2]); };
const bag = (cols, extra) => (i, m) => {
  i.part(m().spline([[8, 6], [16, 6], [21, 12], [20, 21], [4, 21], [3, 12]]), cols); i.line(8, 4, 16, 4, cols[1], 2);
  i.part(m().spline([[6, 7], [18, 7], [19, 13], [12, 16], [5, 13]]), cols); extra(i, m);
};

export const items = {
  pitchfork: (i, m) => { i.part(m().limb(4, 21, 15, 10, 1.2), WOOD); for (const [a, b, c, d] of [[12, 7, 17, 2], [15, 10, 21, 4], [17, 13, 22, 8]]) i.part(m().limb(a, b, c, d, 0.9), STEEL); i.part(m().limb(12, 7, 18, 13, 1), STEEL); },
  minor_healing_potion: potion(RED, false),
  greater_healing_potion: potion(pal('701040 c02068 f8589c ffc0dc'), true),
  longsword: blade(16, 1.7),
  greatsword: blade(17, 2.8, pal('46587c 7c98c8 c0d8f4 ffffff')),
  dagger: blade(11, 1.5),
  mace: (i, m) => { i.part(m().limb(4, 21, 14, 11, 1.3), WOOD); i.part(m().ell(16, 8, 5), STEEL); for (const [x, y] of [[16, 2], [22, 8], [11, 5], [20, 13]]) i.part(m().ell(x, y, 1.5), STEEL); },
  quarterstaff: (i, m) => { i.part(m().limb(3, 21, 20, 4, 1.7), WOOD); i.part(m().limb(3, 21, 5, 19, 1.9), STEEL); i.part(m().limb(18, 6, 20, 4, 1.9), STEEL); },
  greataxe: (i, m) => { i.part(m().limb(4, 21, 17, 6, 1.3), WOOD); i.part(m().spline([[14, 8], [8, 9], [5, 3], [12, 1], [17, 5]]), STEEL); i.part(m().spline([[16, 9], [16, 16], [22, 18], [23, 11], [18, 6]]), STEEL); },
  light_crossbow: (i, m) => { i.part(m().limb(4, 20, 17, 7, 1.8), WOOD); i.part(m().spline([[8, 3], [15, 4], [20, 9], [21, 16], [19, 16], [17, 11], [13, 7], [8, 5]]), DARK); i.line(8, 4, 12, 12, hex('#f0e8d0')); i.line(12, 12, 20, 16, hex('#f0e8d0')); i.part(m().limb(14, 10, 21, 3, 0.8), STEEL); },
  chain_shirt: armor(DARK, mail),
  chain_mail: armor(STEEL, mail),
  scale_mail: armor(STEEL, scales),
  half_plate: armor(DARK, breast),
  splint: armor(STEEL, strips),
  plate: armor(STEEL, trimmed),
  adventurers_satchel: bag(LEATHER, (i) => i.rect(11, 12, 3, 4, GOLD[2])),
  adventurers_pack: bag(pal('24401c 3e682c 64984a a0cc70'), (i, m) => { i.part(m().limb(5, 4, 19, 4, 2), RED); i.rect(7, 12, 2, 6, LEATHER[2]); i.rect(16, 12, 2, 6, LEATHER[2]); }),
  bag_of_holding: bag(pal('2c1458 502888 8048c0 b888f0'), (i, m) => { i.fill(m().ell(12, 13, 3.4), GOLD[2]); i.fill(m().ell(12, 13, 1.8), hex('#40e0e8')); for (const [x, y] of [[7, 18], [17, 17], [12, 19]]) i.set(x, y, GOLD[3]); }),
  gold_coin: (i, m) => { i.part(m().ell(12, 12, 9), GOLD, { tex: 0.03 }); i.fill(m().ell(12, 12, 6), GOLD[1]); i.fill(m().ell(11.6, 11.6, 5.4), GOLD[2]); i.rect(11, 8, 2, 8, GOLD[3]); i.rect(9, 10, 6, 2, GOLD[3]); },
};
export const icon = (name) => make(items[name]);

/** Wall sign that hangs above a door. The empty lower part keeps it in front of the house. */
export function sign(kind) {
  const i = new Img(30, 64), m = () => i.mask();
  i.rect(3, 1, 24, 2, DARK[1]); i.rect(7, 3, 1, 4, DARK[2]); i.rect(22, 3, 1, 4, DARK[2]);
  i.rect(3, 7, 24, 19, (x, y) => ramp(WOOD, 0.75 - (y % 6 === 0 ? 0.35 : 0) - x / 90, x, y)); i.rect(5, 9, 20, 15, hex('#f4e0b0'));
  if (kind === 'inn') { i.rect(8, 11, 2, 10, WOOD[1]); i.rect(8, 16, 15, 3, RED[2]); i.rect(10, 14, 4, 2, hex('#ffffff')); i.rect(21, 15, 2, 6, WOOD[1]); } else { i.part(m().spline([[11, 14], [18, 14], [21, 19], [19, 22], [10, 22], [8, 19]]), LEATHER); i.rect(12, 11, 5, 3, LEATHER[1]); i.rect(14, 16, 2, 5, GOLD[2]); }
  return i.outline(INK);
}
