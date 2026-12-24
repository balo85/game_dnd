import type { GameContext } from '../core/context';
import type { ActionEvent, Direction } from '../core/input';
import { t } from '../core/i18n';
import { MAX_LEVEL, type Session } from '../core/session';
import { classMaxHp } from '../rules/combat';
import { h } from './dom';
import { DialogScreen, MenuScreen } from './menu';
import { SettingsScreen } from './settings';
import type { Screen } from './stack';
import { TextBox } from './textbox';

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
  onQuit(): void;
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
  private plate: HTMLElement;

  constructor(ctx: GameContext, host: WorldHost) {
    this.ctx = ctx;
    this.host = host;
    this.plate = h('div', 'plate hud', {},
      h('div', 'plate-line', {}, this.level, this.hpText), this.hp.el, h('div', 'plate-line', {}, this.xpText), this.xp.el, this.objective);
    this.el = h('section', 'screen screen-world', {}, this.plate);
  }

  refresh(s: Session): void {
    const cls = this.ctx.data.classes[s.classId];
    const max = classMaxHp(cls);
    this.level.textContent = t('ui.hud.level', { level: s.level });
    this.hpText.textContent = t('ui.hud.hp', { hp: s.hp, max });
    this.xpText.textContent = t('ui.hud.xp', { xp: s.xp, next: cls.xp_to_next });
    this.hp.set(s.hp, max);
    this.xp.set(s.xp, cls.xp_to_next);
    this.objective.textContent = t(s.level >= MAX_LEVEL ? 'ui.hud.objective_done' : 'ui.hud.objective');
    Object.assign(this.el.dataset, { x: s.position.x, y: s.position.y, facing: s.position.facing });
  }

  /** Turns the plate see-through while the hero, at a stage position in logical units, walks behind it. */
  trackHero(x: number, y: number): void {
    this.plate.classList.toggle('faded', x < 184 && y < 130);
  }

  onFocus(): void {
    (document.activeElement as HTMLElement | null)?.blur();
    this.host.setPaused(false);
  }

  onBlur(): void {
    this.host.setPaused(true);
  }

  onAction({ action, repeat }: ActionEvent): void {
    if (repeat) return;
    if (action === 'confirm') this.host.onInteract();
    else if (action === 'menu') this.ctx.ui.push(new PauseScreen(this.ctx, () => this.host.onQuit()));
    else if (action === 'up' || action === 'down' || action === 'left' || action === 'right') this.host.onDirection(action);
  }
}

export class PauseScreen extends MenuScreen {
  constructor(ctx: GameContext, onQuit: () => void) {
    super(ctx, 'screen-modal');
    const resume = this.button('ui.pause.resume', () => ctx.ui.close(this), 'btn-primary');
    const settings = this.button('ui.title.settings', () => ctx.ui.push(new SettingsScreen(ctx)));
    const quit = this.button('ui.pause.quit', () => ctx.ui.push(new DialogScreen(ctx, {
      title: 'ui.quit.title', body: 'ui.quit.body', confirm: 'ui.quit.confirm', cancel: 'ui.common.cancel', onConfirm: onQuit,
    })));
    this.rows = [[resume], [settings], [quit]];
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', t('ui.pause.title'));
    this.el.append(h('div', 'panel dialog', {}, h('h2', '', {}, t('ui.pause.title')), resume, settings, quit));
  }

  protected override cancel(): void {
    this.ctx.audio.playSfx('ui_back');
    this.ctx.ui.close(this);
  }

  protected override menu(): void {
    this.cancel();
  }
}

/** Text shown over the game, one i18n key per page. */
export class MessageScreen implements Screen {
  readonly el: HTMLElement;
  private ctx: GameContext;
  private box: TextBox;
  private pages: string[];
  private onDone: () => void;

  constructor(ctx: GameContext, pages: string[], onDone: () => void = () => {}) {
    this.ctx = ctx;
    this.pages = [...pages];
    this.onDone = onDone;
    this.box = new TextBox(ctx.audio);
    this.el = h('section', 'screen screen-message', {}, this.box.el);
    this.el.addEventListener('click', () => this.advance());
    this.box.show(t(this.pages.shift()!));
  }

  update(dt: number): void {
    this.box.update(dt);
  }

  onAction({ action, repeat }: ActionEvent): void {
    if (!repeat && (action === 'confirm' || action === 'cancel')) this.advance();
  }

  private advance(): void {
    if (this.box.finish()) return;
    this.ctx.audio.playSfx('ui_click');
    const next = this.pages.shift();
    if (next) this.box.show(t(next));
    else {
      this.ctx.ui.close(this);
      this.onDone();
    }
  }
}
