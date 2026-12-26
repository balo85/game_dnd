import type { Direction } from '../core/input';
import { collect } from '../core/inventory';
import type { Grave } from '../core/memorial';
import { biomeNow, chooseClass, completeBiome, currentMap, currentSession, exitLocked, gameCompleted, hasClass, neighbour, newRepairs, resourceShare, rest, travel, type Session } from '../core/session';
import type { BiomeDef, ExitDef, Line, MapDef, NpcDef } from '../rules/data';
import { hitsToBreak, rollLoot, type Drop } from '../rules/crafting';
import { abilityModifier } from '../rules/dice';
import { GridMap, rollGrassEncounter, STEP } from '../rules/world';
import { ShopScreen } from '../ui/bag';
import { CraftScreen } from '../ui/craft';
import { itemCount } from '../ui/item';
import { GravesScreen } from '../ui/graves';
import { TrophiesScreen } from '../ui/trophies';
import { ClassSelectScreen } from '../ui/class-select';
import { t } from '../core/i18n';
import { DialogScreen } from '../ui/menu';
import { MessageScreen, WorldScreen } from '../ui/world';
import { GameScene } from './base';

const STEP_MS = 190;
const WANDER_RANGE = 2;
/** Grass steps after a fight during which nothing attacks. */
const GRACE_STEPS = 3;
const ENTITY_DEPTH = 10;

interface Roamer { spawnId: string; monster: string; weakened: boolean; x: number; y: number; homeX: number; homeY: number; sprite: Phaser.GameObjects.Container; nextMove: number }

export interface CombatRequest { monster: string; weakened: boolean; spawnId: string | null }

/** Walkable biome map with visible monsters and tall-grass encounters. */
export class OverworldScene extends GameScene {
  private session!: Session;
  private biome!: BiomeDef;
  private map!: GridMap;
  private hud!: WorldScreen;
  private hero!: Phaser.GameObjects.Sprite;
  private shadow!: Phaser.GameObjects.Ellipse;
  /** The tamed monster, one step behind the hero. */
  private pet: Phaser.GameObjects.Container | null = null;
  private roamers: Roamer[] = [];
  private npcs: { def: NpcDef; x: number; y: number; marker: Phaser.GameObjects.Image }[] = [];
  private queued: Direction | null = null;
  private moving = false;
  /** Set while the scene opens or closes: the hero takes no orders and monsters stand still. */
  private leaving = false;
  /** Set by a journey, and not when the map opens again after a fight. */
  private arriving = false;
  private grace = GRACE_STEPS;
  private clock = 0;
  private treasure: Phaser.GameObjects.Container | null = null;
  /** Gravestones on the map, by "x,y". */
  private stones = new Map<string, Grave>();
  /** Pictures of the gathering nodes, by "x,y". */
  private nodes = new Map<string, Phaser.GameObjects.Image[]>();
  /** Blows already given to a node, by "x,y". */
  private blows = new Map<string, number>();

  constructor() {
    super('overworld');
  }

