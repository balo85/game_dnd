import type { AudioManager } from './audio';
import type { InputManager } from './input';
import type { OfflineCopy } from './offline';
import type { Saves } from './saves';
import type { SettingsStore } from './settings';
import type { GameData } from './session';
import type { BiomeDef } from '../rules/data';
import type { UiStack } from '../ui/stack';

export interface SheetDef { path: string; frameWidth: number; frameHeight: number; fps: number; /** Rows are down, left, right and up walk cycles. */ walk?: boolean }
export interface AssetManifest {
  images: Record<string, string>;
  sheets: Record<string, SheetDef>;
  music: Record<string, string>;
  sfx: Record<string, string>;
}

/** Services shared by scenes and screens. */
export interface GameContext {
  assets: AssetManifest;
  prologue: StoryData;
  epilogue: StoryData;
  data: GameData;
  settings: SettingsStore;
  input: InputManager;
  audio: AudioManager;
  ui: UiStack;
  saves: Saves;
  offline: OfflineCopy;
}

export type EnterMotion = 'fade' | 'grow' | 'rise' | 'fromLeft' | 'fromRight';
export type IdleMotion = 'float' | 'pulse' | 'breathe' | 'hop';

/** `x`/`y` are the bottom centre of a layer on the 360x640 backdrop. */
export interface SlideLayer {
  key: string;
  backdrop?: boolean;
  drift?: number;
  x?: number;
  y?: number;
  scale?: number;
  alpha?: number;
  flip?: boolean;
  add?: boolean;
  /** Text page on which the layer appears; 0 when omitted. */
  page?: number;
  enter?: EnterMotion;
  delay?: number;
  idle?: IdleMotion;
  to?: { page: number; ms: number; x?: number; y?: number; alpha?: number; scale?: number };
}
export interface Slide {
  id: string;
  music?: string;
  particles?: BiomeDef['particles'];
  pages: string[];
  layers: SlideLayer[];
  effects?: { page: number; type: 'shake' | 'flash' | 'darken'; delay?: number }[];
  sounds?: { page: number; key: string }[];
}
export interface StoryData { slides: Slide[] }
