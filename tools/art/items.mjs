// Item icons, 24x24, and the signs of the village services.
import { Img, pal, hex, ramp } from './lib.mjs';

const INK = hex('#140e1c');
const STEEL = pal('4a5064 8088a0 c0c8d8 f4f8ff');
const DARK = pal('3a3e50 626a80 98a0b4 ccd2e0');
const WOOD = pal('4a2a14 7a4a24 ac7038 d8a060');
const GOLD = pal('7a4c10 b88020 ecc04c fff2b0');
const LEATHER = pal('4a2814 7a4420 b06a32 e0a052');
const RED = pal('5a1018 a02830 e05848 ffa890');
const LEAF = pal('1c4a24 34782c 64a83c a8dc64');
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
  red_herb: (i, m) => { i.line(12, 22, 12, 9, LEAF[1], 2); for (const [x, y, a, b] of [[12, 18, 5, 13], [12, 16, 19, 12]]) i.part(m().limb(x, y, a, b, 1.4, 2.6), LEAF); for (const [x, y] of [[12, 3], [7, 7], [17, 7], [9, 11], [15, 11]]) i.part(m().ell(x, y, 3.2), RED); i.part(m().ell(12, 7.5, 2.4), GOLD); },
  pure_water: (i, m) => { i.part(m().spline([[9, 7], [15, 7], [20, 14], [18, 21], [6, 21], [4, 14]]), pal('2050a0 3888d8 78c8f8 d8f8ff')); i.rect(9, 4, 7, 4, hex('#d4ecf0')); i.rect(8, 2, 9, 3, WOOD[2]); i.fill(m().ell(9, 14, 1.6, 2.6), hex('#ffffff')); },
  moon_mushroom: (i, m) => { i.part(m().limb(12, 12, 12, 20, 3, 3.6), pal('8890a8 c8d0e0 f8fcff')); i.part(m().spline([[2, 12], [5, 5], [12, 2], [19, 5], [22, 12], [12, 14]]), pal('5a2468 8a3c98 c068c8 f0a8e8')); for (const [x, y] of [[8, 7], [14, 5], [17, 10]]) i.fill(m().ell(x, y, 1.6), hex('#fffbd0')); },
  wolf_pelt: (i, m) => i.part(m().spline([[4, 4], [9, 6], [15, 6], [20, 4], [21, 9], [18, 13], [21, 20], [15, 18], [12, 22], [9, 18], [3, 20], [6, 13], [3, 9]]), pal('3c404c 5e6470 8c929a c4c6c4'), { tex: 0.6, scale: 1.8 }),
  boar_hide: (i, m) => i.part(m().spline([[4, 4], [9, 6], [15, 6], [20, 4], [21, 9], [18, 13], [21, 20], [15, 18], [12, 22], [9, 18], [3, 20], [6, 13], [3, 9]]), pal('3a2018 6a4028 9a6840 c89868'), { tex: 0.6, scale: 1.8 }),
  leather_strip: (i, m) => { i.part(m().spline([[3, 8], [12, 4], [21, 8], [21, 12], [12, 8], [3, 12]]), LEATHER); i.part(m().spline([[3, 15], [12, 11], [21, 15], [21, 19], [12, 15], [3, 19]]), LEATHER); },
  goblin_rag: (i, m) => { i.part(m().poly([[4, 4], [20, 3], [19, 13], [21, 20], [15, 17], [11, 22], [8, 17], [3, 19], [5, 11]]), pal('3c4424 646c38 8c9450 b4b878'), { tex: 0.4, scale: 3 }); i.rect(9, 8, 5, 5, hex('#8a4a30')); },
  iron_ore: (i, m) => { i.part(m().spline([[4, 18], [6, 8], [13, 4], [20, 9], [21, 18], [13, 21]]), pal('3c3c48 5c5c6c 84848c b0b0b4'), { tex: 0.3, scale: 3 }); for (const [x, y] of [[9, 10], [15, 9], [12, 15], [17, 15], [8, 16]]) { i.rect(x, y, 3, 2, hex('#d8885c')); i.set(x, y, hex('#ffd0b0')); } },
  flint: (i, m) => { i.part(m().poly([[5, 20], [3, 12], [10, 3], [15, 7], [13, 15]]), pal('20242c 3c444c 687480 a8b4bc')); i.part(m().poly([[13, 21], [14, 13], [19, 9], [21, 17]]), pal('20242c 3c444c 687480 a8b4bc')); },
  wood: (i, m) => { for (const y of [17, 11]) { i.part(m().limb(6, y, 19, y - 5, 3.6), WOOD, { tex: 0.3, scale: 2 }); i.fill(m().ell(6, y, 2.6, 3.2), WOOD[3]); i.fill(m().ell(6, y, 1.2, 1.6), WOOD[1]); } },
  whispering_wood: (i, m) => { i.part(m().limb(4, 20, 18, 5, 3), pal('204038 38705c 60a888 a8e8c8'), { tex: 0.3, scale: 2 }); i.part(m().limb(12, 12, 19, 14, 1.8, 1), pal('204038 38705c 60a888')); for (const [x, y] of [[8, 14], [13, 9]]) { i.rect(x, y, 2, 3, hex('#d8fff0')); } i.part(m().ell(20, 5, 2.4), LEAF); },
  rusty_dagger: blade(11, 1.5, pal('5a3828 8a5438 b07850 c8a888')),
  leather_armor: armor(LEATHER, (i, m) => { i.line(12, 7, 12, 16, LEATHER[0]); for (const y of [8, 11, 14]) i.rect(11, y, 3, 1, LEATHER[3]); }),
  leather_cap: (i, m) => { i.part(m().spline([[4, 16], [5, 8], [12, 3], [19, 8], [20, 16], [12, 14]]), LEATHER, { tex: 0.05 }); i.part(m().spline([[2, 17], [12, 14], [22, 17], [21, 20], [12, 17], [3, 20]]), LEATHER); i.line(12, 4, 12, 13, LEATHER[0]); },
  leather_boots: (i, m) => { for (const x of [0, 8]) { i.part(m().spline([[4 + x, 3], [10 + x, 3], [10 + x, 13], [14 + x, 17], [14 + x, 21], [3 + x, 21], [4 + x, 12]]), LEATHER); i.rect(4 + x, 5, 6, 2, LEATHER[3]); } },
  travelers_backpack: bag(pal('3c2c20 6c5038 a08058 d0b488'), (i, m) => { i.part(m().limb(5, 4, 19, 4, 1.8), pal('24446c 3c70a8 78a8d8')); i.rect(11, 12, 3, 3, GOLD[2]); }),
  iron_shortsword: blade(13, 2, pal('34343e 60606e 9494a2 d0d0d8')),
  oak_wand: (i, m) => { i.part(m().limb(4, 21, 16, 8, 1.8, 1.2), WOOD, { tex: 0.2 }); i.part(m().ell(18, 6, 3.6), pal('184870 2890c8 78e0f8 e8ffff')); for (const [x, y] of [[22, 2], [13, 3], [21, 11]]) i.set(x, y, hex('#d8ffff')); },
  sun_talisman: (i, m) => { i.line(6, 1, 12, 9, DARK[2]); i.line(18, 1, 12, 9, DARK[2]); for (let a = 0; a < 8; a++) i.part(m().limb(12, 15, 12 + Math.cos(a * 0.785) * 7.5, 15 + Math.sin(a * 0.785) * 7, 1.6, 0.6), GOLD); i.part(m().ell(12, 15, 4.6), GOLD); i.fill(m().ell(12, 15, 2), hex('#e05848')); },
  protection_ring: (i, m) => { i.part(m().ell(12, 15, 7.5), STEEL); i.fill(m().ell(12, 15, 4.6), [0, 0, 0, 0]); i.part(m().poly([[8, 6], [12, 2], [16, 6], [12, 10]]), pal('184870 2890c8 78e0f8 e8ffff')); },
  marsh_moss: (i, m) => { for (const [x, y, r] of [[7, 15, 5], [17, 15, 5.4], [12, 11, 6]]) i.part(m().ell(x, y, r, r * 0.85), pal('1c5c34 38903c 78c848 d0f880'), { tex: 0.7, scale: 1.4 }); for (const [x, y] of [[8, 6], [13, 4], [18, 8]]) { i.rect(x, y, 1, 4, LEAF[3]); i.rect(x - 1, y - 1, 3, 2, hex('#f8f0a0')); } },
  antidote: (i, m) => { potion(pal('1c6838 38a850 90e870 e8ffc0'))(i, m); i.line(9, 15, 14, 19, hex('#ffffff'), 2); i.line(14, 15, 9, 19, hex('#ffffff'), 2); },
  vial_of_pure_dew: (i, m) => { i.part(m().spline([[12, 3], [18, 12], [17, 20], [12, 22], [7, 20], [6, 12]]), pal('2c70b0 58b8e8 b0f0ff ffffff')); i.fill(m().ell(9.5, 15, 1.4, 3), hex('#ffffff')); i.rect(9, 2, 7, 3, GOLD[2]); for (const [x, y] of [[3, 6], [20, 5], [21, 17]]) { i.rect(x - 1, y, 3, 1, hex('#d8ffff')); i.rect(x, y - 1, 1, 3, hex('#d8ffff')); } },
  silver_censer: (i, m) => { for (const x of [5, 12, 19]) i.line(12, 1, x, 12, DARK[2]); i.part(m().ell(12, 14, 8, 6.4), STEEL); i.rect(4, 13, 17, 2, GOLD[2]); for (const x of [7, 11, 15]) i.rect(x, 9, 2, 3, hex('#c060ff')); i.part(m().poly([[9, 19], [15, 19], [17, 22], [7, 22]]), STEEL); },
  compass_of_stars: (i, m) => { i.part(m().ell(12, 13, 9.5), GOLD); i.fill(m().ell(12, 13, 7), hex('#182458')); for (const [x, y] of [[8, 9], [16, 10], [8, 17], [17, 17]]) i.set(x, y, hex('#ffffff')); i.fill(m().poly([[12, 6], [14.5, 13], [12, 20], [9.5, 13]]), hex('#d0e4ff')); i.fill(m().poly([[12, 6], [14.5, 13], [9.5, 13]]), hex('#f05040')); i.rect(10, 1, 5, 3, GOLD[2]); },
  ember_hearthstone: (i, m) => { i.part(m().spline([[4, 15], [6, 7], [13, 3], [20, 8], [21, 16], [13, 22], [6, 20]]), pal('2c2024 4c3438 705050 987470'), { tex: 0.3, scale: 3 }); i.line(8, 9, 12, 13, hex('#f89030'), 2); i.line(12, 13, 10, 18, hex('#ffe070'), 2); i.line(12, 13, 17, 11, hex('#ffe070'), 2); i.set(12, 13, hex('#ffffff')); },
  obsidian_key: (i, m) => { const c = pal('1c1430 3c2c60 7860b0 c8b0ff'); i.part(m().ell(7, 7, 5.6), c); i.fill(m().ell(7, 7, 2.6), hex('#c060ff')); i.part(m().limb(10, 10, 20, 20, 1.6), c); i.part(m().limb(16, 16, 19, 13, 1.4), c); i.part(m().limb(20, 20, 22.5, 17, 1.4), c); },
  sigil_of_ash: (i, m) => { i.part(m().ell(12, 12, 10), pal('241c24 443840 6c5c60 948488'), { tex: 0.3 }); for (const [a, b, c, d] of [[12, 5, 6, 16], [12, 5, 18, 16], [6, 16, 18, 16]]) i.line(a, b, c, d, hex('#f86020'), 1); i.fill(m().ell(12.5, 12.5, 2.4), hex('#ffd860')); },
  heart_icon: (i, m) => { i.part(m().poly([[12, 22], [3, 11], [4, 5], [8, 3], [12, 6], [16, 3], [20, 5], [21, 11]]), pal('901828 e04838 ffa848 fff4c0')); i.fill(m().ell(8, 7, 1.8), hex('#ffffff')); i.line(12, 7, 12, 19, hex('#ffd880')); },
  arcane_dust: (i, m) => { i.part(m().spline([[3, 20], [7, 14], [12, 11], [17, 14], [21, 20], [12, 22]]), pal('3c2080 7048c8 a890f8 e8e0ff'), { tex: 0.7, scale: 1.2 }); for (const [x, y] of [[6, 7], [13, 5], [18, 9], [10, 9]]) { i.set(x, y, hex('#ffffff')); i.set(x - 1, y, hex('#a890f8')); i.set(x + 1, y, hex('#a890f8')); i.set(x, y - 1, hex('#a890f8')); i.set(x, y + 1, hex('#a890f8')); } },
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

