import type { Direction } from '../core/input';
import { currentSession, MAX_LEVEL, type Session } from '../core/session';
import type { BiomeDef } from '../rules/data';
import { GridMap, rollGrassEncounter, STEP } from '../rules/world';
import { DialogScreen } from '../ui/menu';
import { MessageScreen, WorldScreen } from '../ui/world';
import { GameScene } from './base';

const STEP_MS = 190;
const WANDER_RANGE = 2;
/** Grass steps after a fight during which nothing attacks. */
const GRACE_STEPS = 3;
const ENTITY_DEPTH = 10;

interface Roamer { spawnId: string; monster: string; x: number; y: number; homeX: number; homeY: number; sprite: Phaser.GameObjects.Container; nextMove: number }

export interface CombatRequest { monster: string; spawnId: string | null }

/** Walkable biome map with visible monsters and tall-grass encounters. */
export class OverworldScene extends GameScene {
  private session!: Session;
  private biome!: BiomeDef;
  private map!: GridMap;
  private hud!: WorldScreen;
  private hero!: Phaser.GameObjects.Sprite;
  private shadow!: Phaser.GameObjects.Ellipse;
  private roamers: Roamer[] = [];
  private queued: Direction | null = null;
  private moving = false;
  private leaving = false;
  private grace = GRACE_STEPS;
  private clock = 0;

  constructor() {
    super('overworld');
  }

  create(): void {
    this.setup();
    this.session = currentSession();
    const { data } = this.ctx;
    this.biome = data.biomes[this.session.position.biome];
    this.map = new GridMap(data.maps[this.biome.map]);
    this.moving = this.leaving = false;
    this.queued = null;
    this.grace = GRACE_STEPS;
    this.clock = 0;

    this.drawMap();
    this.spawnHero();
    this.roamers = this.map.def.spawns.filter((s) => !this.session.defeated.includes(s.id)).map((s) => this.spawnMonster(s));

    const { tile_size: size } = this.map.def;
    this.cameras.main.setBounds(0, 0, this.map.width * size, this.map.height * size).startFollow(this.hero, true).fadeIn(300);
    if (!this.calm) this.emitter('embers').setScrollFactor(0).setDepth(5000).setFrequency(160);

    this.hud = new WorldScreen(this.ctx, {
      onDirection: (d) => { this.queued = d; },
      onInteract: () => this.interact(),
      onQuit: () => this.scene.start('title'),
      setPaused: (paused) => (paused ? this.scene.pause() : this.scene.resume()),
    });
    this.hud.refresh(this.session);
    this.ctx.ui.reset(this.hud);
    this.ctx.audio.playMusic(this.biome.bgm);
    this.time.delayedCall(350, () => this.greet());
  }

  override update(_time: number, delta: number): void {
    if (this.leaving) return;
    this.clock += delta * this.ctx.settings.value.speed;
    for (const r of this.roamers) if (this.clock >= r.nextMove) this.wander(r);
    const view = this.cameras.main.worldView;
    this.hud.trackHero(this.hero.x - view.x, this.hero.y - view.y);
    if (this.moving) return;
    const direction = this.ctx.input.heldDirection() ?? this.queued;
    this.queued = null;
    if (direction) this.step(direction);
    else this.hero.anims.stop();
  }

  private greet(): void {
    const s = this.session;
    if (!s.introSeen) {
      s.introSeen = true;
      this.ctx.ui.push(new MessageScreen(this.ctx, ['world.intro.1', 'world.intro.2', 'world.intro.3']));
    } else if (s.justRespawned) {
      s.justRespawned = false;
      this.ctx.ui.push(new MessageScreen(this.ctx, ['world.respawn']));
    } else if (s.level >= MAX_LEVEL && !s.levelUpSeen) {
      s.levelUpSeen = true;
      this.ctx.ui.push(new DialogScreen(this.ctx, {
        title: 'ui.level_up.title', body: 'ui.level_up.body', confirm: 'ui.level_up.continue', cancel: 'ui.level_up.title_menu',
        onConfirm: () => {}, onCancel: () => this.scene.start('title'),
      }));
    }
  }

  // --- Movement ---

  private step(direction: Direction): void {
    const pos = this.session.position;
    pos.facing = direction;
    const [dx, dy] = STEP[direction];
    const x = pos.x + dx;
    const y = pos.y + dy;
    this.hero.play(`${this.heroSheet}_${direction}`, true);
    const roamer = this.roamerAt(x, y);
    if (roamer) {
      this.startCombat(roamer.monster, roamer.spawnId);
      return;
    }
    if (this.map.blocked(x, y)) {
      this.hero.anims.stop();
      this.hero.setFrame(this.idleFrame(direction));
      this.hud.refresh(this.session);
      return;
    }
    this.moving = true;
    // The tile is taken at once, so a monster cannot walk into it meanwhile.
    pos.x = x;
    pos.y = y;
    const to = this.feet(x, y);
    this.tweens.add({
      targets: [this.hero, this.shadow], x: to.x, y: to.y, duration: STEP_MS,
      onUpdate: () => this.hero.setDepth(ENTITY_DEPTH + this.hero.y),
      onComplete: () => this.arrive(),
    });
  }

  private arrive(): void {
    this.moving = false;
    this.hero.setDepth(ENTITY_DEPTH + this.hero.y);
    this.hud.refresh(this.session);
    const { x, y } = this.session.position;
    if (!this.map.hidesMonsters(x, y) || this.grace-- > 0) return;
    const monster = rollGrassEncounter(this.biome, this.session.rng);
    if (monster) this.startCombat(monster, null);
  }

