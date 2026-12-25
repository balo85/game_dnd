// Playable classes and villagers: 32x32 walk sheets, battle views from behind and spell effects.
import { Img, pal, hex, ramp } from './lib.mjs';

const T = 32;
const INK = hex('#140e1c');
const GOLD = pal('6a4414 a8742a e0b040 ffe890');
const STEEL = pal('343846 5e6478 98a0b4 d8deea');
const WOOD = pal('3a2214 6a4426 946438 bc8c54');
const SKIN = pal('8a5438 c08860 e8b88c fcdcb0');
const RED = pal('4a1018 842028 c03c38 ec7a5c');

export const LOOKS = {
  warrior: { skin: SKIN, hair: pal('4a2410 7a4420 b06c34'), body: STEEL, vest: RED, legs: pal('2a2c3c 444a60 666e88'), boots: pal('2e1a10 5a3418 8a5a2a'), hat: 'helm', hatCols: STEEL },
  wizard: { skin: SKIN, hair: pal('5a5a68 9a9aa8 dcdce4'), body: pal('1c2460 30409a 5068d0 88a4f0'), vest: pal('3a1c60 6236a0 9060d0'), legs: pal('1c2460 30409a 5068d0'), boots: WOOD, robe: true, hat: 'pointed', hatCols: pal('1c2460 30409a 5068d0 88a4f0') },
  cleric: { skin: SKIN, hair: pal('3a1c10 6a3418 a05c2c'), body: pal('8a8496 b8b4c0 e4e0e4 ffffff'), vest: GOLD, legs: pal('8a8496 b8b4c0 e4e0e4'), boots: WOOD, robe: true, hat: 'circlet', hatCols: GOLD },
  elder: { skin: SKIN, hair: pal('8a8a98 bcbcc8 f0f0f4'), body: pal('4a2c1a 704626 9c6a3a c89454'), vest: GOLD, legs: pal('4a2c1a 704626 9c6a3a'), boots: WOOD, robe: true, hat: 'bald', beard: true },
  merchant: { skin: SKIN, hair: pal('24160e 4a2c18 7a4a28'), body: pal('1c4038 2c6c58 48a080 90dcb0'), vest: GOLD, legs: pal('3a2a4c 5c4478 8468a4'), boots: WOOD, robe: true, beard: true },
  alchemist: { skin: SKIN, hair: pal('1c1430 3c2c60 6a54a0'), body: pal('3a1c50 6a3490 a060d0 d8a8f8'), vest: pal('1c4a24 34782c 64a83c'), legs: pal('3a1c50 6a3490 a060d0'), boots: WOOD, robe: true },
  tanner: { skin: pal('5c3420 8c5434 b87848 dca070'), hair: pal('140c08 2c1c14 503424'), body: pal('5a3a1c 8a5c30 b88848 dcb478'), vest: pal('4a2814 7a4420 b06a32'), legs: pal('2c3a24 4a6038 6c8850'), boots: WOOD, beard: true },
  smith: { skin: SKIN, hair: pal('5a1c0c 98381c d06838'), body: pal('4a4a54 74747e a4a4ac d4d4d8'), vest: pal('3a2214 5c3820 84522e'), legs: pal('24242e 3c3c4a 5a5a6c'), boots: pal('1c140e 3a281a 5c4028'), hat: 'bald', beard: true },
  enchanter: { skin: SKIN, hair: pal('88b0c0 c0e0ec f0fcff'), body: pal('0c3c4c 187088 38a8c0 90e4f0'), vest: GOLD, legs: pal('0c3c4c 187088 38a8c0'), boots: WOOD, robe: true, hat: 'pointed', hatCols: pal('0c3c4c 187088 38a8c0 90e4f0') },
  innkeeper: { skin: SKIN, hair: pal('6a2010 b04820 e88040'), body: pal('6a2440 a03c60 d0688c f4a8bc'), vest: pal('a8a4b0 dcd8e0 ffffff'), legs: pal('6a2440 a03c60 d0688c'), boots: WOOD, robe: true },
};

/** Walk sheet: rows down, left, right and up, four frames each. */
export function walkSheet(look) {
  const sheet = new Img(T * 4, T * 4);
  ['down', 'left', 'right', 'up'].forEach((dir, row) => { for (let f = 0; f < 4; f++) sheet.blit(walker(look, dir === 'right' ? 'left' : dir, f), f * T, row * T, { flip: dir === 'right' }); });
  return sheet;
}

