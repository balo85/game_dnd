import { existsSync, globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { AssetManifest, PrologueData } from '../../src/core/context';

const read = <T>(path: string): T => JSON.parse(readFileSync(`public/${path}`, 'utf8')) as T;
const assets = read<AssetManifest>('data/assets.json');
const prologue = read<PrologueData>('data/prologue.json');
const locale = read<Record<string, string>>('locales/it.json');

describe('game data', () => {
  it('points every manifest entry at a real file', () => {
    const files = [...Object.values(assets.images), ...Object.values(assets.sheets).map((s) => s.path), ...Object.values(assets.sfx),
      ...Object.values(assets.music).flatMap((m) => [`${m}.ogg`, `${m}.mp3`])];
    expect(files.filter((f) => !existsSync(`public/${f}`))).toEqual([]);
  });

  it('uses only known assets, texts and pages in the prologue', () => {
    for (const s of prologue.slides) {
      expect(s.pages.length).toBeGreaterThan(0);
      for (const key of s.pages) expect(locale).toHaveProperty([key]);
      for (const l of s.layers) expect(l.key in assets.images || l.key in assets.sheets, l.key).toBe(true);
      for (const e of s.sounds ?? []) expect(assets.sfx).toHaveProperty(e.key);
      if (s.music) expect(assets.music).toHaveProperty(s.music);
      const pages = [...s.layers.flatMap((l) => [l.page ?? 0, l.to?.page ?? 0]), ...(s.effects ?? []).map((e) => e.page), ...(s.sounds ?? []).map((e) => e.page)];
      expect(Math.max(...pages)).toBeLessThan(s.pages.length);
    }
  });

  it('translates every key used in code and has no unused keys', () => {
    const code = globSync('src/**/*.ts').map((f) => readFileSync(f, 'utf8')).join('\n');
    const used = new Set([...code.matchAll(/'((?:ui|app|prologue)\.[a-z0-9_.]+)'/g)].map((m) => m[1]));
    prologue.slides.forEach((s) => s.pages.forEach((p) => used.add(p)));
    expect([...used].filter((k) => !(k in locale))).toEqual([]);
    expect(Object.keys(locale).filter((k) => !used.has(k))).toEqual([]);
  });
});