  private interact(): void {
    if (this.moving || this.leaving) return;
    const { x, y, facing } = this.session.position;
    const [dx, dy] = STEP[facing];
    const roamer = this.roamerAt(x + dx, y + dy);
    if (roamer) {
      this.startCombat(roamer.monster, roamer.spawnId);
      return;
    }
    const text = this.map.examineAt(x + dx, y + dy);
    if (text) this.ctx.ui.push(new MessageScreen(this.ctx, [text]));
  }

  private startCombat(monster: string, spawnId: string | null): void {
    this.leaving = true;
    this.hero.anims.stop();
    this.ctx.audio.playSfx('encounter');
    this.ctx.audio.playMusic(this.biome.battle_bgm);
    const cam = this.cameras.main;
    const speed = this.ctx.settings.value.speed;
    if (!this.calm) cam.flash(180 / speed, 255, 240, 220);
    this.time.delayedCall(220, () => {
      cam.once('camerafadeoutcomplete', () => this.scene.start('combat', { monster, spawnId } satisfies CombatRequest));
      cam.fadeOut(280 / speed);
    });
  }

  // --- Monsters ---

  private roamerAt(x: number, y: number): Roamer | undefined {
    return this.roamers.find((r) => r.x === x && r.y === y);
  }

  private wander(r: Roamer): void {
    r.nextMove = this.clock + 900 + Math.random() * 1600;
    const [dx, dy] = Object.values(STEP)[Math.floor(Math.random() * 4)];
    const x = r.x + dx;
    const y = r.y + dy;
    const pos = this.session.position;
    if (Math.abs(x - r.homeX) > WANDER_RANGE || Math.abs(y - r.homeY) > WANDER_RANGE) return;
    if (this.map.blocked(x, y) || this.roamerAt(x, y) || (pos.x === x && pos.y === y)) return;
    r.x = x;
    r.y = y;
    const to = this.feet(x, y);
    if (dx) (r.sprite.getAt(1) as Phaser.GameObjects.Image).setFlipX(dx > 0);
    this.tweens.add({ targets: r.sprite, x: to.x, y: to.y, duration: 380, onUpdate: () => r.sprite.setDepth(ENTITY_DEPTH + r.sprite.y) });
  }

  private spawnMonster(s: { id: string; monster: string; x: number; y: number }): Roamer {
    const at = this.feet(s.x, s.y);
    const body = this.add.image(0, 2, `${s.monster}_map`).setOrigin(0.5, 1);
    const sprite = this.add.container(at.x, at.y, [this.add.ellipse(0, 0, 22, 8, 0x000000, 0.35), body]).setDepth(ENTITY_DEPTH + at.y);
    if (!this.calm) this.tweens.add({ targets: body, y: 0, duration: 320, yoyo: true, repeat: -1, repeatDelay: 300, delay: s.x * 40 });
    return { spawnId: s.id, monster: s.monster, x: s.x, y: s.y, homeX: s.x, homeY: s.y, sprite, nextMove: 600 + Math.random() * 1500 };
  }

  // --- Drawing ---

  private get heroSheet(): string {
    return this.ctx.data.classes[this.session.classId].sprite;
  }

  private idleFrame(direction: Direction): number {
    return ['down', 'left', 'right', 'up'].indexOf(direction) * 4;
  }

  private feet(x: number, y: number): { x: number; y: number } {
    const size = this.map.def.tile_size;
    return { x: (x + 0.5) * size, y: (y + 1) * size - 3 };
  }

  private spawnHero(): void {
    const { x, y, facing } = this.session.position;
    const at = this.feet(x, y);
    this.shadow = this.add.ellipse(at.x, at.y, 20, 8, 0x000000, 0.35).setDepth(ENTITY_DEPTH);
    this.hero = this.add.sprite(at.x, at.y, this.heroSheet, this.idleFrame(facing)).setOrigin(0.5, 0.96).setDepth(ENTITY_DEPTH + at.y);
  }

  private drawMap(): void {
    const { map } = this;
    const { tile_size: size, objects } = map.def;
    const isPath = (x: number, y: number): boolean => map.cell(x, y)?.tile === 'path';
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      const cell = map.cell(x, y)!;
      const pick = (x * 7 + y * 13 + x * y) % 11;
      const ground = cell.tile === 'path' ? `path_${1 + (pick % 2)}` : `grass_${pick === 0 ? 3 : 1 + (pick % 2)}`;
      this.add.image(x * size, y * size, ground).setOrigin(0).setDepth(0);
      if (isPath(x, y)) {
        for (const [side, dx, dy] of [['n', 0, -1], ['s', 0, 1], ['w', -1, 0], ['e', 1, 0]] as const) {
          if (map.cell(x + dx, y + dy) && !isPath(x + dx, y + dy)) this.add.image(x * size, y * size, `edge_${side}`).setOrigin(0).setDepth(1);
        }
      }
      if (!cell.over) continue;
      const bottom = (y + 1) * size;
      const over = this.add.image((x + 0.5) * size, bottom, cell.over).setOrigin(0.5, 1).setDepth(cell.blocked ? ENTITY_DEPTH + bottom - 4 : 2);
      // The lower blades cover the feet of whoever stands in the grass.
      if (cell.encounters) this.add.image(over.x, bottom, cell.over).setOrigin(0.5, 1).setCrop(0, 19, size, 13).setDepth(ENTITY_DEPTH + bottom);
    }
    for (const o of objects) {
      const s = this.add.sprite(o.x * size, o.y * size, o.key).setOrigin(0.5, 1).setDepth(ENTITY_DEPTH + o.y * size - 4);
      // Flames sit on roofs, in front of the building below them.
      if (this.anims.exists(o.key)) s.play({ key: o.key, startFrame: Math.floor(o.x) % 8 }).setDepth(ENTITY_DEPTH + (o.y + 3) * size);
    }
  }
}
