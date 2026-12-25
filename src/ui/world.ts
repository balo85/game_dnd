import type { GameContext } from '../core/context';
import type { ActionEvent, Direction } from '../core/input';
import { t } from '../core/i18n';
import { currentSession, exitLocked, gameCompleted, hasClass, maxHp, nextLevelXp, type Session } from '../core/session';
import { STAGE_WIDTH } from '../core/layout';
import type { Line } from '../rules/data';
import { BagScreen } from './bag';
import { BestiaryScreen } from './bestiary';
import { h } from './dom';
import { DialogScreen, MenuScreen } from './menu';
import { openSaves } from './saves';
import { SettingsScreen } from './settings';
import { SheetScreen } from './sheet';
import type { Screen } from './stack';
import { TextBox } from './textbox';
import { WorldMapScreen } from './world-map';

/** CSS pixels a finger may drift during a tap. */
const TAP_TOLERANCE = 12;
const MAX_NOTICES = 3;

export function meter(className: string): { el: HTMLElement; set(value: number, max: number): void } {
  const fill = h('i');
  const el = h('div', `meter ${className}`, {}, fill);
  return {
    el,
    set(value, max) {
      const ratio = max > 0 ? value / max : 0;
      fill.style.width = `${ratio * 100}%`;
      el.classList.toggle('low', ratio <= 0.35);
    },
  };
}

export interface WorldHost {
  onDirection(direction: Direction): void;
  onInteract(): void;
  /** A tap on the map, at a stage position in logical units. */
  onTap(x: number, y: number): void;
  onQuit(): void;
  /** A saved game has taken the place of the current one. */
  onLoaded(): void;
  /** Fast travel to a visited place. */
  onTravel(biome: string): void;
  setPaused(paused: boolean): void;
}

/** Exploration HUD. The map itself is drawn by the scene behind it. */
export class WorldScreen implements Screen {
  readonly el: HTMLElement;
  private ctx: GameContext;
  private host: WorldHost;
  private level = h('b');
  private hpText = h('span');
  private xpText = h('span');
  private hp = meter('hp');
  private xp = meter('xp');
  private objective = h('p', 'objective');
  private pet = h('div', 'plate-line pet-line');
  private plate: HTMLElement;
  private notices = h('div', 'notices', { 'aria-live': 'polite' });

  constructor(ctx: GameContext, host: WorldHost) {
    this.ctx = ctx;
    this.host = host;
    this.plate = h('div', 'plate hud', {},
      h('div', 'plate-line', {}, this.level, this.hpText), this.hp.el, h('div', 'plate-line', {}, this.xpText), this.xp.el, this.pet, this.objective);
    this.el = h('section', 'screen screen-world', {}, this.plate, this.notices);
    // A swipe also ends in a click, so the finger must not have moved.
    let down = { x: 0, y: 0 };
    this.el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
    this.el.addEventListener('click', (e) => {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > TAP_TOLERANCE) return;
      const box = this.el.getBoundingClientRect();
      const unit = box.width / STAGE_WIDTH;
      host.onTap((e.clientX - box.left) / unit, (e.clientY - box.top) / unit);
    });
  }

  /** Short text that fades away without stopping the game. */
  notify(text: string): void {
    const el = h('p', '', {}, text);
    el.addEventListener('animationend', () => el.remove());
    this.notices.append(el);
    while (this.notices.childElementCount > MAX_NOTICES) this.notices.firstElementChild!.remove();
  }

  refresh(s: Session): void {
    const { data } = this.ctx;
    const max = maxHp(s, data);
    this.level.textContent = t('ui.hud.level', { level: s.level });
    this.hpText.textContent = t('ui.hud.hp', { hp: s.hp, max });
    const next = nextLevelXp(s, data);
    this.xpText.textContent = next === null ? t('ui.hud.xp_max', { xp: s.xp }) : t('ui.hud.xp', { xp: s.xp, next });
    this.hp.set(s.hp, max);
    const base = data.levels[s.level];
    this.xp.set(next === null ? 1 : s.xp - base, next === null ? 1 : next - base);
    this.pet.hidden = !s.pet;
    if (s.pet) {
      const def = data.monsters[s.pet.monster];
      this.pet.replaceChildren(h('span', '', {}, t(def.name_key)), h('span', '', {}, t('ui.hud.hp', { hp: s.pet.hp, max: def.stats.hp })));
    }
    this.objective.textContent = this.objectiveText(s);
    Object.assign(this.el.dataset, { biome: s.position.biome, x: s.position.x, y: s.position.y, facing: s.position.facing });
  }

  private objectiveText(s: Session): string {
    const { biomes, items } = this.ctx.data;
    const biome = biomes[s.position.biome];
    if (!hasClass(s)) return t(s.level >= 1 ? 'ui.hud.objective_temple' : 'ui.hud.objective');
    if (gameCompleted(s, this.ctx.data)) return t('ui.hud.objective_free');
    if (!biome.quest_item) return t(biome.objective_key!);
    if (s.completedBiomes.includes(biome.id)) return t('ui.hud.objective_completed');
    return exitLocked(s, this.ctx.data) ? t('ui.hud.objective_quest', { item: t(items[biome.quest_item].name_key) }) : t('ui.hud.objective_exit');
  }

  /** Turns the plate see-through while the hero, at a stage position in logical units, walks behind it. */
  trackHero(x: number, y: number): void {
    this.plate.classList.toggle('faded', x < 184 && y < 130);
  }

  onFocus(): void {
    (document.activeElement as HTMLElement | null)?.blur();
    // Potions and gear can change while a menu is open.
    this.refresh(currentSession());
    this.host.setPaused(false);
  }

  onBlur(): void {
    this.host.setPaused(true);
  }

  onAction({ action, repeat }: ActionEvent): void {
    if (repeat) return;
    if (action === 'confirm') this.host.onInteract();
    else if (action === 'menu') this.ctx.ui.push(new PauseScreen(this.ctx, this.host));
    else if (action === 'bag') this.ctx.ui.push(new BagScreen(this.ctx, currentSession()));
    else if (action === 'map') this.ctx.ui.push(new WorldMapScreen(this.ctx, currentSession(), (id) => this.host.onTravel(id)));
    else if (action === 'up' || action === 'down' || action === 'left' || action === 'right') this.host.onDirection(action);
  }
}

