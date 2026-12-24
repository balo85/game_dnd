import '@fontsource/jersey-15/latin-400.css';
import '@fontsource/pixelify-sans/latin-700.css';
import './styles.css';
import Phaser from 'phaser';
import { AudioManager } from './core/audio';
import type { AssetManifest, GameContext, StoryData } from './core/context';
import { loadLocale, t } from './core/i18n';
import { InputManager } from './core/input';
import { STAGE_WIDTH } from './core/layout';
import { SettingsStore } from './core/settings';
import type { GameData } from './core/session';
import { withVariants } from './rules/crafting';
import type { BiomeDef, ItemDef, MapDef, RecipeDef } from './rules/data';
import { BootScene } from './scenes/boot';
import { CombatScene } from './scenes/combat';
import { OverworldScene } from './scenes/overworld';
import { EpilogueScene, PrologueScene } from './scenes/prologue';
import { TitleScene } from './scenes/title';
import { h } from './ui/dom';
import { Shell } from './ui/shell';
import { UiStack } from './ui/stack';

async function json<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

async function table<T extends { id: string }>(name: string): Promise<Record<string, T>> {
  return Object.fromEntries((await json<T[]>(`data/${name}.json`)).map((row) => [row.id, row]));
}

async function loadGameData(): Promise<GameData> {
  const [classes, items, monsters, biomes, recipes, nodes, patterns] = await Promise.all([table('classes'), table<ItemDef>('items'), table('monsters'), table<BiomeDef>('biomes'), table<RecipeDef>('recipes'), table('nodes'), table('patterns')]);
  const maps = Object.fromEntries(await Promise.all(Object.values(biomes).flatMap((b) => b.map ?? []).map(async (m) => [m, await json<MapDef>(`data/maps/${m}.json`)])));
  const [dialogue, places, { xp: levels }] = await Promise.all([json('data/dialogue.json'), json('data/world_map.json'), json<{ xp: number[] }>('data/levels.json')]);
  return { classes, items: withVariants(items, Object.values(recipes)), monsters, biomes, recipes, nodes, patterns, maps, dialogue, places, levels } as GameData;
}

async function start(root: HTMLElement): Promise<void> {
  await loadLocale();
  document.title = t('app.title');
  const loading = h('p', 'loading', { role: 'status' }, t('app.loading'));
  root.append(loading);
  let assets: AssetManifest;
  let prologue: StoryData;
  let epilogue: StoryData;
  let data: GameData;
  try {
    [assets, prologue, epilogue, data] = await Promise.all([json<AssetManifest>('data/assets.json'), json<StoryData>('data/prologue.json'), json<StoryData>('data/epilogue.json'), loadGameData(), document.fonts.load('16px "Jersey 15"'), document.fonts.load('700 16px "Pixelify Sans"')]);
  } catch (err) {
    loading.textContent = t('app.load_error');
    throw err;
  }
  loading.remove();

  const settings = new SettingsStore();
  const input = new InputManager();
  const audio = new AudioManager(settings, assets);
  const shell = new Shell(root, settings, input);
  const ui = new UiStack(shell.uiRoot);
  const ctx: GameContext = { assets, prologue, epilogue, data, settings, input, audio, ui };

  input.pressed.on((e) => {
    if (e.action === 'speed') {
      settings.toggleSpeed();
      audio.playSfx('ui_move');
    } else ui.dispatch(e);
  });

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: shell.canvasHost,
    width: STAGE_WIDTH,
    height: shell.layout.height,
    backgroundColor: '#0a0814',
    pixelArt: true,
    banner: false,
    scale: { mode: Phaser.Scale.NONE },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    audio: { noAudio: true },
    callbacks: { preBoot: (g) => g.registry.set('ctx', ctx) },
    scene: [BootScene, TitleScene, PrologueScene, EpilogueScene, OverworldScene, CombatScene],
  });
  game.events.on('step', (_time: number, delta: number) => {
    input.update();
    ui.update((delta / 1000) * settings.value.speed);
  });
  shell.resized.on((l) => game.scale.resize(STAGE_WIDTH, l.height));
}

void start(document.getElementById('app')!);