/** Single standing frame, for characters that do not walk. */
export const standing = (look) => walker(look, 'down', 0);

function walker(k, dir, f) {
  const img = new Img(T, T), step = [0, 1, 0, -1][f], bob = step ? 1 : 0, p = (m, c) => img.part(m, c, { tex: 0.08 });
  const m = () => img.mask(), side = dir === 'left', front = dir === 'down';
  // Feet, or the hem of a robe that sways with the step.
  for (const s of [-1, 1]) {
    if (side) { p(m().limb(16 + s * step * 3, 23, 16 + s * step * 3.5, 28, 2.2), k.legs); p(m().ell(15 + s * step * 3.5, 29, 3, 1.9), k.boots); }
    else { const up = s === step ? 2 : 0; p(m().limb(16 + s * 3, 23, 16 + s * 3, 28 - up, 2.3), k.legs); p(m().ell(16 + s * 3, 29 - up, 2.9, 1.9), k.boots); }
  }
  const [l, r] = side ? [11, 21] : [10, 22], hem = k.robe ? 29 : 25, flare = k.robe ? 2 : 0;
  p(m().poly([[l + 1, 17 - bob], [r - 1, 17 - bob], [r + flare, hem - bob], [l - flare + step * 0.5, hem - bob]]), k.body);
  img.rect(l, 22, r - l + (side ? 0 : 1), 2, k.vest[0]);
  if (!side) {
    if (k.robe) img.rect(15, 17 - bob, 3, front ? 11 : 0, k.vest[1]);
    else img.rect(front ? 13 : 11, 17 - bob, front ? 7 : 11, front ? 5 : 9, (x, y) => k.vest[(x + y) % 5 ? 1 : 2]);
    if (front) img.rect(15, 22, 3, 2, GOLD[2]);
  }
  if (side) { p(m().limb(16, 18 - bob, 16 - step * 3, 23, 1.9), k.vest); p(m().ell(16 - step * 3, 24, 1.8), k.skin); }
  else for (const s of [-1, 1]) { const sw = s === step ? -2 : 0; p(m().limb(16 + s * 6, 18 - bob, 16 + s * 7, 22 + sw, 1.8), k.body); p(m().ell(16 + s * 7, 23.5 + sw, 1.7), k.skin); }

  const y = 10 - bob;
  p(m().ell(16, y, 7.4, 7.2), dir === 'up' && k.hat !== 'bald' ? k.hair : k.skin);
  if (front) {
    if (k.hat !== 'bald') p(m().spline([[8, y + 1], [9, y - 6], [16, y - 9], [23, y - 6], [24, y + 1], [21, y - 2], [16, y - 3], [11, y - 2]]), k.hair);
    else for (const x of [9, 23]) p(m().ell(x, y + 1, 2, 3.4), k.hair);
    for (const x of [12, 18]) { img.rect(x, y, 2, 3, INK); img.set(x, y, [255, 255, 255]); }
    if (k.beard) { p(m().spline([[10, y + 3], [16, y + 4], [22, y + 3], [20, y + 9], [16, y + 13], [12, y + 9]]), k.hair); img.rect(12, y - 2, 3, 1, k.hair[1]); img.rect(18, y - 2, 3, 1, k.hair[1]); }
    else img.rect(15, y + 4, 2, 1, k.skin[0]);
  } else if (side) {
    p(m().spline([[9, y - 2], [11, y - 7], [17, y - 9], [24, y - 5], [24, y + 3], [20, y + 6], [18, y + 1], [14, y - 3]]), k.hair);
    img.rect(11, y, 2, 3, INK); img.set(11, y, [255, 255, 255]); img.rect(8, y + 2, 1, 1, k.skin[1]);
  } else if (k.hat === 'bald') p(m().spline([[8, y], [24, y], [22, y + 6], [10, y + 6]]), k.hair);

  if (k.hat === 'helm') {
    p(m().spline([[8, y - 1], [9, y - 7], [16, y - 9], [23, y - 7], [24, y - 1], [16, y - 3]]), k.hatCols);
    if (dir === 'up') p(m().spline([[8, y - 2], [24, y - 2], [22, y + 5], [10, y + 5]]), k.hatCols);
    if (side) p(m().spline([[16, y - 3], [24, y - 4], [23, y + 5], [18, y + 4]]), k.hatCols);
    p(side ? m().limb(13, y - 9, 24, y - 6, 1.6, 2.2) : m().limb(16, y - 9, 16, y - 5, 1.6, 1.4), RED);
  } else if (k.hat === 'pointed') {
    const lean = side ? 4 : 2;
    p(m().poly([[9, y - 4], [15 + lean, y - 14], [17 + lean, y - 14], [23, y - 4]]), k.hatCols);
    p(m().ell(16, y - 3.5, 10.5, 2.4), k.hatCols); img.rect(10, y - 6, 12, 1, GOLD[2]);
  } else if (k.hat === 'circlet') { img.rect(9, y - 4, 15, 2, k.hatCols[2]); if (front) img.rect(15, y - 5, 3, 3, hex('#f0553c')); }
  return img.outline(INK);
}

