import Phaser from 'phaser';
import type { GameContext } from '../core/context';
import type { BiomeDef } from '../rules/data';
import { STAGE_MAX_HEIGHT, STAGE_WIDTH } from '../core/layout';

export type ParticleKind = BiomeDef['particles'];

const PARTICLES: Record<ParticleKind, Phaser.Types.GameObjects.Particles.ParticleEmitterConfig> = {
  fireflies: { x: { min: 0, max: 360 }, y: { min: 400, max: 500 }, lifespan: 4200, frequency: 260, speedX: { min: -7, max: 7 }, speedY: { min: -9, max: 3 }, alpha: { onEmit: () => 0, onUpdate: (_p, _k, u) => Math.sin(u * Math.PI) }, tint: [0xffe27a, 0xc8f07a], scale: { min: 0.5, max: 1 } },
  ash: { x: { min: -30, max: 360 }, y: { min: 180, max: 460 }, lifespan: 4000, frequency: 90, speedX: { min: 8, max: 26 }, speedY: { min: -4, max: 16 }, alpha: { start: 0.8, end: 0 }, tint: [0xc080f0, 0x8868a8, 0xe0c0ff], scale: { min: 0.5, max: 1 } },
  motes: { x: { min: 150, max: 320 }, y: { min: 340, max: 470 }, lifespan: 3600, frequency: 160, speedX: { min: -4, max: 4 }, speedY: { min: -12, max: -3 }, alpha: { onEmit: () => 0, onUpdate: (_p, _k, u) => Math.sin(u * Math.PI) * 0.9 }, tint: [0xffe0a0, 0xffb060], scale: { min: 0.5, max: 1 } },
  embers: { x: { min: 0, max: 360 }, y: { min: 430, max: 520 }, lifespan: 3400, frequency: 55, speedX: { min: -14, max: 22 }, speedY: { min: -70, max: -24 }, alpha: { start: 1, end: 0 }, tint: [0xffd257, 0xf58a2a, 0xd8431f], scale: { min: 0.5, max: 1.4 } },
  snow: { x: { min: -30, max: 380 }, y: { min: -10, max: 600 }, lifespan: 5000, frequency: 60, speedX: { min: -26, max: -6 }, speedY: { min: 18, max: 42 }, alpha: { onEmit: () => 0, onUpdate: (_p, _k, u) => Math.sin(u * Math.PI) }, tint: [0xffffff, 0xd0e4ff], scale: { min: 0.5, max: 1.3 } },
  mist: { x: { min: -60, max: 360 }, y: { min: 300, max: 600 }, lifespan: 7000, frequency: 260, speedX: { min: 5, max: 16 }, speedY: { min: -2, max: 2 }, alpha: { onEmit: () => 0, onUpdate: (_p, _k, u) => Math.sin(u * Math.PI) * 0.4 }, tint: [0xc8d8d8, 0xa8b8d0], scale: { min: 1.2, max: 2.4 } },
  sand: { x: { min: -60, max: 300 }, y: { min: 0, max: 620 }, lifespan: 2600, frequency: 60, speedX: { min: 60, max: 130 }, speedY: { min: -4, max: 14 }, alpha: { onEmit: () => 0, onUpdate: (_p, _k, u) => Math.sin(u * Math.PI) * 0.8 }, tint: [0xf8d890, 0xe0b060], scale: { min: 0.4, max: 1 } },
};

/** Backdrop art is 360x640. Shorter stages show the lower part, where the action is. */
export function backdropScroll(stageHeight: number): number {
  return Math.round((STAGE_MAX_HEIGHT - stageHeight) * 0.89);
}

/** Scene that shares the game services and follows the game speed setting. */
export abstract class GameScene extends Phaser.Scene {
  protected ctx!: GameContext;
  protected readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  protected setup(): void {
    this.ctx = this.registry.get('ctx') as GameContext;
    const speed = (): void => {
      const s = this.ctx.settings.value.speed;
      this.tweens.timeScale = s;
      this.time.timeScale = s;
      this.anims.globalTimeScale = s;
    };
    const resize = (): void => {
      this.cameras.main.setSize(STAGE_WIDTH, this.scale.height);
      this.onStageResize();
    };
    const off = this.ctx.settings.changed.on(speed);
    this.scale.on('resize', resize);
    this.events.once('shutdown', () => {
      off();
      this.scale.off('resize', resize);
    });
    speed();
    resize();
  }

  protected onStageResize(): void {}

  protected emitter(kind: ParticleKind, over: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig = {}): Phaser.GameObjects.Particles.ParticleEmitter {
    return this.add.particles(0, 0, kind === 'mist' ? 'mist' : 'spark', { ...PARTICLES[kind], advance: 2500, ...over });
  }
}

/** Scene staged on a 360x640 backdrop. */
export abstract class BackdropScene extends GameScene {
  protected override onStageResize(): void {
    this.cameras.main.setScroll(0, backdropScroll(this.scale.height));
  }
}
