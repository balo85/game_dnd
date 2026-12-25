import { endSession, startSession } from '../core/session';
import { TitleScreen } from '../ui/title';
import { BackdropScene } from './base';

export class TitleScene extends BackdropScene {
  private relic?: Phaser.GameObjects.Container;

  constructor() {
    super('title');
  }

  create(): void {
    this.relic = undefined;
    for (const key of ['sky_night', 'hills_night', 'village_night']) this.add.image(0, 0, key).setOrigin(0);
    const glow = this.add.image(0, 0, 'glow_warm').setBlendMode('ADD').setAlpha(0.55);
    this.relic = this.add.container(180, 0, [glow, this.add.image(0, 0, 'heart_of_aethel')]).setScrollFactor(0);
    this.emitter('fireflies');
    this.setup();
    if (!this.calm) {
      this.tweens.add({ targets: glow, scale: 1.15, alpha: 0.75, duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    this.cameras.main.fadeIn(500);
    endSession();
    this.ctx.saves.release();
    this.ctx.audio.playMusic('title');
    this.ctx.ui.reset(new TitleScreen(this.ctx, {
      onNew: () => {
        startSession(this.ctx.data);
        this.scene.start('prologue');
      },
      onLoaded: () => this.scene.start('overworld'),
    }));
  }

  protected override onStageResize(): void {
    super.onStageResize();
    this.relic?.setY(Math.round(this.scale.height * 0.36));
  }
}
