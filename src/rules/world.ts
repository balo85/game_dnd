import type { Direction } from '../core/input';
import type { BiomeDef, ExitDef, MapDef, PoolEntry } from './data';
import type { Rng } from './dice';

export const STEP: Record<Direction, readonly [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

const within = (r: { x: number; y: number; w: number; h: number }, x: number, y: number): boolean => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** Read-only questions about a map's tiles. */
export class GridMap {
  readonly def: MapDef;
  readonly width: number;
  readonly height: number;

  constructor(def: MapDef) {
    this.def = def;
    this.width = def.rows[0].length;
    this.height = def.rows.length;
  }

  cell(x: number, y: number): MapDef['legend'][string] | undefined {
    return this.def.legend[this.def.rows[y]?.[x]];
  }

  blocked(x: number, y: number): boolean {
    return this.cell(x, y)?.blocked ?? !this.cell(x, y);
  }

  hidesMonsters(x: number, y: number): boolean {
    return this.cell(x, y)?.encounters ?? false;
  }

  /** Id of the gathering node on a tile. */
  nodeAt(x: number, y: number): string | undefined {
    return this.cell(x, y)?.node;
  }

  exitAt(x: number, y: number): ExitDef | undefined {
    return this.def.exits.find((e) => within(e, x, y));
  }

  examineAt(x: number, y: number): string | undefined {
    return this.def.examine.find((e) => within(e, x, y))?.text_key;
  }

  placeAt(x: number, y: number): 'trophies' | 'graves' | undefined {
    return this.def.places?.find((p) => within(p, x, y))?.opens;
  }

  /** Tiles of the village where gravestones stand, in reading order. */
  get plots(): { x: number; y: number }[] {
    return (this.def.places ?? []).filter((p) => p.opens === 'graves').flatMap((p) => Array.from({ length: p.w * p.h }, (_, i) => ({ x: p.x + (i % p.w), y: p.y + Math.floor(i / p.w) })));
  }

  restsAt(x: number, y: number): boolean {
    return this.def.rest !== undefined && within(this.def.rest, x, y);
  }
}

/** Monster met on a tall-grass step, or null. */
export function rollGrassEncounter(biome: BiomeDef, rng: Rng): PoolEntry | null {
  if (!biome.grass_encounters) return null;
  const { chance, pool } = biome.grass_encounters;
  if (rng() >= chance) return null;
  return pickWeighted(pool, rng);
}

export function pickWeighted<T extends { weight: number }>(pool: T[], rng: Rng): T {
  let pick = rng() * pool.reduce((sum, p) => sum + p.weight, 0);
  return pool.find((p) => (pick -= p.weight) < 0) ?? pool.at(-1)!;
}
