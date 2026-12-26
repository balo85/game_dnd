// Regenerates every PNG shipped in public/assets. Output is deterministic.
import { Img, pal } from './lib.mjs';
import * as S from './scenery.mjs';
import * as F from './figures.mjs';
import * as U from './ui.mjs';
import * as W from './world.mjs';
import * as H from './heroes.mjs';
import * as M from './map.mjs';
import * as R from './forest.mjs';
import * as D from './shrine.mjs';
import * as E from './meadows.mjs';
import * as I from './items.mjs';
import * as N from './realms.mjs';
import * as B from './fiends.mjs';

const out = (img, file) => img.save(`public/assets/${file}.png`);

for (const k of ['night', 'fire']) {
  out(S.sky(k), `cutscene/sky_${k}`); out(S.hills(k), `cutscene/hills_${k}`); out(S.village(k), `cutscene/village_${k}`);
}
out(S.templeInterior(), 'cutscene/temple_interior');
out(S.flames(32, 48, 8, 5), 'cutscene/flame_large'); out(S.flames(16, 24, 8, 9), 'cutscene/flame_small');
out(S.portal(), 'cutscene/portal');
out(S.heart(), 'cutscene/heart_of_aethel');
out(S.appIcon(64, S.heart()).enlarge(3), 'icons/icon_192'); out(S.appIcon(64, S.heart()).enlarge(8), 'icons/icon_512');
// Launchers cut this one to their own shape, so the relic stays well inside.
out(S.appIcon(128, S.heart().enlarge(2)).enlarge(4), 'icons/icon_maskable_512');
out(S.glowDisc(160, pal('ff7a2a ffc050 fff0b0')), 'cutscene/glow_warm'); out(S.glowDisc(200, pal('5a1aa0 a040e0 f0a0ff')), 'cutscene/glow_portal');
out(new Img(2, 2).rect(0, 0, 2, 2, [255, 255, 255]), 'cutscene/spark'); out(S.glowDisc(64, pal('ffffff ffffff')), 'cutscene/mist');
out(F.malakor(false), 'cutscene/malakor'); out(F.malakor(true), 'cutscene/malakor_reach'); out(F.villagerBack(), 'cutscene/villager_back');

out(F.goblin(), 'sprites/monsters/goblin_scavenger'); out(F.wolf(), 'sprites/monsters/wolf'); out(F.rat(), 'sprites/monsters/giant_rat');

out(U.frame(), 'ui/frames/dialog_box'); out(U.menuPanel(), 'ui/frames/menu_panel'); out(U.desktopFrame(), 'ui/frames/desktop_backdrop_frame');
out(U.dpad(false), 'ui/controls/dpad_idle'); out(U.dpad(true), 'ui/controls/dpad_pressed');
out(U.roundButton('A', U.RED), 'ui/controls/btn_a'); out(U.roundButton('B', U.BLUE), 'ui/controls/btn_b');
for (const n of Object.keys(U.icons)) out(U.icon(n), `ui/controls/${n}`);
out(U.backpack(), 'ui/backpack_icon');
out(U.keyWasd(), 'ui/keys/key_wasd'); out(U.key('SPACE', 44), 'ui/keys/key_space'); out(U.key('ESC', 28), 'ui/keys/key_esc'); out(U.key('F'), 'ui/keys/key_f'); out(U.key('M'), 'ui/keys/key_m');

for (const n of [1, 2, 3]) out(W.grass(n), `tiles/oakhaven/grass_${n}`);
for (const n of [1, 2]) out(W.path(n), `tiles/oakhaven/path_${n}`);
for (const side of ['n', 'e', 's', 'w']) out(W.edge(side), `tiles/oakhaven/edge_${side}`);
out(W.tallGrass(), 'tiles/oakhaven/tall_grass'); out(W.scorched(), 'tiles/oakhaven/scorched'); out(W.tree(), 'tiles/oakhaven/tree'); out(W.fence(), 'tiles/oakhaven/fence');
out(W.rubble(), 'tiles/oakhaven/rubble'); out(W.barricade(), 'tiles/oakhaven/barricade'); out(W.well(), 'tiles/oakhaven/well');
for (const k of ['red', 'blue', 'brown']) out(W.building(k), `tiles/oakhaven/house_${k}`);
out(W.building('temple'), 'tiles/oakhaven/temple'); for (const k of ['red', 'blue', 'brown']) out(W.building(k, 'mended'), `tiles/oakhaven/house_${k}_mended`);
out(W.building('temple', 'mended'), 'tiles/oakhaven/temple_mended'); out(W.building('temple', 'whole'), 'tiles/oakhaven/temple_whole'); out(W.well(true), 'tiles/oakhaven/well_mended'); out(W.flowerbed(), 'tiles/oakhaven/flowerbed');
out(W.building('hall'), 'tiles/oakhaven/trophy_hall'); out(W.gravePlot(), 'tiles/oakhaven/grave_plot'); out(U.cardParchment(), 'ui/card_parchment'); out(W.battle(), 'tiles/oakhaven/battle');
out(W.villagerSheet(), 'sprites/characters/villager');
for (const n of [4, 6, 8, 10, 12, 20]) out(W.die(n), `ui/dice_d${n}`);