  create(): void {
    this.setup();
    this.session = currentSession();
    const { data } = this.ctx;
    this.biome = biomeNow(this.session, data);
    this.map = new GridMap(currentMap(this.session, data));
    this.moving = false;
    // Nothing may open before the greeting.
    this.leaving = true;
    this.queued = null;
    this.grace = GRACE_STEPS;
    this.clock = 0;
    this.nodes.clear();
    this.blows.clear();
    this.stones.clear();

    this.drawMap();
    this.spawnHero();
    this.pet = this.spawnPet();
    this.treasure = this.spawnTreasure();
    this.npcs = this.map.def.npcs.filter((n) => this.session.level >= n.min_level).map((n) => this.spawnNpc(n));
    this.roamers = this.map.def.spawns.filter((s) => !this.session.defeated.includes(s.id)).map((s) => this.spawnMonster(s));

    const { tile_size: size } = this.map.def;
    this.cameras.main.setBounds(0, 0, this.map.width * size, this.map.height * size).startFollow(this.hero, true).fadeIn(300);
    if (!this.calm) this.emitter(this.biome.particles, ['embers', 'snow', 'sand'].includes(this.biome.particles) ? {} : { x: { min: 0, max: 360 }, y: { min: 0, max: this.scale.height } }).setScrollFactor(0).setDepth(5000).setFrequency(this.biome.particles === 'embers' ? 160 : 220);

    this.hud = new WorldScreen(this.ctx, {
      onDirection: (d) => { this.queued = d; },
      onInteract: () => this.interact(),
      onTap: (x, y) => this.tap(x, y),
      onTravel: (id) => this.goTo(id, 'start'),
      onQuit: () => this.scene.start('title'),
      onLoaded: () => this.scene.start('overworld'),
      setPaused: (paused) => (paused ? this.scene.pause() : this.scene.resume()),
    });
    this.hud.refresh(this.session);
    this.ctx.ui.reset(this.hud);
    this.ctx.audio.playMusic(this.biome.bgm);
    this.showSaves();
    // Only a journey saves: a fight, a defeat and a loaded game open the map again without one.
    if (this.arriving) this.ctx.saves.auto(this.session);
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

  /** Reports the automatic saves, including one that ended before the map was on screen. */
  private showSaves(): void {
    const { saves } = this.ctx;
    const show = (): void => saves.takeNotices().forEach((key) => this.hud.notify(t(key)));
    this.events.once('shutdown', saves.noticed.on(show));
    show();
  }

  private greet(): void {
    this.leaving = false;
    const s = this.session;
    const left = Math.round(resourceShare(s) * 100);
    if (this.arriving && left < 100) this.hud.notify(t(left ? 'world.fading' : 'world.empty', { percent: left }));
    this.arriving = false;
    const works = newRepairs(s, this.map.def);
    // A notice is one line, so several works are only counted.
    if (works.length) this.hud.notify(works.length > 1 ? t('world.repaired_many', { count: works.length }) : t('world.repaired', { work: t(works[0]) }));
    if (!s.introSeen) {
      s.introSeen = true;
      this.ctx.ui.push(new MessageScreen(this.ctx, ['world.intro.1', 'world.intro.2', 'world.intro.3'].map((text_key) => ({ text_key })), () => this.greet()));
    } else if (s.justRespawned) {
      s.justRespawned = false;
      this.ctx.ui.push(new MessageScreen(this.ctx, [{ text_key: this.biome.hub!.respawn_key }]));
    } else if (!s.visited.includes(this.biome.id)) {
      s.visited.push(this.biome.id);
      this.ctx.ui.push(new MessageScreen(this.ctx, this.ctx.data.dialogue[`enter_${this.biome.id}`]));
    } else if (s.level >= 1 && !s.summonsSeen) {
      s.summonsSeen = true;
      this.ctx.ui.push(new MessageScreen(this.ctx, this.ctx.data.dialogue.summons));
    } else if (gameCompleted(s, this.ctx.data) && !s.endingSeen) {
      s.endingSeen = true;
      this.ctx.ui.push(new MessageScreen(this.ctx, this.ctx.data.dialogue.aldous_ending));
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
      this.startCombat(roamer, roamer.spawnId);
      return;
    }
    const barrier = this.map.blocked(x, y) ? null : this.barrier(x, y);
    if (barrier || this.map.blocked(x, y) || this.npcAt(x, y)) {
      this.hero.anims.stop();
      this.hero.setFrame(this.idleFrame(direction));
      this.hud.refresh(this.session);
      if (barrier) this.ctx.ui.push(new MessageScreen(this.ctx, barrier));
      return;
    }
    this.moving = true;
    this.followHero(this.feet(pos.x, pos.y));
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
    const exit = this.map.exitAt(x, y);
    if (exit) {
      this.leaveThrough(exit);
      return;
    }
    const treasure = this.map.def.quest_item;
    if (this.treasure && treasure?.x === x && treasure.y === y) {
      this.collect(treasure.item);
      return;
    }
    if (this.map.nodeAt(x, y)) {
      this.gather(x, y);
      return;
    }
    // In a fading place the monsters in sight are all there is.
    if (!this.map.hidesMonsters(x, y) || resourceShare(this.session) < 1) return;
    const monster = this.grace-- > 0 ? null : rollGrassEncounter(this.biome, this.session.rng);
    if (monster) this.startCombat(monster, null);
    else this.pickUp(rollLoot(this.biome.grass_forage ?? [], this.session.rng));
  }

  // --- Gathering ---

  /** Works on a node: hard ones take several blows, the others give their materials at once. */
  private gather(x: number, y: number): void {
    const { data, audio } = this.ctx;
    const key = `${x},${y}`;
    const node = data.nodes[this.map.nodeAt(x, y)!];
    const images = this.nodes.get(key)!;
    if (node.toughness) {
      const blows = (this.blows.get(key) ?? 0) + 1;
      this.blows.set(key, blows);
      audio.playSfx('node_hit');
      if (!this.calm) this.tweens.add({ targets: images, x: '+=2', duration: 40, yoyo: true, repeat: 1 });
      if (blows < hitsToBreak(node.toughness, abilityModifier(data.classes[this.session.classId].stats.str))) return;
    }
    const drops = rollLoot(node.loot, this.session.rng);
    if (!this.pickUp(drops)) return;
    if (!drops.length) this.hud.notify(t('world.gather.nothing'));
    this.session.gathered.push(key);
    this.map = new GridMap(currentMap(this.session, data));
    this.nodes.delete(key);
    this.tweens.killTweensOf(images);
    this.tweens.add({ targets: images, alpha: 0, duration: 180, onComplete: () => images.forEach((i) => i.destroy()) });
  }

  /** Puts materials in the bag. Returns false when some were left behind for lack of room. */
  private pickUp(drops: Drop[]): boolean {
    if (!drops.length) return true;
    const { taken, left } = collect(this.session, this.ctx.data, drops);
    if (taken.length) {
      this.ctx.audio.playSfx('gather');
      this.hud.notify(t('world.gather.found', { items: taken.map((d) => itemCount(this.ctx.data.items[d.item], d.qty)).join(', ') }));
    }
    if (left.length) this.hud.notify(t('world.gather.full'));
    // A node that gave part of its materials is used up all the same.
    return taken.length > 0;
  }

  /** A tap next to the hero works like facing that tile and confirming. */
  private tap(x: number, y: number): void {
    if (this.moving || this.leaving) return;
    const { tile_size: size } = this.map.def;
    const view = this.cameras.main.worldView;
    const pos = this.session.position;
    const dx = Math.floor((view.x + x) / size) - pos.x;
    const dy = Math.floor((view.y + y) / size) - pos.y;
    const direction = (Object.keys(STEP) as Direction[]).find((d) => STEP[d][0] === dx && STEP[d][1] === dy);
    if (!direction) return;
    if (!this.map.blocked(pos.x + dx, pos.y + dy) && !this.npcAt(pos.x + dx, pos.y + dy)) {
      if (this.map.nodeAt(pos.x + dx, pos.y + dy)) this.queued = direction;
      return;
    }
    pos.facing = direction;
    this.hero.setFrame(this.idleFrame(direction));
    this.interact();
  }

  private collect(item: string): void {
    this.session.questItems.push(item);
    this.treasure?.destroy();
    this.treasure = null;
    this.hero.anims.stop();
    this.ctx.audio.playSfx('key_item');
    this.hud.refresh(this.session);
    const params = { item: t(this.ctx.data.items[item].name_key) };
    this.celebrate([{ text_key: 'world.quest_found', params }, { text_key: this.biome.found_key! }]);
  }

  /** Golden flash, then a message. The message pauses the scene, so it waits for the flash to end. */
  private celebrate(lines: Line[], onDone?: () => void): void {
    const show = (): void => {
      this.leaving = false;
      this.ctx.ui.push(new MessageScreen(this.ctx, lines, onDone));
    };
    if (this.calm) {
      show();
      return;
    }
    this.leaving = true;
    this.cameras.main.once('cameraflashcomplete', show).flash(400, 255, 236, 170);
  }

  // --- Travel ---

  private leaveThrough({ to }: ExitDef): void {
    if (to === 'next' && this.complete()) this.hud.notify(t('world.completed', { biome: t(this.biome.name_key) }));
    this.goTo(neighbour(this.session, this.ctx.data, to)!, to === 'next' ? 'start' : 'end');
  }

  /** What closes the way out, or null when it is open. */
  private barrier(x: number, y: number): Line[] | null {
    if (this.map.exitAt(x, y)?.to !== 'next' || !exitLocked(this.session, this.ctx.data)) return null;
    return [{ text_key: this.biome.locked_key! }];
  }

  /** Marks the biome as completed. Returns false when there was nothing left to do. */
  private complete(): boolean {
    if (!this.biome.quest_item || this.session.completedBiomes.includes(this.biome.id)) return false;
    completeBiome(this.session, this.ctx.data);
    this.ctx.audio.playSfx('level_up');
    return true;
  }

  private askToRest(title = 'ui.rest.title', body = 'ui.rest.body', rested = 'world.rested'): void {
    this.ctx.ui.push(new DialogScreen(this.ctx, { title, body, confirm: 'ui.rest.confirm', cancel: 'ui.common.cancel', onConfirm: () => this.rest(rested) }));
  }

  private rest(text_key: string): void {
    const cam = this.cameras.main;
    const { speed } = this.ctx.settings.value;
    this.leaving = true;
    cam.once('camerafadeoutcomplete', () => {
      rest(this.session, this.ctx.data);
      this.ctx.audio.playSfx('heal');
      this.hud.refresh(this.session);
      cam.once('camerafadeincomplete', () => {
        this.leaving = false;
        this.ctx.ui.push(new MessageScreen(this.ctx, [{ text_key }]));
      });
      cam.fadeIn(700 / speed);
    });
    cam.fadeOut(700 / speed);
  }

  private goTo(biome: string, arrival: 'start' | 'end'): void {
    this.arriving = true;
    this.redraw(biome, () => travel(this.session, this.ctx.data, biome, arrival));
  }

  /** Fades out, applies a change and draws the map again. */
  private redraw(biome: string, change: () => void): void {
    this.leaving = true;
    this.hero.anims.stop();
    // The new theme fades in while the screen fades out.
    this.ctx.audio.playMusic(biomeNow(this.session, this.ctx.data, biome).bgm);
    const cam = this.cameras.main;
    cam.once('camerafadeoutcomplete', () => {
      change();
      this.scene.start('overworld');
    });
    cam.fadeOut(350 / this.ctx.settings.value.speed);
  }

  private interact(): void {
    if (this.moving || this.leaving) return;
    const { x, y, facing } = this.session.position;
    const [dx, dy] = STEP[facing];
    const roamer = this.roamerAt(x + dx, y + dy);
    if (roamer) {
      this.startCombat(roamer, roamer.spawnId);
      return;
    }
    const npc = this.npcAt(x + dx, y + dy)?.def;
    if (npc) {
      if (npc.service === 'shop') this.ctx.ui.push(new ShopScreen(this.ctx, this.session, npc));
      else if (npc.service === 'craft') this.ctx.ui.push(new CraftScreen(this.ctx, this.session, npc, this.biome.bgm));
      else if (npc.service === 'inn') this.askToRest('ui.inn.title', npc.greeting_key, 'world.rested_inn');
      else this.talkToElder();
      return;
    }
    if (this.map.nodeAt(x + dx, y + dy)) {
      if (this.map.blocked(x + dx, y + dy)) this.gather(x + dx, y + dy);
      return;
    }
    if (this.map.restsAt(x + dx, y + dy)) {
      this.askToRest();
      return;
    }
    const place = this.map.placeAt(x + dx, y + dy);
    if (place) {
      this.ctx.ui.push(place === 'graves' ? new GravesScreen(this.ctx, this.session, this.stones.get(`${x + dx},${y + dy}`)) : new TrophiesScreen(this.ctx, this.session));
      return;
    }
    // Only solid things have a description: an open gate has none.
    const text_key = this.map.blocked(x + dx, y + dy) ? this.map.examineAt(x + dx, y + dy) : undefined;
    if (text_key) this.ctx.ui.push(new MessageScreen(this.ctx, [{ text_key }]));
  }

  /** The elder offers the class choice once, then gives advice. */
  private talkToElder(): void {
    const { ui, data, audio } = this.ctx;
    if (hasClass(this.session)) {
      ui.push(new MessageScreen(this.ctx, gameCompleted(this.session, data) ? data.dialogue.aldous_free : data.dialogue.aldous_after));
      return;
    }
    ui.push(new MessageScreen(this.ctx, data.dialogue.aldous_call, () => ui.push(new ClassSelectScreen(this.ctx, (id) => {
      chooseClass(this.session, data, id);
      audio.playSfx('level_up');
      this.hero.anims.stop();
      this.hero.setTexture(this.heroSheet, this.idleFrame(this.session.position.facing));
      for (const n of this.npcs) n.marker.destroy();
      this.hud.refresh(this.session);
      this.celebrate([...data.dialogue[`aldous_${id}`], ...data.dialogue.aldous_gift], () => this.redraw(this.biome.id, () => {}));
    }))));
  }

  private startCombat({ monster, weakened = false }: { monster: string; weakened?: boolean }, spawnId: string | null): void {
    this.leaving = true;
    this.hero.anims.stop();
    this.ctx.audio.playSfx('encounter');
    this.ctx.audio.playMusic(this.ctx.data.monsters[monster].phases ? 'boss' : this.biome.battle_bgm!);
    const cam = this.cameras.main;
    const speed = this.ctx.settings.value.speed;
    if (!this.calm) cam.flash(180 / speed, 255, 240, 220);
    this.time.delayedCall(220, () => {
      cam.once('camerafadeoutcomplete', () => this.scene.start('combat', { monster, weakened, spawnId } satisfies CombatRequest));
      cam.fadeOut(280 / speed);
    });
  }

  // --- Characters ---

  private npcAt(x: number, y: number): (typeof this.npcs)[number] | undefined {
    return this.npcs.find((n) => n.x === x && n.y === y);
  }

  private spawnNpc(def: NpcDef): (typeof this.npcs)[number] {
    // Steps aside when the hero already stands on the spot.
    const pos = this.session.position;
    const x = pos.x === def.x && pos.y === def.y ? def.x - 1 : def.x;
    const at = this.feet(x, def.y);
    this.add.ellipse(at.x, at.y, 20, 8, 0x000000, 0.35).setDepth(ENTITY_DEPTH);
    this.add.image(at.x, at.y, def.sprite).setOrigin(0.5, 0.96).setDepth(ENTITY_DEPTH + at.y);
    const marker = this.add.image(at.x, at.y - 32, 'quest_marker').setOrigin(0.5, 1).setDepth(ENTITY_DEPTH + at.y + 40).setVisible(!hasClass(this.session));
    if (!this.calm) this.tweens.add({ targets: marker, y: marker.y - 4, duration: 420, yoyo: true, repeat: -1 });
    return { def, x, y: def.y, marker };
  }

  // --- Monsters ---

  private roamerAt(x: number, y: number): Roamer | undefined {
    return this.roamers.find((r) => r.x === x && r.y === y);
  }

  private wander(r: Roamer): void {
    r.nextMove = this.clock + 900 + Math.random() * 1600;
    // A boss keeps its throne.
    if (this.ctx.data.monsters[r.monster].phases) return;
    const [dx, dy] = Object.values(STEP)[Math.floor(Math.random() * 4)];
    const x = r.x + dx;
    const y = r.y + dy;
    const pos = this.session.position;
    if (Math.abs(x - r.homeX) > WANDER_RANGE || Math.abs(y - r.homeY) > WANDER_RANGE) return;
    if (this.map.blocked(x, y) || this.map.exitAt(x, y) || this.roamerAt(x, y) || this.npcAt(x, y) || (pos.x === x && pos.y === y)) return;
    r.x = x;
    r.y = y;
    const to = this.feet(x, y);
    if (dx) (r.sprite.getAt(1) as Phaser.GameObjects.Image).setFlipX(dx > 0);
    this.tweens.add({ targets: r.sprite, x: to.x, y: to.y, duration: 380, onUpdate: () => r.sprite.setDepth(ENTITY_DEPTH + r.sprite.y) });
  }

  private spawnMonster(s: MapDef['spawns'][number]): Roamer {
    const at = this.feet(s.x, s.y);
    const body = this.add.image(0, 2, `${s.monster}_map`).setOrigin(0.5, 1);
    const wound = this.add.image(10, -30, 'icon_wounded').setVisible(Boolean(s.weakened));
    const sprite = this.add.container(at.x, at.y, [this.add.ellipse(0, 0, 22, 8, 0x000000, 0.35), body, wound]).setDepth(ENTITY_DEPTH + at.y);
    if (!this.calm) this.tweens.add({ targets: body, y: 0, duration: 320, yoyo: true, repeat: -1, repeatDelay: 300, delay: s.x * 40 });
    return { spawnId: s.id, monster: s.monster, weakened: Boolean(s.weakened), x: s.x, y: s.y, homeX: s.x, homeY: s.y, sprite, nextMove: 600 + Math.random() * 1500 };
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

  private spawnPet(): Phaser.GameObjects.Container | null {
    const { pet } = this.session;
    if (!pet) return null;
    const at = this.feet(this.session.position.x, this.session.position.y);
    const body = this.add.image(0, 2, `${pet.monster}_map`).setOrigin(0.5, 1);
    return this.add.container(at.x, at.y, [this.add.ellipse(0, 0, 20, 8, 0x000000, 0.35), body]).setDepth(ENTITY_DEPTH + at.y - 1);
  }

  /** Sends the pet to the tile the hero leaves. */
  private followHero(to: { x: number; y: number }): void {
    const { pet } = this;
    if (!pet) return;
    if (to.x !== pet.x) (pet.getAt(1) as Phaser.GameObjects.Image).setFlipX(to.x > pet.x);
    this.tweens.add({ targets: pet, x: to.x, y: to.y, duration: STEP_MS, onUpdate: () => pet.setDepth(ENTITY_DEPTH + pet.y - 1) });
  }

  /** The key item, glowing on the ground until the player takes it. */
  private spawnTreasure(): Phaser.GameObjects.Container | null {
    const def = this.map.def.quest_item;
    if (!def || this.session.questItems.includes(def.item)) return null;
    const at = this.feet(def.x, def.y);
    const glow = this.add.image(0, -10, 'glow_warm').setScale(0.4).setAlpha(0.75).setBlendMode('ADD');
    const icon = this.add.image(0, -12, this.ctx.data.items[def.item].sprite!);
    if (!this.calm) {
      this.tweens.add({ targets: icon, y: -17, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      this.tweens.add({ targets: glow, alpha: 0.4, duration: 800, yoyo: true, repeat: -1 });
    }
    return this.add.container(at.x, at.y, [glow, icon]).setDepth(ENTITY_DEPTH + at.y - 1);
  }

  /** The newest graves get a stone. The other plots keep their flowers. */
  private drawGraves(): void {
    const { plots, def: { tile_size: size } } = this.map;
    const graves = this.session.graves.slice(-plots.length);
    plots.forEach(({ x, y }, i) => {
      const grave = graves[i];
      if (grave) this.stones.set(`${x},${y}`, grave);
      const key = grave ? ['graveyard_tombstone', 'graveyard_cross'][(grave.name + grave.epitaph) % 2] : 'grave_plot';
      this.add.image((x + 0.5) * size, (y + 1) * size, key).setOrigin(0.5, 1).setDepth(grave ? ENTITY_DEPTH + (y + 1) * size - 4 : 2);
    });
  }

  private drawMap(): void {
    const { map } = this;
    const { tile_size: size, objects } = map.def;
    const { tiles } = this.biome;
    const isPath = (x: number, y: number): boolean => map.cell(x, y)?.tile === 'path';
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) {
      const cell = map.cell(x, y)!;
      const pick = (x * 7 + y * 13 + x * y) % 11;
      const ground = cell.tile === 'path' ? `${tiles}path_${1 + (pick % 2)}` : `${tiles}grass_${pick === 0 ? 3 : 1 + (pick % 2)}`;
      this.add.image(x * size, y * size, ground).setOrigin(0).setDepth(0);
      if (isPath(x, y)) {
        for (const [side, dx, dy] of [['n', 0, -1], ['s', 0, 1], ['w', -1, 0], ['e', 1, 0]] as const) {
          if (map.cell(x + dx, y + dy) && !isPath(x + dx, y + dy)) this.add.image(x * size, y * size, `${tiles}edge_${side}`).setOrigin(0).setDepth(1);
        }
      }
      if (!cell.over) continue;
      const bottom = (y + 1) * size;
      const over = this.add.image((x + 0.5) * size, bottom, cell.over).setOrigin(0.5, 1).setDepth(cell.blocked && !cell.flat ? ENTITY_DEPTH + bottom - 4 : 2);
      if (cell.node) {
        const glint = this.add.image(over.x + 5, bottom - 18, 'spark').setDepth(over.depth + 1).setAlpha(0.9).setScale(1.5);
        if (!this.calm) this.tweens.add({ targets: glint, alpha: 0, duration: 700, yoyo: true, repeat: -1, delay: ((x * 5 + y * 3) % 9) * 150 });
        this.nodes.set(`${x},${y}`, [over, glint]);
      }
      // The lower blades cover the feet of whoever stands in the grass.
      if (cell.encounters) this.add.image(over.x, bottom, cell.over).setOrigin(0.5, 1).setCrop(0, 19, size, 13).setDepth(ENTITY_DEPTH + bottom);
    }
    if (map.def.rest) {
      const { x, y, w } = map.def.rest;
      const glow = this.add.image((x + w / 2) * size, (y - 1) * size, 'glow_warm').setBlendMode('ADD').setAlpha(0.5).setDepth(ENTITY_DEPTH + y * size);
      if (!this.calm) this.tweens.add({ targets: glow, alpha: 0.25, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }
    this.drawGraves();
    for (const o of objects) {
      const s = this.add.sprite(o.x * size, o.y * size, o.key).setOrigin(0.5, 1).setDepth(ENTITY_DEPTH + o.y * size - 4);
      // Flames sit on roofs, in front of the building below them.
      if (this.anims.exists(o.key)) s.play({ key: o.key, startFrame: Math.floor(o.x) % 8 }).setDepth(ENTITY_DEPTH + (o.y + 3) * size);
    }
  }
}