export class PauseScreen extends MenuScreen {
  constructor(ctx: GameContext, host: Pick<WorldHost, 'onQuit' | 'onTravel' | 'onLoaded'>) {
    super(ctx, 'screen-modal');
    const resume = this.button('ui.pause.resume', () => ctx.ui.close(this), 'btn-primary');
    const open = (key: string, screen: () => Screen): HTMLButtonElement => this.button(key, () => ctx.ui.push(screen()));
    const sheet = open('ui.pause.sheet', () => new SheetScreen(ctx, currentSession()));
    const bag = open('ui.pause.bag', () => new BagScreen(ctx, currentSession()));
    const map = open('ui.pause.map', () => new WorldMapScreen(ctx, currentSession(), (id) => {
      ctx.ui.close(this);
      host.onTravel(id);
    }));
    const bestiary = open('ui.pause.bestiary', () => new BestiaryScreen(ctx, currentSession()));
    const save = this.button('ui.pause.save', () => openSaves(ctx, 'save'));
    const load = this.button('ui.title.load', () => openSaves(ctx, 'load', () => host.onLoaded()));
    const settings = this.button('ui.title.settings', () => ctx.ui.push(new SettingsScreen(ctx)));
    const quit = this.button('ui.pause.quit', () => ctx.ui.push(new DialogScreen(ctx, {
      title: 'ui.quit.title', body: quitText(ctx), confirm: 'ui.quit.confirm', cancel: 'ui.common.cancel', onConfirm: () => host.onQuit(),
    })));
    this.rows = [[resume], [sheet, bag], [map, bestiary], [save, load], [settings, quit]];
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', t('ui.pause.title'));
    this.el.append(h('div', 'panel dialog pause', {}, h('h2', '', {}, t('ui.pause.title')), resume, h('div', 'pair', {}, sheet, bag, map, bestiary, save, load, settings, quit)));
  }

  protected override cancel(): void {
    this.ctx.audio.playSfx('ui_back');
    this.ctx.ui.close(this);
  }

  protected override menu(): void {
    this.cancel();
  }
}

/** What the player loses by leaving now. */
function quitText({ saves }: GameContext): string {
  if (!saves.user) return 'ui.quit.body';
  return saves.unsaved ? 'ui.quit.body_unsaved' : 'ui.quit.body_saved';
}

/** Text shown over the game, one line of dialogue per page. */
export class MessageScreen implements Screen {
  readonly el: HTMLElement;
  private ctx: GameContext;
  private box: TextBox;
  private speaker = h('b', 'speaker');
  private pages: Line[];
  private onDone: () => void;

  constructor(ctx: GameContext, pages: Line[], onDone: () => void = () => {}) {
    this.ctx = ctx;
    this.pages = [...pages];
    this.onDone = onDone;
    this.box = new TextBox(ctx.audio);
    this.el = h('section', 'screen screen-message', {}, this.speaker, this.box.el);
    this.el.addEventListener('click', () => this.advance());
    this.show(this.pages.shift()!);
  }

  update(dt: number): void {
    this.box.update(dt);
  }

  onAction({ action, repeat }: ActionEvent): void {
    if (!repeat && (action === 'confirm' || action === 'cancel')) this.advance();
  }

  private show(line: Line): void {
    this.speaker.hidden = !line.speaker_key;
    this.speaker.textContent = line.speaker_key ? t(line.speaker_key) : '';
    this.box.show(t(line.text_key, line.params));
  }

  private advance(): void {
    if (this.box.finish()) return;
    this.ctx.audio.playSfx('ui_click');
    const next = this.pages.shift();
    if (next) this.show(next);
    else {
      this.ctx.ui.close(this);
      this.onDone();
    }
  }
}