for (const k of ['warrior', 'wizard', 'cleric']) { out(H.walkSheet(H.LOOKS[k]), `sprites/characters/${k}`); out(H.battleBack(k), `sprites/characters/${k}_back`); }
out(H.standing(H.LOOKS.elder), 'sprites/npcs/elder_aldous');
for (const k of H.spellNames) out(H.spell(k), `effects/spell_${k}`);
out(H.questMarker(), 'ui/quest_marker'); out(M.worldMap(), 'ui/world_map'); out(M.mapFog(), 'ui/map_fog');

for (const n of [1, 2, 3]) out(R.grass(n), `tiles/forest/grass_${n}`);
for (const n of [1, 2]) out(R.path(n), `tiles/forest/path_${n}`);
for (const side of ['n', 'e', 's', 'w']) out(R.edge(side), `tiles/forest/edge_${side}`);
for (const k of ['fern', 'pine', 'oak', 'bush', 'stump', 'mushrooms', 'rock', 'battle']) out(R[k](), `tiles/forest/${k}`);
out(R.boar(), 'sprites/monsters/wild_boar'); out(R.emblem(), 'sprites/items/sunwood_emblem');
out(R.wounded(), 'ui/icon_wounded');
for (const n of [1, 2]) out(D.floor(n), `tiles/shrine/path_${n}`);
for (const k of ['pillar', 'altar']) out(D[k](), `tiles/shrine/${k}`);
for (const n of [1, 2, 3]) out(E.grass(n), `tiles/meadows/grass_${n}`);
for (const n of [1, 2]) { out(E.path(n), `tiles/meadows/path_${n}`); out(E.hill(n), `tiles/meadows/hill_${n}`); }
for (const side of ['n', 'e', 's', 'w']) out(E.edge(side), `tiles/meadows/edge_${side}`);
for (const k of ['wheat', 'tree', 'column', 'wall', 'rock', 'sunflowers', 'battle']) out(E[k](), `tiles/meadows/${k}`);
out(E.bandit(), 'sprites/monsters/bandit'); out(E.centipede(), 'sprites/monsters/giant_centipede'); out(E.wasp(), 'sprites/monsters/giant_wasp'); out(E.astrolabe(), 'sprites/items/brass_astrolabe');
for (const k of Object.keys(I.items)) out(I.icon(k), `sprites/items/${k}`);
for (const k of Object.keys(I.signs)) out(I.sign(k), `tiles/village/sign_${k}`);
for (const k of ['merchant', 'innkeeper', 'alchemist', 'tanner', 'smith', 'enchanter']) out(H.standing(H.LOOKS[k]), `sprites/npcs/${k}`);
out(U.key('I'), 'ui/keys/key_i');
for (const k of Object.keys(I.nodes)) out(I.nodes[k](), `tiles/village/node_${k}`);
out(I.star(), 'ui/star');
for (const k of ['cauldron', 'spoon', 'room']) out(I[k](), `ui/brew/${k}`);
for (const k of ['pelt', 'needle', 'anvil', 'ingot', 'hammer', 'circle']) out(I[k](), `ui/craft/${k}`);
for (let n = 1; n <= 6; n++) out(I.rune(n), `ui/craft/rune_${n}`);
out(B.death(), 'ui/death');
for (const [i, k] of Object.keys(N.LANDS).entries()) {
  const dir = `tiles/${N.LANDS[k].folder}`, growth = Object.keys(N.growth)[i];
  for (const n of [1, 2, 3]) out(N.ground(k, n), `${dir}/grass_${n}`);
  for (const n of [1, 2]) out(N.path(k, n), `${dir}/path_${n}`);
  for (const side of ['n', 'e', 's', 'w']) out(N.edge(k, side), `${dir}/edge_${side}`);
  out(N.growth[growth](), `${dir}/${growth}`); out(N.battle(k), `${dir}/battle`);
  for (const p of Object.keys(N.pieces[k])) out(N.pieces[k][p](), `${dir}/${p}`);
}
for (const k of Object.keys(B.fiends)) out(B.fiends[k](), `sprites/monsters/${k}`);
out(B.malakorBones(), 'sprites/monsters/malakor_bones'); out(B.malakorHeart(), 'sprites/monsters/malakor_heart');
