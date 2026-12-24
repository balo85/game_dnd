import type { GeneratorDef, MapDef } from './data';
import type { Rng } from './dice';
import { pickWeighted, STEP } from './world';

type Point = { x: number; y: number };

const COLUMNS = 3;
const ROWS = 3;
const LOOPS = 2;
const CLEARING: [number, number] = [2, 3];
const START_CLEARANCE = 7;
const MONSTER_SPACING = 4;
/** Ids of generated spawns start with this, unlike the ones placed by hand. */
export const WILD_PREFIX = 'wild_';
export const BOSS_SPAWN = 'boss';

/**
 * Builds a random biome map: nine clearings joined by winding corridors. The entrance is
 * at the top, the exit at the bottom, and the key item waits in the clearing farthest from
 * the trail between them. Every walkable tile can be reached. With a throne there is no exit:
 * the trail leads to it, and the boss waits there.
 */
export function generateMap(def: GeneratorDef, rng: Rng, { questItem = null, boss = null }: { questItem?: string | null; boss?: string | null } = {}): MapDef {
  const { width, height, tiles, loops = LOOPS, clearing: [smallest, largest] = CLEARING } = def;
  const int = (min: number, max: number): number => min + Math.floor(rng() * (max - min + 1));
  const pick = <T>(list: readonly T[]): T => list[int(0, list.length - 1)];
  const grid = Array.from({ length: height }, () => Array.from({ length: width }, () => pick(tiles.walls)));
  const inside = (x: number, y: number): boolean => x >= 1 && y >= 1 && x < width - 1 && y < height - 1;
  const carve = (x: number, y: number): void => { if (inside(x, y)) grid[y][x] = tiles.floor; };
  const open = (x: number, y: number): boolean => grid[y]?.[x] !== undefined && !tiles.walls.includes(grid[y][x]) && !def.legend[grid[y][x]].blocked;

  // Clearings, one per cell of a coarse grid.
  const cellW = (width - 2) / COLUMNS;
  const cellH = (height - 2) / ROWS;
  const rooms: Point[] = Array.from({ length: COLUMNS * ROWS }, (_, i) => ({
    x: Math.round(1 + ((i % COLUMNS) + 0.5) * cellW) + int(-1, 1),
    y: Math.round(1 + (Math.floor(i / COLUMNS) + 0.5) * cellH) + int(-1, 1),
  }));
  for (const room of rooms) {
    const rx = int(smallest, largest) + 0.4;
    const ry = int(smallest, largest) + 0.4;
    for (let y = -largest; y <= largest; y++) for (let x = -largest; x <= largest; x++) if ((x / rx) ** 2 + (y / ry) ** 2 <= 1) carve(room.x + x, room.y + y);
  }

  // Corridors: a random spanning tree, then a few loops.
  const neighbours = (i: number): number[] => rooms.map((_, j) => j).filter((j) => Math.abs((i % COLUMNS) - (j % COLUMNS)) + Math.abs(Math.floor(i / COLUMNS) - Math.floor(j / COLUMNS)) === 1);
  const dig = (from: Point, to: Point): void => {
    let { x, y } = from;
    while (x !== to.x || y !== to.y) {
      const horizontal = x !== to.x && (y === to.y || rng() < Math.abs(to.x - x) / (Math.abs(to.x - x) + Math.abs(to.y - y)));
      if (horizontal) x += Math.sign(to.x - x);
      else y += Math.sign(to.y - y);
      // Two tiles wide, so a monster never seals the way.
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) carve(x + dx, y + dy);
    }
  };
  const joined = [int(0, rooms.length - 1)];
  while (joined.length < rooms.length) {
    const from = pick(joined);
    const next = neighbours(from).filter((j) => !joined.includes(j));
    if (!next.length) continue;
    const to = pick(next);
    dig(rooms[from], rooms[to]);
    joined.push(to);
  }
  for (let i = 0; i < loops; i++) {
    const from = int(0, rooms.length - 1);
    dig(rooms[from], rooms[pick(neighbours(from))]);
  }

  // Openings in the border.
  const entrance = rooms[int(0, COLUMNS - 1)];
  const exit = rooms[int(rooms.length - COLUMNS, rooms.length - 1)];
  for (let y = 0; y <= entrance.y; y++) for (const dx of [0, 1]) grid[y][entrance.x + dx] = tiles.floor;
  if (!def.throne) for (let y = exit.y; y < height; y++) for (const dx of [0, 1]) grid[y][exit.x + dx] = tiles.floor;
  const start: Point = { x: entrance.x, y: 1 };
  const end: Point = def.throne ? exit : { x: exit.x, y: height - 2 };
  if (def.throne) for (const dx of [0, 1]) grid[exit.y + 1][exit.x + dx] = def.throne.tile;

  /** Steps from the nearest source to every walkable tile. */
  const distances = (sources: Point[]): number[][] => {
    const dist = grid.map((row) => row.map(() => Infinity));
    const queue = [...sources];
    for (const s of sources) dist[s.y][s.x] = 0;
    for (const p of queue) for (const [dx, dy] of Object.values(STEP)) {
      const x = p.x + dx;
      const y = p.y + dy;
      if (!open(x, y) || dist[y][x] <= dist[p.y][p.x] + 1) continue;
      dist[y][x] = dist[p.y][p.x] + 1;
      queue.push({ x, y });
    }
    return dist;
  };

  // Trail from entrance to exit.
  const fromStart = distances([start]);
  const trail: Point[] = [end];
  while (fromStart[trail[0].y][trail[0].x] > 0) {
    const { x, y } = trail[0];
    const back = Object.values(STEP).map(([dx, dy]) => ({ x: x + dx, y: y + dy })).filter((p) => fromStart[p.y]?.[p.x] === fromStart[y][x] - 1);
    trail.unshift(pick(back));
  }
  const offTrail = distances(trail);
  const candidates = rooms.filter((r) => r !== entrance && r !== exit).sort((a, b) => offTrail[b.y][b.x] - offTrail[a.y][a.x]);
  const treasure = def.throne ? end : candidates[0];
  for (const p of [...trail, { x: start.x, y: 0 }, ...(def.throne ? [] : [{ x: end.x, y: height - 1 }])]) for (const dx of [0, 1]) if (open(p.x + dx, p.y)) grid[p.y][p.x + dx] = tiles.trail;

  const near = (a: Point, b: Point, d: number): boolean => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < d;
  const floor = (): Point[] => grid.flatMap((row, y) => row.flatMap((c, x) => (c === tiles.floor ? [{ x, y }] : [])));

  // Tall grass, in blots.
  for (let i = 0; i < def.grass_patches; i++) {
    const free = floor().filter((p) => !near(p, start, 5));
    if (!free.length) break;
    const centre = pick(free);
    for (const p of free) if (Math.hypot(p.x - centre.x, p.y - centre.y) <= 2.3 && !near(p, treasure, 1) && rng() < 0.85) grid[p.y][p.x] = tiles.grass;
  }

  // Obstacles, kept only where they cut nothing off.
  const reachable = (): number => distances([start]).flat().filter((d) => d < Infinity).length;
  let total = reachable();
  for (const { tile, count } of def.decorations) for (let i = 0; i < count; i++) {
    const free = floor().filter((p) => !near(p, treasure, 2) && !near(p, start, 3) && !near(p, end, 3));
    if (!free.length) break;
    const p = pick(free);
    grid[p.y][p.x] = tile;
    const now = reachable();
    if (now === (def.legend[tile].blocked ? total - 1 : total)) total = now;
    else grid[p.y][p.x] = tiles.floor;
  }

  // Monsters.
  const spawns: MapDef['spawns'] = boss ? [{ id: BOSS_SPAWN, monster: boss, ...end }] : [];
  const wanted = def.monsters + spawns.length;
  const steps = distances([start]);
  const spots = steps.flatMap((row, y) => row.flatMap((d, x) => (d < Infinity && d >= START_CLEARANCE && y > 0 && y < height - 2 ? [{ x, y }] : [])));
  const hasWeakened = def.spawn_pool.some((m) => m.weakened);
  while (spawns.length < wanted && spots.length) {
    const [p] = spots.splice(int(0, spots.length - 1), 1);
    if (near(p, treasure, 1) || spawns.some((s) => near(s, p, MONSTER_SPACING))) continue;
    const weakened = hasWeakened && spawns.length % 2 === 0;
    const { monster } = pickWeighted(def.spawn_pool.filter((m) => Boolean(m.weakened) === weakened), rng);
    spawns.push({ id: `${WILD_PREFIX}${spawns.length}`, monster, weakened, ...p });
  }

  return {
    tile_size: def.tile_size,
    rows: grid.map((row) => row.join('')),
    legend: def.legend,
    start: { ...start, facing: 'down' },
    end: { ...end, facing: 'up' },
    exits: [{ x: start.x, y: 0, w: 2, h: 1, to: 'previous' }, ...(def.throne ? [] : [{ x: end.x, y: height - 1, w: 2, h: 1, to: 'next' } as const])],
    objects: def.throne ? [{ key: def.throne.object, x: end.x + 1, y: end.y + 2 }] : [], examine: [], npcs: [], spawns,
    ...(questItem && !def.throne ? { quest_item: { item: questItem, ...treasure } } : {}),
  };
}
