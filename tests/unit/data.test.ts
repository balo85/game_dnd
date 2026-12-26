import { existsSync, globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { AbilityDef, BiomeDef, ItemDef, MapDef } from '../../src/rules/data';
import { RUNES } from '../../src/rules/minigames';
import type { AssetManifest, StoryData } from '../../src/core/context';
import { EPITAPHS, PET_NAMES } from '../../src/core/memorial';
import { PROBLEMS } from '../../src/core/cloud';
import { PRIVACY_PARTS } from '../../src/ui/account';

const read = <T>(path: string): T => JSON.parse(readFileSync(`public/${path}`, 'utf8')) as T;
const assets = read<AssetManifest>('data/assets.json');
const stories = ['prologue', 'epilogue'].map((f) => read<StoryData>(`data/${f}.json`));
const locale = read<Record<string, string>>('locales/it.json');
const tables = ['classes', 'items', 'monsters', 'biomes'].map((f) => read<Record<string, unknown>[]>(`data/${f}.json`));
const monsters = tables[2] as { id: string; sprite: string }[];
const extra = ['dialogue', 'world_map'].map((f) => read<unknown>(`data/${f}.json`));
const maps = globSync('public/data/maps/*.json').map((f) => JSON.parse(readFileSync(f, 'utf8')) as MapDef);

/** Values of every "*_key" field, at any depth. */
function textKeys(node: unknown): string[] {
  if (Array.isArray(node)) return node.flatMap(textKeys);
  if (!node || typeof node !== 'object') return [];
  return Object.entries(node).flatMap(([k, v]) => (k.endsWith('_key') ? [String(v)] : textKeys(v)));
}

describe('game data', () => {
  it('points every manifest entry at a real file', () => {
    const files = [...Object.values(assets.images), ...Object.values(assets.sheets).map((s) => s.path), ...Object.values(assets.sfx), ...monsters.map((m) => m.sprite),
      ...Object.values(assets.music).flatMap((m) => [`${m}.ogg`, `${m}.mp3`])];
    expect(files.filter((f) => !existsSync(`public/${f}`))).toEqual([]);
  });

  it('uses only known assets, texts and pages in the stories', () => {
    for (const s of stories.flatMap((story) => story.slides)) {
      expect(s.pages.length).toBeGreaterThan(0);
      for (const key of s.pages) expect(locale).toHaveProperty([key]);
      for (const l of s.layers) expect(l.key in assets.images || l.key in assets.sheets || monsters.some((m) => m.id === l.key), l.key).toBe(true);
      for (const e of s.sounds ?? []) expect(assets.sfx).toHaveProperty(e.key);
      if (s.music) expect(assets.music).toHaveProperty(s.music);
      const pages = [...s.layers.flatMap((l) => [l.page ?? 0, l.to?.page ?? 0]), ...(s.effects ?? []).map((e) => e.page), ...(s.sounds ?? []).map((e) => e.page)];
      expect(Math.max(...pages)).toBeLessThan(s.pages.length);
    }
  });

  it('draws maps only with known art', () => {
    for (const m of maps) {
      for (const row of m.rows) for (const c of row) expect(m.legend).toHaveProperty([c]);
      const keys = [...m.objects.map((o) => o.key), ...Object.values(m.legend).flatMap((l) => (l.over ? [l.over] : []))];
      expect(keys.filter((k) => !(k in assets.images) && !(k in assets.sheets))).toEqual([]);
    }
  });

  it('gives every biome its art, music and key item', () => {
    for (const b of tables[3] as unknown as BiomeDef[]) {
      expect(Boolean(b.map) !== Boolean(b.generator), b.id).toBe(true);
      const over = [...Object.values({ ...b.generator?.legend, ...b.legend }).flatMap((l) => l.over ?? []), ...(b.generator?.throne ? [b.generator.throne.object] : [])];
      const ground = ['grass_1', 'grass_2', 'grass_3', 'path_1', 'path_2', 'edge_n', 'edge_e', 'edge_s', 'edge_w'].map((k) => b.tiles + k);
      const item = (tables[1] as unknown as ItemDef[]).find((i) => i.id === b.quest_item);
      if (b.quest_item) expect(item?.type).toBe('quest');
      if (b.quest_item && !b.boss) expect(b).toMatchObject({ found_key: expect.any(String), locked_key: expect.any(String) });
      for (const k of [...over, ...ground, ...(b.battle_background ? [b.battle_background] : []), ...(item ? [item.sprite!] : [])]) expect(assets.images).toHaveProperty(k);
      for (const k of [b.bgm, ...(b.battle_bgm ? [b.battle_bgm] : [])]) expect(assets.music).toHaveProperty(k);
      for (const m of [...(b.grass_encounters?.pool ?? []), ...(b.generator?.spawn_pool ?? [])]) expect(monsters.some((x) => x.id === m.monster), m.monster).toBe(true);
    }
  });

  it('gives every item an icon', () => {
    for (const i of tables[1] as unknown as ItemDef[]) expect(assets.images, i.id).toHaveProperty(i.sprite!);
  });

  it('translates every key used in code and has no unused keys', () => {
    const code = globSync('src/**/*.ts').map((f) => readFileSync(f, 'utf8')).join('\n');
    const used = new Set([...code.matchAll(/'((?:ui|app|prologue|world|combat)\.[a-z0-9_.]+)'/g)].map((m) => m[1]));
    // Prefix of the question about releasing a pet, not a text.
    used.delete('combat.release');
    // Keys built from a rule result.
    for (const part of ['title', 'body', 'confirm', 'cancel']) used.add(`combat.release.${part}`);
    for (const r of ['critical', 'fumble', 'hit', 'miss']) used.add(`combat.result.${r}`);
    for (const q of ['ruined', 'flawed', 'standard', 'masterwork']) used.add(`ui.work.result.${q}`);
    for (let n = 1; n <= RUNES; n++) used.add(`ui.enchant.rune.${n}`);
    for (const side of ['player', 'enemy']) used.add(`combat.initiative.${side}`);
    for (const mode of ['in', 'up']) for (const part of ['title', 'send', 'other']) used.add(`ui.sign_${mode}.${part}`);
    for (const part of PRIVACY_PARTS) for (const p of ['title', 'text']) used.add(`ui.privacy.${part}.${p}`);
    for (let n = 1; n <= PET_NAMES; n++) used.add(`ui.graves.name.${n}`);
    for (let n = 1; n <= EPITAPHS; n++) used.add(`ui.graves.epitaph.${n}`);
    for (const mode of ['save', 'load']) used.add(`ui.saves.${mode}_title`);
    for (const code of PROBLEMS) used.add(`error.cloud.${code}`);
    for (const k of textKeys([tables, maps, extra])) used.add(k);
    // Labels built from ids and tags in the data.
    const [classes, items] = tables;
    for (const a of Object.keys(classes[0].stats as object)) used.add(`stat.${a}`);
    for (const s of ['weapon', 'head', 'chest', 'boots', 'ring', 'backpack']) used.add(`slot.${s}`);
    for (const m of tables[2]) {
      used.add(`monster_type.${m.type as string}`);
      for (const d of [...(m.weaknesses as string[]), ...(m.attacks as { type: string }[]).map((a) => a.type)]) used.add(`damage.${d}`);
    }
    for (const c of classes) for (const type of c.tame_types as string[]) used.add(`monster_type.${type}`);
    if ((tables[2] as { attacks: { poison_dc?: number }[] }[]).some((m) => m.attacks.some((a) => a.poison_dc))) used.add('damage.poison');
    for (const i of items) if (i.damage_type) used.add(`damage.${i.damage_type as string}`);
    for (const i of items as unknown as ItemDef[]) if (i.throw) used.add(`damage.${i.throw.damage_type}`);
    for (const c of classes) for (const a of c.abilities as AbilityDef[]) if (a.effect?.kind === 'spell_attack') for (const d of a.effect.damage_types) {
      used.add(`damage.${d}`);
      expect(assets.images).toHaveProperty(`spell_${d}`);
    }
    for (const s of stories.flatMap((story) => story.slides)) for (const p of s.pages) used.add(p);
    expect([...used].filter((k) => !(k in locale))).toEqual([]);
    expect(Object.keys(locale).filter((k) => !used.has(k))).toEqual([]);
  });
});