/** Things on the map that yield materials. */
export const nodes = {
  red_flower() {
    const i = new Img(32, 32), m = () => i.mask();
    for (const [x, y] of [[9, 20], [22, 18], [16, 11]]) { i.line(x, y, 16 + (x - 16) * 0.5, 30, LEAF[1], 2); i.part(m().limb(x, y + 6, x + (x < 16 ? -5 : 5), y + 4, 1, 2), LEAF); for (let a = 0; a < 5; a++) i.part(m().ell(x + Math.cos(a * 1.257 - 1.57) * 3.6, y + Math.sin(a * 1.257 - 1.57) * 3.6, 2.6), RED, { edge: false }); i.part(m().ell(x, y, 2), GOLD); }
    return i.outline(INK);
  },
  spring() {
    const i = new Img(32, 32), m = () => i.mask();
    for (let a = 0; a < 11; a++) i.part(m().ell(16 + Math.cos(a * 0.571) * 12, 20 + Math.sin(a * 0.571) * 8, 3.8, 3.2), DARK, { tex: 0.2 });
    i.fill(m().ell(16, 20, 10, 6), (x, y) => ramp(pal('2458a8 3c90dc 78ccf8 d0f4ff'), 0.4 + Math.sin(Math.hypot(x - 16, (y - 20) * 1.6) * 1.3) * 0.25 - (y - 20) * 0.03, x, y));
    i.rect(11, 18, 4, 1, hex('#ffffff')); i.rect(18, 22, 3, 1, hex('#ffffff'));
    return i.outline(INK);
  },
  crate() {
    const i = new Img(32, 32);
    i.rect(4, 7, 24, 22, (x, y) => ramp(WOOD, 0.8 - x / 60 - (y % 6 === 0 ? 0.4 : 0) - (y > 26 ? 0.2 : 0), x, y));
    for (const x of [4, 25]) i.rect(x, 7, 3, 22, WOOD[1]); i.rect(4, 7, 24, 3, WOOD[3]); i.rect(4, 26, 24, 3, WOOD[1]); i.line(7, 25, 23, 10, WOOD[3], 2);
    return i.outline(INK);
  },
};

