/** Returns a number in [0, 1). Injected everywhere, so fights can be replayed and tested. */
export type Rng = () => number;

/** Small seeded generator (mulberry32). */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface DiceSpec { count: number; sides: number; bonus: number }

/** Parses "1d6", "2d4+2" or "1d8-1". */
export function parseDice(text: string): DiceSpec {
  const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(text.replaceAll(' ', ''));
  if (!m) throw new Error(`Invalid dice: ${text}`);
  return { count: Number(m[1]), sides: Number(m[2]), bonus: Number(m[3] ?? 0) };
}

export function rollDie(sides: number, rng: Rng): number {
  return Math.floor(rng() * sides) + 1;
}

export interface Roll { sides: number; rolls: number[]; bonus: number; total: number }

/** Rolls dice. `times` multiplies the dice but not the bonus, as critical hits do. */
export function rollDice(spec: DiceSpec, rng: Rng, times = 1): Roll {
  const rolls = Array.from({ length: spec.count * times }, () => rollDie(spec.sides, rng));
  return { sides: spec.sides, rolls, bonus: spec.bonus, total: rolls.reduce((a, b) => a + b, spec.bonus) };
}

export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

/** Picks different entries of a list at random. */
export function sample<T>(list: readonly T[], count: number, rng: Rng): T[] {
  const left = [...list];
  return Array.from({ length: Math.min(count, left.length) }, () => left.splice(Math.floor(rng() * left.length), 1)[0]);
}
