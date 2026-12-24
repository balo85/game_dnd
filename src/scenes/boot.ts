import Phaser from 'phaser';
import type { GameContext } from '../core/context';
import { openingScene } from '../core/shortcuts';

const WALK_ROWS = ['down', 'left', 'right', 'up'];

/** Loads the manifest images and every monster sprite, then registers the animations. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload(): void {
    const { assets, data } = this.registry.get('ctx') as GameContext;
    for (const [key, path] of Object.entries(assets.images)) this.load.image(key, path);
    for (const m of Object.values(data.monsters)) this.load.image(m.id, m.sprite);
    for (const [key, s] of Object.entries(assets.sheets)) this.load.spritesheet(key, s.path, { frameWidth: s.frameWidth, frameHeight: s.frameHeight });
  }

  create(): void {
    const { assets, data } = this.registry.get('ctx') as GameContext;
    for (const id of Object.keys(data.monsters)) this.addMapSprite(id);
    for (const [key, s] of Object.entries(assets.sheets)) {
      if (s.walk) {
        WALK_ROWS.forEach((dir, row) => this.anims.create({ key: `${key}_${dir}`, frames: this.anims.generateFrameNumbers(key, { start: row * 4, end: row * 4 + 3 }), frameRate: s.fps, repeat: -1 }));
        continue;
      }
      this.anims.create({ key, frames: this.anims.generateFrameNumbers(key), frameRate: s.fps, repeat: -1 });
    }
    this.scene.start(openingScene(data));
  }

  /** Derives the half-size map sprite, so a monster needs only its one 64x64 PNG. */
  private addMapSprite(id: string): void {
    const source = this.textures.get(id).getSourceImage() as HTMLImageElement;
    const { width: w, height: hgt } = source;
    const full = new OffscreenCanvas(w, hgt).getContext('2d')!;
    full.drawImage(source, 0, 0);
    const from = full.getImageData(0, 0, w, hgt).data;
    const texture = this.textures.createCanvas(`${id}_map`, w / 2, hgt / 2)!;
    const out = texture.context.createImageData(w / 2, hgt / 2);
    for (let y = 0; y < hgt / 2; y++) for (let x = 0; x < w / 2; x++) {
      const block = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => ((y * 2 + j) * w + x * 2 + i) * 4).filter((i) => from[i + 3] > 127);
      if (block.length < 2) continue;
      const at = (y * (w / 2) + x) * 4;
      for (let c = 0; c < 3; c++) out.data[at + c] = block.reduce((sum, i) => sum + from[i + c], 0) / block.length;
      out.data[at + 3] = 255;
    }
    texture.context.putImageData(out, 0, 0);
    texture.refresh();
  }
}