/** Table with a small cauldron, a mortar and bottles. */
export function workbench() {
  const i = new Img(48, 50), m = () => i.mask();
  for (const x of [5, 39]) i.rect(x, 30, 5, 17, WOOD[1]);
  i.rect(2, 24, 44, 9, (x, y) => ramp(WOOD, 0.95 - (y - 24) / 11 - (x % 11 === 0 ? 0.25 : 0), x, y));
  i.part(m().ell(16, 17, 9, 8), pal('1c1e28 343846 5a6072 8a92a4')); i.fill(m().ell(16, 11, 8, 2.6), hex('#58d878')); i.rect(12, 10, 3, 1, hex('#d8ffd0')); for (const [x, y] of [[13, 6], [18, 3], [20, 7]]) i.part(m().ell(x, y, 1.6), pal('40b060 a0f0a0'), { edge: false });
  i.part(m().ell(32, 20, 3.6, 4), RED); i.rect(31, 13, 3, 4, hex('#d4ecf0')); i.part(m().ell(40, 21, 3, 3.4), pal('2050a0 3888d8 78c8f8')); i.rect(39, 15, 3, 3, hex('#d4ecf0'));
  return i.outline(INK);
}

export function star() {
  const i = new Img(12, 12);
  i.part(i.mask().poly(Array.from({ length: 10 }, (_, k) => { const r = k % 2 ? 2.3 : 5.2, a = (k * Math.PI) / 5 - Math.PI / 2; return [6 + Math.cos(a) * r, 6.2 + Math.sin(a) * r]; })), GOLD, { edge: false });
  return i.outline(INK);
}

