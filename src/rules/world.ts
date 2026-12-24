import type { Direction } from '../core/input';
import type { BiomeDef, ExitDef, MapDef, PoolEntry } from './data';
import type { Rng } from './dice';

export const STEP: Record<Direction, readonly [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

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

  exitAt(x: number, y: number): ExitDef | undefined {
    return this.def.exits.find((e) => x >= e.x && x < e.x + e.w && y >= e.y && y < e.y + e.h);
  }

  examineAt(x: number, y: number): string | undefined {
    return this.def.examine.find((e) => x >= e.x && x < e.x + e.w && y >= e.y && y < e.y + e.h)?.text_key;
  }
}

/** Monster met on a tall-grass step, or null. */
export function rollGrassEncounter(biome: BiomeDef, rng: Rng): PoolEntry | null {
  const { chance, pool } = biome.grass_encounters;
  if (rng() >= chance) return null;
  return pickWeighted(pool, rng);
}

export function pickWeighted<T extends { weight: number }>(pool: T[], rng: Rng): T {
  let pick = rng() * pool.reduce((sum, p) => sum + p.weight, 0);
  return pool.find((p) => (pick -= p.weight) < 0) ?? pool.at(-1)!;
}