/** Battle view from behind, 76x104, feet at the bottom. */
export function battleBack(kind) {
  const img = new Img(76, 104), k = LOOKS[kind], m = () => img.mask();
  if (kind === 'warrior') {
    img.part(m().poly([[60, 48], [57, 6], [61, 0], [65, 6], [64, 48]]), STEEL, { tex: 0.05 }); img.line(61, 6, 61, 46, STEEL[1], 1);
    img.part(m().limb(53, 49, 70, 49, 2), GOLD); img.part(m().limb(62, 50, 62, 60, 1.8), WOOD);
  } else if (kind === 'wizard') {
    img.part(m().limb(62, 20, 60, 101, 1.8), WOOD); img.part(m().limb(62, 20, 55, 10, 1.8, 1.2), WOOD); img.part(m().limb(62, 20, 69, 10, 1.8, 1.2), WOOD);
    img.glow(62, 9, 11, pal('3060d0 70c0ff e0ffff'), 0.7); img.part(m().poly([[62, 1], [67, 9], [62, 17], [57, 9]]), pal('2a60c0 58b0f0 c8f8ff'));
  } else {
    img.part(m().limb(62, 26, 60, 66, 1.9), WOOD); img.part(m().ell(62, 18, 7.5, 8.5), STEEL);
    for (const [dx, dy] of [[-8, 0], [8, 0], [0, -9], [-5, -7], [5, -7]]) img.part(m().ell(62 + dx, 18 + dy, 2, 2), GOLD);
  }
  if (!k.robe) for (const [a, b] of [[27, 25], [41, 43]]) { img.part(m().limb(a, 66, b, 92, 7, 5.5), k.legs, { tex: 0.2 }); img.part(m().spline([[b - 7, 86], [b + 6, 86], [b + 7, 101], [b - 7, 101]]), STEEL, { tex: 0.1 }); }
  img.part(m().limb(20, 42, 13, 62, 6.4, 5), k.body, { tex: 0.2 }); img.part(m().ell(12, 66, 4.4, 5), k.skin);
  img.part(m().spline(k.robe ? [[20, 36], [34, 32], [48, 36], [50, 60], [57, 99], [34, 102], [11, 99], [18, 60]] : [[20, 36], [34, 32], [48, 36], [49, 56], [52, 76], [34, 79], [16, 76], [19, 56]]), k.body, { tex: 0.25 });
  if (kind === 'warrior') {
    img.part(m().spline([[22, 36], [46, 36], [50, 66], [54, 92], [44, 88], [36, 95], [26, 88], [15, 93], [18, 64]]), RED, { tex: 0.35, scale: 5 });
    for (const x of [20, 48]) img.part(m().ell(x, 40, 8, 6.5), STEEL);
  } else if (kind === 'wizard') {
    img.part(m().spline([[21, 36], [47, 36], [50, 50], [34, 58], [18, 50]]), k.vest, { tex: 0.2 });
    for (const [x, y] of [[26, 74], [42, 84], [31, 90], [44, 67]]) { img.rect(x - 1, y, 3, 1, GOLD[3]); img.rect(x, y - 1, 1, 3, GOLD[3]); }
  } else {
    img.part(m().ell(34, 52, 9.5), GOLD); img.part(m().ell(34, 52, 5.5), pal('c88a30 ffdc7a fff6c8'));
    for (let a = 0; a < 8; a++) img.line(34 + Math.cos(a * 0.785) * 10, 52 + Math.sin(a * 0.785) * 10, 34 + Math.cos(a * 0.785) * 13, 52 + Math.sin(a * 0.785) * 13, GOLD[2], 1);
    img.line(16, 95, 53, 95, GOLD[2], 2);
  }
  img.part(m().poly([[18, 62], [50, 62], [51, 67], [17, 67]]), WOOD); img.rect(31, 62, 6, 5, GOLD[2]);
  img.part(m().limb(48, 42, 58, 52, 6.4, 5), k.body, { tex: 0.2 }); img.part(m().ell(61, 53, 4.6), k.skin);
  img.part(m().ell(34, 32, 6, 5), k.skin);
  img.part(m().ell(21, 22, 3, 4), k.skin); img.part(m().ell(47, 22, 3, 4), k.skin);
  img.part(m().spline([[34, 4], [46, 9], [49, 20], [45, 31], [38, 28], [34, 33], [29, 28], [23, 31], [19, 20], [22, 9]]), k.hair, { tex: 0.5, scale: 2.6 });
  if (kind === 'warrior') {
    img.part(m().spline([[34, 3], [47, 9], [49, 22], [46, 32], [34, 34], [22, 32], [19, 22], [21, 9]]), STEEL, { tex: 0.08 });
    img.line(21, 24, 47, 24, STEEL[0], 1); img.part(m().spline([[34, 0], [38, 4], [38, 18], [34, 27], [30, 18], [30, 4]]), RED, { tex: 0.4, scale: 2 });
  } else if (kind === 'wizard') {
    img.part(m().spline([[20, 18], [27, 8], [22, 1], [36, 3], [44, 9], [49, 18]]), k.hatCols, { tex: 0.2 });
    img.part(m().ell(34, 19, 23, 5.5), k.hatCols); img.line(21, 15, 47, 15, GOLD[2], 2);
  } else img.part(m().poly([[20, 14], [48, 14], [49, 18], [19, 18]]), GOLD);
  img.outline(INK);
  return img.rim(hex('#ffb050'), 0, -1, 0.55).rim(hex('#ff8a3a'), 1, 0, 0.6);
}