export function cauldron() {
  const i = new Img(200, 150), m = () => i.mask(), IRON = pal('14161e 262a38 40465a 687088 98a2b8');
  for (const [x, h] of [[52, 20], [74, 28], [98, 32], [122, 28], [146, 20]]) i.part(m().spline([[x - 10, 149], [x, 148 - h], [x + 10, 149]]), pal('b83018 f08020 ffd850'), { edge: false });
  for (const s of [-1, 1]) i.part(m().limb(100 + s * 62, 118, 100 + s * 72, 146, 7, 5), IRON);
  i.part(m().ell(100, 84, 88, 56), IRON, { tex: 0.1, scale: 6 });
  i.part(m().ell(100, 40, 92, 27), IRON); i.fill(m().ell(100, 40, 82, 21), IRON[0]);
  i.fill(m().ell(100, 43, 79, 18), (x, y) => ramp(pal('187040 28a058 60d880 c0ffc0'), 0.45 + Math.sin(Math.hypot((x - 100) / 4, y - 43) * 0.7 + Math.atan2(y - 43, (x - 100) / 4) * 2) * 0.22, x, y));
  for (const [x, y, r] of [[52, 44, 5], [138, 38, 4], [120, 52, 6], [80, 34, 3]]) { i.part(m().ell(x, y, r, r * 0.8), pal('40b868 90f0a0 f0fff0'), { edge: false }); }
  for (const s of [-1, 1]) i.part(m().ell(100 + s * 91, 62, 6, 11), GOLD);
  return i.outline(INK);
}

