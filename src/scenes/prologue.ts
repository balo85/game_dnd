import Phaser from 'phaser';
import type { Slide, SlideLayer } from '../core/context';
import { currentSession } from '../core/session';
import { StoryScreen } from '../ui/story';
import { PrologueEndScreen } from '../ui/title';
import { BackdropScene } from './base';

const FADE_MS = 380;

/** Plays the slides described in data/prologue.json. */
export class PrologueScene extends BackdropScene {
  private story!: StoryScreen;
  private slideIndex = 0;
  private page = 0;
  private busy = false;
  private objects: { layer: SlideLayer; sprite: Phaser.GameObjects.Sprite }[] = [];
  private shade!: Phaser.GameObjects.Rectangle;

  constructor() {
    super('prologue');
  }

  create(): void {
    this.setup();
    this.busy = false;
    this.story = new StoryScreen(this.ctx, {
      onAdvance: () => this.advance(),
      onSkip: () => this.finish(),
      setPaused: (paused) => (paused ? this.scene.pause() : this.scene.resume()),
    });
    this.ctx.ui.reset(this.story);
    this.openSlide(0);
  }

  override update(_time: number, delta: number): void {
    if (!this.busy) this.story.update((delta / 1000) * this.ctx.settings.value.speed);
  }

  private get slide(): Slide {
    return this.ctx.prologue.slides[this.slideIndex];
  }

  private advance(): void {
    if (this.busy) return;
    if (this.page + 1 < this.slide.pages.length) {
      this.openPage(this.page + 1);
    } else if (this.slideIndex + 1 < this.ctx.prologue.slides.length) {
      this.fadeOut(() => this.openSlide(this.slideIndex + 1));
    } else this.finish();
  }

  private fadeOut(then: () => void): void {
    this.busy = true;
    const cam = this.cameras.main;
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, then);
    cam.fadeOut(FADE_MS / this.ctx.settings.value.speed);
  }

  private finish(): void {
    if (this.busy) return;
    this.fadeOut(() => {
      const session = currentSession();
      if (session) session.prologueSeen = true;
      this.scene.start('prologue-end');
    });
  }

  private openSlide(index: number): void {
    this.tweens.killAll();
    this.time.removeAllEvents();
    this.children.removeAll(true);
    this.slideIndex = index;
    this.busy = false;
    const { slide } = this;
    if (slide.music) this.ctx.audio.playMusic(slide.music);
    this.objects = slide.layers.map((layer) => ({ layer, sprite: this.addLayer(layer) }));
    if (slide.particles) this.emitter(slide.particles);
    this.shade = this.add.rectangle(0, 0, 360, 640, 0x05020c).setOrigin(0).setAlpha(0);
    this.cameras.main.resetFX().fadeIn(FADE_MS / this.ctx.settings.value.speed);
    this.openPage(0);
  }

  private addLayer(layer: SlideLayer): Phaser.GameObjects.Sprite {
    const s = this.add.sprite(layer.x ?? 0, layer.y ?? 0, layer.key).setOrigin(0.5, 1);
    if (layer.backdrop) s.setOrigin(0).setPosition(0, 0);
    s.setScale(layer.scale ?? 1).setAlpha(layer.alpha ?? 1).setFlipX(layer.flip ?? false).setVisible(false);
    if (layer.add) s.setBlendMode('ADD');
    if (this.anims.exists(layer.key)) s.play({ key: layer.key, startFrame: (layer.x ?? 0) % 8 });
    return s;
  }

  private openPage(page: number): void {
    this.page = page;
    this.story.show(this.slide.pages[page]);
    for (const { layer, sprite } of this.objects) {
      if ((layer.page ?? 0) === page) this.enter(layer, sprite);
      if (layer.to?.page === page) {
        const { ms, x, y, alpha, scale } = layer.to;
        this.tweens.killTweensOf(sprite);
        const target = Object.fromEntries(Object.entries({ x, y, alpha, scale }).filter(([, v]) => v !== undefined));
        this.tweens.add({ targets: sprite, ...target, duration: ms, ease: 'Sine.inOut' });
      }
    }
    for (const e of this.slide.effects ?? []) if (e.page === page) this.time.delayedCall(e.delay ?? 0, () => this.effect(e.type));
    for (const s of this.slide.sounds ?? []) if (s.page === page) this.ctx.audio.playSfx(s.key);
  }

  private enter(layer: SlideLayer, s: Phaser.GameObjects.Sprite): void {
    s.setVisible(true);
    const alpha = layer.alpha ?? 1;
    const scale = layer.scale ?? 1;
    const from = {
      fade: { alpha: 0 }, grow: { scale: 0, alpha: 0 }, rise: { y: s.y + 34, alpha: 0 },
      fromLeft: { x: s.x - 90, alpha: 0 }, fromRight: { x: s.x + 90, alpha: 0 },
    };
    if (!layer.enter) {
      this.idle(layer, s);
      return;
    }
    const to = { x: s.x, y: s.y, alpha, scale };
    s.setState('entering');
    Object.assign(s, from[layer.enter]);
    if ('scale' in from[layer.enter]) s.setScale(0);
    this.tweens.add({ targets: s, ...to, delay: layer.delay ?? 0, duration: 700, ease: 'Cubic.out', onComplete: () => this.idle(layer, s) });
  }

  private idle(layer: SlideLayer, s: Phaser.GameObjects.Sprite): void {
    if (this.calm) return;
    const loop = { targets: s, yoyo: true, repeat: -1, ease: 'Sine.inOut' };
    const alpha = layer.alpha ?? 1;
    const scale = layer.scale ?? 1;
    if (layer.drift) this.tweens.add({ ...loop, y: -layer.drift, duration: 6000 });
    if (layer.idle === 'float') this.tweens.add({ ...loop, y: s.y - 6, duration: 1300 });
    if (layer.idle === 'pulse') this.tweens.add({ ...loop, alpha: alpha * 0.6, duration: 900 });
    if (layer.idle === 'breathe') this.tweens.add({ ...loop, scaleY: scale * 1.015, duration: 1400 });
    if (layer.idle === 'hop') this.tweens.add({ ...loop, y: s.y - 4, duration: 230, repeatDelay: 420, delay: (s.x * 7) % 500, ease: 'Quad.out' });
  }

  private effect(type: 'shake' | 'flash' | 'darken'): void {
    const speed = this.ctx.settings.value.speed;
    if (type === 'darken') this.tweens.add({ targets: this.shade, alpha: 0.5, duration: 900 });
    else if (this.calm) return;
    else if (type === 'shake') this.cameras.main.shake(600 / speed, 0.008);
    else this.cameras.main.flash(350 / speed, 225, 190, 255);
  }
}

/** Resting view of the burning village behind the closing card. */
export class PrologueEndScene extends BackdropScene {
  constructor() {
    super('prologue-end');
  }

  create(): void {
    for (const key of ['sky_fire', 'hills_fire', 'village_fire']) this.add.image(0, 0, key).setOrigin(0);
    this.emitter('embers');
    this.setup();
    this.cameras.main.fadeIn(FADE_MS);
    this.ctx.ui.reset(new PrologueEndScreen(this.ctx, () => this.scene.start('prologue'), () => this.scene.start('title')));
  }
}