const SPELLS = {
  fire: pal('a02010 f06020 ffc040 fff8c0'), ice: pal('2050a0 50a8e8 a8e8ff ffffff'), lightning: pal('6040c0 a080f0 fff070 ffffff'), radiant: pal('b07020 f0c040 fff0a0 ffffff'),
};
export const spellNames = Object.keys(SPELLS);
/** Glowing 24x24 projectile. */
export function spell(name) {
  const img = new Img(24, 24), c = SPELLS[name], fill = (mask) => img.fill(mask, (x, y) => ramp(c, 1.15 - Math.hypot(x - 11.5, y - 11.5) / 10, x, y, 0.5));
  img.glow(12, 12, 12, c, 0.7);
  if (name === 'fire') fill(img.mask().spline([[12, 2], [17, 9], [19, 15], [12, 21], [5, 15], [8, 10]]));
  if (name === 'ice') { fill(img.mask().poly([[12, 1], [16, 12], [12, 23], [8, 12]])); fill(img.mask().poly([[1, 12], [12, 9], [23, 12], [12, 15]])); }
  if (name === 'lightning') fill(img.mask().poly([[14, 1], [5, 13], [11, 13], [8, 23], [19, 9], [13, 9], [17, 1]]));
  if (name === 'radiant') { fill(img.mask().ell(12, 12, 6)); for (let a = 0; a < 8; a++) img.line(12 + Math.cos(a * 0.785) * 7, 12 + Math.sin(a * 0.785) * 7, 12 + Math.cos(a * 0.785) * 10, 12 + Math.sin(a * 0.785) * 10, c[2], 1); }
  return img;
}

/** Exclamation mark shown over someone worth talking to. */
export const questMarker = () => new Img(8, 14).rect(2, 1, 4, 7, GOLD[2]).rect(2, 1, 2, 7, GOLD[3]).rect(2, 10, 4, 3, GOLD[2]).outline(INK);