export function spoon() {
  const i = new Img(30, 90), m = () => i.mask();
  i.part(m().limb(20, 4, 14, 68, 3.4, 3), WOOD, { tex: 0.2 }); i.part(m().ell(13, 76, 8, 10), WOOD); i.fill(m().ell(12, 76, 5, 7), WOOD[1]);
  return i.outline(INK);
}

/** Alchemist's corner behind the cauldron. */
export function room() {
  const i = new Img(360, 640), m = () => i.mask(), WALL = pal('1c1420 30222e 48343c 64484a');
  i.rect(0, 0, 360, 500, (x, y) => ramp(WALL, 0.6 - Math.abs(x - 180) / 500 - (y % 36 < 2 || (x + (Math.floor(y / 36) % 2) * 40) % 80 < 2 ? 0.35 : 0) + ((x * 7 + y * 13) % 17) / 170, x, y));
  const cols = [RED, pal('2050a0 3888d8 78c8f8'), pal('1c6038 34a058 80e098'), pal('502888 8048c0 b888f0'), GOLD];
  for (const y of [250, 330]) {
    i.rect(0, y, 360, 8, (x, yy) => ramp(WOOD, 0.8 - (yy - y) / 10, x, yy));
    for (let k = 0; k < 13; k++) { const x = 16 + k * 28, c = cols[(k * 3 + y) % 5], r = 8 + (k * 5) % 4; if ((k + y) % 7 === 3) continue; i.part(m().ell(x, y - r, r), c); i.rect(x - 3, y - r * 2 - 8, 6, 9, hex('#b8ccd0')); i.rect(x - 4, y - r * 2 - 11, 8, 4, WOOD[2]); }
  }
  i.rect(0, 480, 360, 160, (x, y) => ramp(WOOD, 0.75 - (y - 480) / 330 - ((y - 480) % 32 < 2 ? 0.35 : 0) + Math.sin(x / 23 + Math.floor((y - 480) / 32) * 4) * 0.08, x, y));
  return i;
}

/** Stretched hide on which an outline is sewn. */
export function pelt() {
  const i = new Img(250, 210), m = () => i.mask();
  i.part(m().spline([[14, 12], [70, 20], [125, 12], [180, 20], [236, 12], [240, 70], [230, 110], [242, 196], [180, 192], [125, 202], [70, 192], [8, 196], [20, 110], [10, 70]]), pal('3c2014 5c3420 744830 8c5c3c'), { tex: 0.35, scale: 5 });
  for (const [x, y] of [[20, 20], [228, 20], [18, 186], [230, 186]]) i.part(m().ell(x, y, 5), DARK);
  return i.outline(INK);
}

export function needle() {
  const i = new Img(24, 36), m = () => i.mask();
  i.part(m().limb(1, 34, 17, 7, 0.8, 2.2), STEEL); i.fill(m().ell(16.4, 8.4, 1, 1.8), INK); i.line(17, 8, 22, 2, hex('#e05848'), 2);
  return i.outline(INK);
}

export function anvil() {
  const i = new Img(260, 200), m = () => i.mask(), IRON = pal('14161e 262a38 40465a 687088 98a2b8');
  i.part(m().poly([[70, 199], [84, 160], [176, 160], [190, 199]]), WOOD, { tex: 0.3, scale: 4 });
  i.part(m().spline([[92, 162], [104, 138], [100, 118], [160, 118], [156, 138], [168, 162]]), IRON);
  i.part(m().poly([[6, 72], [52, 62], [238, 62], [250, 74], [246, 104], [196, 122], [72, 122], [50, 100]]), IRON, { tex: 0.1, scale: 6 });
  i.rect(52, 64, 186, 4, IRON[4]);
  return i.outline(INK);
}

/** Hot metal on the anvil, on the same canvas. */
export function ingot() {
  const i = new Img(260, 200), m = () => i.mask();
  i.part(m().poly([[44, 74], [58, 56], [204, 56], [218, 74], [204, 96], [58, 96]]), pal('8c2410 d85018 ff9830 ffe080'), { tex: 0.25, scale: 5 });
  return i.outline(INK);
}

export function hammer() {
  const i = new Img(64, 64), m = () => i.mask();
  i.part(m().limb(20, 34, 60, 60, 3.4, 4), WOOD, { tex: 0.2 }); i.part(m().poly([[2, 40], [24, 12], [38, 23], [16, 51]]), DARK, { tex: 0.06 }); i.part(m().poly([[2, 40], [6, 35], [20, 46], [16, 51]]), STEEL);
  return i.outline(INK);
}
