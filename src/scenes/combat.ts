import { t } from '../core/i18n';
import { COIN, collect, payDeath } from '../core/inventory';
import { bury, meet } from '../core/memorial';
import { adopt, biomeNow, completeBiome, currentSession, gearOf, grantXp, hasClass, maxHp, nextLevelXp, petFighter, respawn, travel, type Session } from '../core/session';
import { classKit, Combat, healed, HEALTHY, monsterFighter, playerFighter, RESISTANCE_MULTIPLIER, type CombatEvent, type Fighter, type Side } from '../rules/combat';
import { rollLoot, type Drop } from '../rules/crafting';
import type { ClassDef, MonsterDef } from '../rules/data';
import type { Roll } from '../rules/dice';
import { itemCount } from '../ui/item';
import { CombatScreen, type DiceView, type Die } from '../ui/combat';
import { DeathScreen } from '../ui/death';
import { backdropScroll, BackdropScene } from './base';
import type { CombatRequest } from './overworld';

/** Where fighters stand on the 360x640 backdrop (bottom centre). */
const STAND: Record<Side, { x: number; y: number }> = { enemy: { x: 268, y: 402 }, player: { x: 92, y: 568 }, pet: { x: 176, y: 498 } };
const FIGHTER_SCALE = 2;
const PET_SCALE = 1.25;
/** Monsters are 64 pixels tall. Taller art, such as a boss, is drawn smaller. */
const MONSTER_SIZE = 64;

const faces = (roll: Roll): Die[] => roll.rolls.map((value) => ({ sides: roll.sides, value }));
const signed = (n: number): string => (n < 0 ? `− ${-n}` : `+ ${n}`);

/** Plays a fight: the rules decide what happens, this scene shows it. */
export class CombatScene extends BackdropScene {
  private session!: Session;
  private request!: CombatRequest;
  private cls!: ClassDef;
  private monster!: MonsterDef;
  private combat!: Combat;
  private screen!: CombatScreen;
  private sprites!: Partial<Record<Side, Phaser.GameObjects.Image>>;
  /** What the plates show. The rules run ahead of the animation, so it changes only as events play. */
  private shown!: Partial<Record<Side, Fighter>>;
  private pending: { left: number; resolve: () => void } | null = null;

  constructor() {
    super('combat');
  }

  init(request: CombatRequest): void {
    this.request = request;
    this.pending = null;
  }

  create(): void {
    this.setup();
    const { data, ui } = this.ctx;
    this.session = currentSession();
    this.cls = data.classes[this.session.classId];
    this.monster = data.monsters[this.request.monster];
    const biome = biomeNow(this.session, data);
    meet(this.session, this.monster);

    this.add.image(0, 0, biome.battle_background!).setOrigin(0);
    this.emitter(biome.particles).setFrequency(140);
    this.sprites = {
      enemy: this.fit(this.add.image(STAND.enemy.x + 150, STAND.enemy.y, this.monster.id).setOrigin(0.5, 1)),
      ...(this.session.pet ? { pet: this.add.image(STAND.pet.x - 260, STAND.pet.y, this.session.pet.monster).setOrigin(0.5, 1).setScale(PET_SCALE).setFlipX(true) } : {}),
      player: this.add.image(STAND.player.x - 180, STAND.player.y, this.cls.battle_sprite).setOrigin(0.5, 1).setScale(FIGHTER_SCALE),
    };
    for (const [side, targets] of Object.entries(this.sprites) as [Side, Phaser.GameObjects.Image][]) this.tweens.add({ targets, x: STAND[side].x, duration: 480, ease: 'Cubic.out' });

    this.combat = new Combat(playerFighter(this.cls, gearOf(this.session, data), this.session.hp, this.session.level), monsterFighter(this.monster, this.request.weakened ? biome.condition! : HEALTHY), this.session.rng, classKit(this.cls, this.session.level, this.session.spentPowers), petFighter(this.session, data));
    this.shown = { player: { ...this.combat.player }, enemy: { ...this.combat.enemy }, ...(this.combat.pet ? { pet: { ...this.combat.pet } } : {}) };
    this.screen = new CombatScreen(this.ctx, this.session.inventory, hasClass(this.session) ? this.combat : null, this.combat.boss, () => { if (this.pending) this.pending.left = 0; });
    for (const [side, f] of Object.entries(this.shown) as [Side, Fighter][]) this.screen.setFighter(side, f);
    ui.reset(this.screen);
    this.cameras.main.fadeIn(250);
    void this.run();
  }

