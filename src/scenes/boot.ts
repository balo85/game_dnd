import Phaser from 'phaser';
import type { GameContext } from '../core/context';

/** Loads every image in the manifest and registers one looping animation per sheet. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload(): void {
    const { assets } = this.registry.get('ctx') as GameContext;
    for (const [key, path] of Object.entries(assets.images)) this.load.image(key, path);
    for (const [key, s] of Object.entries(assets.sheets)) this.load.spritesheet(key, s.path, { frameWidth: s.frameWidth, frameHeight: s.frameHeight });
  }

  create(): void {
    const { assets } = this.registry.get('ctx') as GameContext;
    for (const [key, s] of Object.entries(assets.sheets)) {
      this.anims.create({ key, frames: this.anims.generateFrameNumbers(key), frameRate: s.fps, repeat: -1 });
    }
    this.scene.start('title');
  }
}
