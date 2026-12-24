import { readFileSync } from 'node:fs';
import type { GameData } from '../../src/core/session';
import { withVariants } from '../../src/rules/crafting';

const read = (f: string) => JSON.parse(readFileSync(`public/data/${f}.json`, 'utf8'));
const byId = (f: string) => Object.fromEntries(read(f).map((r: { id: string }) => [r.id, r]));

const recipes = byId('recipes');

/** The content tables as the game loads them. */
export const data: GameData = { classes: byId('classes'), items: withVariants(byId('items'), Object.values(recipes)), recipes, nodes: byId('nodes'), patterns: byId('patterns'), monsters: byId('monsters'), biomes: byId('biomes'), maps: { oakhaven: read('maps/oakhaven'), dawn_shrine: read('maps/dawn_shrine') }, dialogue: read('dialogue'), places: read('world_map'), levels: read('levels').xp };