  override update(_time: number, delta: number): void {
    // Waits run on game time and stop while a menu covers the fight.
    if (!this.pending || this.ctx.ui.top !== this.screen) return;
    this.pending.left -= delta * this.ctx.settings.value.speed;
    if (this.pending.left > 0) return;
    const { resolve } = this.pending;
    this.pending = null;
    resolve();
  }

  /** Brings art of any height to the size of a monster in battle. */
  private fit(sprite: Phaser.GameObjects.Image): Phaser.GameObjects.Image {
    return sprite.setScale(sprite.height > MONSTER_SIZE ? 1 : FIGHTER_SCALE);
  }

  /** Pause in game time. Confirm ends it early. */
  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => { this.pending = { left: ms, resolve }; });
  }

  private get monsterName(): string {
    return t(this.monster.name_key);
  }

  private async run(): Promise<void> {
    this.screen.log(t('combat.start', { monster: this.monsterName }));
    await this.wait(1100);
    const penalty = this.combat.enemy.d20Modifier;
    if (penalty) {
      this.screen.log(t('combat.weakened', { penalty: `−${-penalty}`, ac: `−${this.monster.stats.ac - this.combat.enemy.ac}` }));
      await this.wait(1500);
    }
    const [opening] = this.monster.phases ?? [];
    if (opening?.text_key) await this.screen.prompt(t(opening.text_key));
    await this.play(this.combat.start());
    while (!this.combat.outcome) {
      const action = await this.screen.chooseAction();
      if (action.type === 'item') this.session.inventory[action.item.id] -= 1;
      await this.play(this.combat.act(action));
      this.session.hp = this.combat.player.hp;
      if (this.session.pet && this.combat.pet) this.session.pet.hp = this.combat.pet.hp;
    }
    this.session.spentPowers = this.combat.spent;
    await this.finish();
  }

  private async play(events: CombatEvent[]): Promise<void> {
    for (const e of events) {
      if (e.type === 'initiative') {
        this.screen.log(t(`combat.initiative.${e.first}`, { player: e.player, enemy: e.enemy, monster: this.monsterName }));
        await this.wait(1300);
      } else if (e.type === 'attack') await this.showAttack(e);
      else if (e.type === 'damage') await this.showDamage(e);
      else if (e.type === 'heal') await this.showHeal(e);
      else if (e.type === 'item' || e.type === 'ability') await this.announce(e);
      else if (e.type === 'notice') {
        this.screen.log(t(e.textKey, { monster: this.monsterName }));
        await this.wait(1100);
      } else if (e.type === 'armor') await this.showArmor(e.ac);
      else if (e.type === 'flee') await this.showFlee(e);
      else if (e.type === 'save') await this.showSave(e);
      else if (e.type === 'tame') await this.showTame(e);
      else if (e.type === 'phase') await this.showPhase(e);
      else if (e.type === 'pet_lost') await this.losePet();
      else if (e.type === 'poisoned') {
        this.screen.setPoisoned(e.on);
        this.screen.log(t(e.on ? 'combat.effect.poisoned' : 'combat.effect.cured'));
        await this.wait(1100);
      }
    }
  }

  private async rollDice(view: DiceView, hold = 750): Promise<void> {
    this.ctx.audio.playSfx('dice_roll');
    this.screen.spin(view.dice);
    await this.wait(600);
    this.screen.settle(view);
    await this.wait(hold);
    this.screen.clearDice();
  }

  private async showAttack(e: Extract<CombatEvent, { type: 'attack' }>): Promise<void> {
    this.screen.log(t(e.target === 'pet' ? 'combat.attacks_pet' : 'combat.attacks', { name: this.nameOf(e.side), attack: t(e.nameKey) }));
    await this.wait(500);
    const good = e.result === 'hit' || e.result === 'critical';
    const math = t('combat.dice.versus_ac', { math: `${e.d20} ${signed(e.bonus)} = ${e.total}`, ac: e.ac });
    await this.rollDice({ dice: [{ sides: 20, value: e.d20 }], math, result: t(`combat.result.${e.result}`), tone: e.result === 'critical' ? 'great' : good ? 'good' : 'bad' });
    if (e.spell) await this.castAt(e.damageType);
    else {
      this.lunge(e.side);
      await this.wait(130);
    }
    this.ctx.audio.playSfx(good ? (e.result === 'critical' ? 'critical_hit' : 'sword_hit') : 'attack_miss');
    if (good) this.recoil(e.target, e.result === 'critical');
    else await this.wait(350);
  }

  private rollMath(roll: Roll, extra?: Roll): string {
    const sum = [...roll.rolls, ...(extra?.rolls ?? [])].join(' + ') + (roll.bonus ? ` ${signed(roll.bonus)}` : '');
    const total = String(roll.total + (extra?.total ?? 0));
    return sum === total ? sum : `${sum} = ${total}`;
  }

  private async showDamage(e: Extract<CombatEvent, { type: 'damage' }>): Promise<void> {
    const weak = e.multiplier > 1;
    if (e.target === 'enemy') this.learnWeakness(e.damageType);
    const math = this.rollMath(e.roll, e.extra) + (e.multiplier === 1 ? '' : ` × ${String(e.multiplier).replace('.', ',')} = ${e.amount}`);
    await this.wait(200);
    await this.rollDice({
      dice: [...faces(e.roll), ...(e.extra ? faces(e.extra) : [])], math: t('combat.dice.damage', { math }),
      result: weak ? t('combat.result.weakness') : e.multiplier <= RESISTANCE_MULTIPLIER ? t('combat.result.resistance') : undefined, tone: weak ? 'great' : 'bad',
    }, 550);
    this.show(e.target, { hp: e.hp });
    this.pop(e.target, `-${e.amount}`, 'hurt');
    this.screen.log(t('combat.damage', { name: this.nameOf(e.target), amount: e.amount }));
    await this.wait(900);
  }

  private async showHeal(e: Extract<CombatEvent, { type: 'heal' }>): Promise<void> {
    if (e.roll) await this.rollDice({ dice: faces(e.roll), math: t('combat.dice.heal', { math: this.rollMath(e.roll) + (e.multiplier === 1 ? '' : ` × ${String(e.multiplier).replace('.', ',')} = ${healed(e.roll.total, e.multiplier)}`) }) }, 600);
    this.ctx.audio.playSfx('heal');
    this.show(e.target, { hp: e.hp });
    this.pop(e.target, `+${e.amount}`, 'healed');
    this.screen.log(e.target === 'player' ? t('combat.heals', { amount: e.amount }) : t('combat.heals_other', { name: this.nameOf(e.target), amount: e.amount }));
    await this.wait(900);
  }

  private async announce(e: Extract<CombatEvent, { type: 'item' | 'ability' }>): Promise<void> {
    this.screen.log(e.type === 'item' ? t('combat.uses_item', { item: t(e.nameKey) }) : t('combat.uses_ability', { name: t(this.cls.name_key), ability: t(e.nameKey) }));
    await this.wait(600);
  }

  private async showArmor(ac: number): Promise<void> {
    this.ctx.audio.playSfx('spell_cast');
    this.show('player', { ac });
    this.pop('player', t('ui.hud.ac', { ac }), 'healed');
    this.screen.log(t('combat.armor', { ac }));
    await this.wait(1000);
  }

  /** Sends the spell's projectile from the player to the enemy. */
  private async castAt(damageType: string): Promise<void> {
    this.ctx.audio.playSfx('spell_cast');
    const orb = this.add.image(STAND.player.x + 60, STAND.player.y - 170, `spell_${damageType}`).setScale(FIGHTER_SCALE);
    this.tweens.add({ targets: orb, x: STAND.enemy.x, y: STAND.enemy.y - 60, angle: this.calm ? 0 : 360, duration: 380, ease: 'Quad.in', onComplete: () => orb.destroy() });
    await this.wait(380);
  }

  private nameOf(side: Side): string {
    return t(this.shown[side]!.nameKey);
  }

  private async showSave(e: Extract<CombatEvent, { type: 'save' }>): Promise<void> {
    this.screen.log(t('combat.save'));
    await this.wait(400);
    await this.rollCheck(e);
  }

  private async showTame(e: Extract<CombatEvent, { type: 'tame' }>): Promise<void> {
    this.screen.log(t('combat.tame_try', { monster: this.monsterName }));
    await this.wait(400);
    await this.rollCheck(e);
    if (e.success) this.ctx.audio.playSfx('awaken');
    this.screen.log(t(e.success ? 'combat.tame_success' : 'combat.tame_fail', { monster: this.monsterName }));
    await this.wait(1000);
  }

  /** The boss falls, changes and stands up again. */
  private async showPhase({ def, hp, ac }: Extract<CombatEvent, { type: 'phase' }>): Promise<void> {
    const sprite = this.sprites.enemy!;
    this.ctx.audio.playSfx('horde_roar');
    if (!this.calm) this.cameras.main.flash(500 / this.ctx.settings.value.speed, 200, 80, 255).shake(500 / this.ctx.settings.value.speed, 0.01);
    this.fit(sprite.setTexture(def.sprite));
    this.show('enemy', { hp, maxHp: hp, ac });
    if (def.text_key) await this.screen.prompt(t(def.text_key));
  }

  /** A fallen pet never comes back. The village remembers it. */
  private async losePet(): Promise<void> {
    this.ctx.audio.playSfx('defeat');
    this.tweens.add({ targets: this.sprites.pet, y: STAND.pet.y + 60, alpha: 0, duration: 600, ease: 'Quad.in' });
    bury(this.session, this.monster.id);
    await this.screen.prompt(t('combat.pet_lost', { name: this.nameOf('pet') }));
    this.screen.dropPet();
  }

  private rollCheck(e: { d20: number; bonus: number; total: number; dc: number; success: boolean }): Promise<void> {
    const math = t('combat.dice.versus_dc', { math: `${e.d20} ${signed(e.bonus)} = ${e.total}`, dc: e.dc });
    return this.rollDice({ dice: [{ sides: 20, value: e.d20 }], math, result: t(e.success ? 'combat.result.success' : 'combat.result.failure'), tone: e.success ? 'good' : 'bad' });
  }

  private learnWeakness(damageType: string): void {
    const found = (this.session.foundWeaknesses[this.monster.id] ??= []);
    if (this.monster.weaknesses.includes(damageType) && !found.includes(damageType)) found.push(damageType);
  }

  private async showFlee(e: Extract<CombatEvent, { type: 'flee' }>): Promise<void> {
    this.screen.log(t('combat.flee_try'));
    await this.wait(400);
    await this.rollCheck(e);
    this.screen.log(t(e.success ? 'combat.flee_success' : 'combat.flee_fail', { monster: this.monsterName }));
    if (e.success) {
      this.ctx.audio.playSfx('flee');
      this.tweens.add({ targets: this.sprites.player, x: -160, duration: 420, ease: 'Quad.in' });
    }
    await this.wait(900);
  }

  private async finish(): Promise<void> {
    const s = this.session;
    s.hp = this.combat.player.hp;
    const { outcome } = this.combat;
    let next = 'overworld';
    if (outcome === 'victory' || outcome === 'tamed') {
      if (outcome === 'victory') this.tweens.add({ targets: this.sprites.enemy, y: STAND.enemy.y + 60, alpha: 0, duration: 500, ease: 'Quad.in' });
      this.ctx.audio.playMusic('victory');
      if (this.request.spawnId) s.defeated.push(this.request.spawnId);
      if (!s.beaten.includes(this.monster.id)) s.beaten.push(this.monster.id);
      const capped = nextLevelXp(s, this.ctx.data) === null;
      const before = s.level;
      const levelUp = grantXp(s, this.ctx.data, this.monster.xp_reward);
      await this.screen.prompt(t(outcome === 'tamed' ? (capped ? 'combat.tamed_max' : 'combat.tamed') : capped ? 'combat.victory_max' : 'combat.victory', { monster: this.monsterName, xp: this.monster.xp_reward }));
      const { taken, left } = collect(s, this.ctx.data, outcome === 'victory' ? rollLoot(this.monster.loot_table, s.rng) : []);
      if (taken.length) {
        this.ctx.audio.playSfx(taken.some((d) => d.item === COIN) ? 'coins' : 'gather');
        await this.screen.prompt(t('combat.loot', { items: this.dropList(taken) }));
      }
      if (left.length) await this.screen.prompt(t('combat.loot_left', { items: this.dropList(left) }));
      if (levelUp) {
        this.ctx.audio.playSfx('level_up');
        this.show('player', { hp: s.hp, maxHp: maxHp(s, this.ctx.data) });
        await this.screen.prompt(t('combat.level_up', { level: s.level }));
        for (const a of this.cls.abilities) if (a.level > before && a.level <= s.level) await this.screen.prompt(t('combat.new_ability', { ability: t(a.name_key), description: t(a.description_key) }));
      }
      if (outcome === 'tamed') await this.welcomePet();
      if (this.combat.boss) {
        s.questItems.push(biomeNow(s, this.ctx.data).quest_item!);
        completeBiome(s, this.ctx.data);
        this.ctx.audio.playSfx('key_item');
        await this.screen.prompt(t('combat.boss_down'));
        travel(s, this.ctx.data, this.ctx.data.places[0].id);
        next = 'epilogue';
      }
    } else if (outcome === 'defeat') {
      this.tweens.add({ targets: this.sprites.player, y: STAND.player.y + 120, alpha: 0, duration: 700, ease: 'Quad.in' });
      this.ctx.audio.playSfx('defeat');
      await this.screen.prompt(t('combat.defeat'));
      const taken = payDeath(s);
      const choice = await new Promise<'back' | 'loaded'>((resolve) => this.ctx.ui.push(new DeathScreen(this.ctx, s, taken, resolve)));
      if (choice === 'loaded') {
        this.scene.start('overworld');
        return;
      }
      respawn(s, this.ctx.data);
    }
    const cam = this.cameras.main;
    cam.once('camerafadeoutcomplete', () => this.scene.start(next));
    cam.fadeOut((outcome === 'defeat' ? 900 : 300) / this.ctx.settings.value.speed);
  }

  /** The hero keeps one pet, so an older friend has to be let go first. */
  private async welcomePet(): Promise<void> {
    const { session: s, ctx: { data } } = this;
    const params = { monster: this.monsterName, pet: s.pet ? t(data.monsters[s.pet.monster].name_key) : '' };
    if (s.pet && !(await this.screen.ask('combat.release', params))) {
      await this.screen.prompt(t('combat.pet_kept', params));
      return;
    }
    adopt(s, data, this.monster.id, this.combat.enemy.hp);
    await this.screen.prompt(t('combat.pet_joined', params));
  }

  private dropList(drops: Drop[]): string {
    return drops.map((d) => (d.item === COIN ? t('combat.loot_coins', { coins: d.qty }) : itemCount(this.ctx.data.items[d.item], d.qty))).join(', ');
  }

  // --- Presentation helpers ---

  private show(side: Side, change: Partial<Fighter>): void {
    Object.assign(this.shown[side]!, change);
    this.screen.setFighter(side, this.shown[side]!);
  }

  private pop(side: Side, text: string, className: string): void {
    const y = STAND[side].y - { enemy: 120, player: 190, pet: 80 }[side] - backdropScroll(this.scale.height);
    this.screen.popNumber(STAND[side].x, y, text, className);
  }

  private lunge(side: Side): void {
    const dir = side === 'enemy' ? -1 : 1;
    this.tweens.add({ targets: this.sprites[side], x: STAND[side].x + 26 * dir, y: STAND[side].y - 12 * dir, duration: 110, yoyo: true, ease: 'Quad.out' });
  }

  private recoil(side: Side, strong: boolean): void {
    const sprite = this.sprites[side]!;
    if (this.calm) return;
    this.tweens.add({ targets: sprite, alpha: 0.25, duration: 60, yoyo: true, repeat: 2, onComplete: () => sprite.setAlpha(1) });
    this.cameras.main.shake((strong ? 260 : 140) / this.ctx.settings.value.speed, strong ? 0.014 : 0.006);
  }
}
