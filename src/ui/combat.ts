import type { GameContext } from '../core/context';
import type { ActionEvent } from '../core/input';
import { t } from '../core/i18n';
import type { Fighter, PlayerAction, Side } from '../rules/combat';
import type { ItemDef } from '../rules/data';
import { h, img } from './dom';
import { MenuScreen } from './menu';
import { SettingsScreen } from './settings';
import { TextBox } from './textbox';
import { meter } from './world';

const DIE_FACE_MS = 60;

export interface DiceView { sides: number; rolls: number[]; math: string; result?: string; tone?: 'good' | 'bad' | 'great' }

/** Battle interface: status plates, log, action grid and the dice overlay. */
export class CombatScreen extends MenuScreen {
  private box: TextBox;
  private actions: HTMLElement;
  private plates: Record<Side, { el: HTMLElement; set(f: Fighter): void }>;
  private dice = h('div', 'dice-overlay', { role: 'status' });
  private spinning: { faces: HTMLElement[]; sides: number; time: number } | null = null;
  private inventory: Record<string, number>;
  private choose: ((a: PlayerAction) => void) | null = null;
  private acknowledge: (() => void) | null = null;
  private onSkip: () => void;

  constructor(ctx: GameContext, inventory: Record<string, number>, onSkip: () => void) {
    super(ctx, 'screen-combat');
    this.inventory = inventory;
    this.onSkip = onSkip;
    this.box = new TextBox(ctx.audio);
    this.plates = { enemy: this.plate('enemy'), player: this.plate('player') };
    const attack = this.button('combat.action.attack', () => this.pick({ type: 'attack' }), 'btn-primary');
    const ability = this.lockedButton('combat.action.ability', 'combat.no_ability');
    const item = this.button('combat.action.item', () => this.openItems());
    const flee = this.button('combat.action.flee', () => this.pick({ type: 'flee' }));
    this.rows = [[attack, ability], [item, flee]];
    this.actions = h('div', 'combat-actions', { role: 'group', 'aria-label': t('combat.choose') }, attack, ability, item, flee);
    this.actions.hidden = true;
    this.dice.hidden = true;
    this.el.append(this.plates.enemy.el, this.plates.player.el, this.dice, this.box.el, this.actions);
    this.el.addEventListener('click', (e) => {
      if (!(e.target as Element).closest('.combat-actions')) this.skip();
    });
  }

  override onFocus(): void {
    if (this.choose) super.onFocus();
  }

  override onAction(e: ActionEvent): void {
    if (e.action === 'menu') this.ctx.ui.push(new SettingsScreen(this.ctx));
    else if (this.choose) super.onAction(e);
    else if (e.action === 'confirm' && !e.repeat) this.skip();
  }

  setFighter(side: Side, f: Fighter): void {
    this.plates[side].set(f);
  }

  log(text: string): void {
    this.box.waiting = false;
    this.box.show(text);
  }

  /** Shows a text and resolves when the player confirms it. */
  prompt(text: string): Promise<void> {
    this.box.show(text);
    this.box.waiting = true;
    return new Promise((resolve) => { this.acknowledge = resolve; });
  }

  chooseAction(): Promise<PlayerAction> {
    this.actions.hidden = false;
    this.box.el.hidden = true;
    return new Promise((resolve) => {
      this.choose = resolve;
      super.onFocus();
    });
  }

  /** Starts dice tumbling with random faces. */
  spin(sides: number, count: number): void {
    this.el.querySelector('.toast')?.remove();
    const faces = Array.from({ length: count }, () => h('b'));
    this.spinning = { faces, sides, time: DIE_FACE_MS };
    this.dice.replaceChildren(h('div', 'dice-row', {}, ...faces.map((f) => h('span', `die d${sides} rolling`, {}, img(`dice_d${sides}`), f))));
    this.dice.hidden = false;
    this.tumble();
  }

  /** Stops the dice on the real result and shows the sum. */
  settle(view: DiceView): void {
    this.spinning?.faces.forEach((f, i) => { f.textContent = String(view.rolls[i]); });
    this.spinning = null;
    this.dice.querySelectorAll('.die').forEach((d) => d.classList.remove('rolling'));
    this.dice.append(h('p', 'dice-math', {}, view.math));
    if (view.result) this.dice.append(h('p', `dice-result ${view.tone ?? ''}`, {}, view.result));
  }

  clearDice(): void {
    this.spinning = null;
    this.dice.hidden = true;
  }

  /** Number that floats up from a stage position given in logical units. */
  popNumber(x: number, y: number, text: string, className: string): void {
    const el = h('b', `pop ${className}`, {}, text);
    el.style.setProperty('--x', String(x));
    el.style.setProperty('--y', String(y));
    el.style.animationDuration = `${0.9 / this.ctx.settings.value.speed}s`;
    el.addEventListener('animationend', () => el.remove());
    this.el.append(el);
  }

  update(dt: number): void {
    this.box.update(dt);
    if (this.spinning && (this.spinning.time -= dt * 1000) <= 0) {
      this.spinning.time = DIE_FACE_MS;
      this.tumble();
    }
  }

  private tumble(): void {
    const s = this.spinning!;
    for (const f of s.faces) f.textContent = String(1 + Math.floor(Math.random() * s.sides));
  }

  private skip(): void {
    if (this.choose) return;
    if (this.acknowledge) {
      if (this.box.finish()) return;
      const done = this.acknowledge;
      this.acknowledge = null;
      this.ctx.audio.playSfx('ui_click');
      done();
      return;
    }
    this.box.finish();
    this.onSkip();
  }

  private pick(action: PlayerAction): void {
    const resolve = this.choose;
    this.choose = null;
    this.actions.hidden = true;
    this.box.el.hidden = false;
    (document.activeElement as HTMLElement | null)?.blur();
    resolve?.(action);
  }

  private openItems(): void {
    const usable = Object.entries(this.inventory).filter(([id, qty]) => qty > 0 && this.ctx.data.items[id].heal_dice);
    if (!usable.length) {
      this.toast(t('combat.no_items'));
      return;
    }
    this.ctx.ui.push(new ItemScreen(this.ctx, usable.map(([id, qty]) => [this.ctx.data.items[id], qty]), (item) => this.pick({ type: 'item', item })));
  }

  private plate(side: Side): { el: HTMLElement; set(f: Fighter): void } {
    const name = h('b');
    const hpText = h('span');
    const ac = h('span', 'ac');
    const bar = meter('hp');
    return {
      el: h('div', `plate plate-${side}`, {}, h('div', 'plate-line', {}, name, ac), bar.el, h('div', 'plate-line', {}, hpText)),
      set(f) {
        name.textContent = t(f.nameKey);
        hpText.textContent = t('ui.hud.hp', { hp: f.hp, max: f.maxHp });
        ac.textContent = t('ui.hud.ac', { ac: f.ac });
        bar.set(f.hp, f.maxHp);
      },
    };
  }
}

class ItemScreen extends MenuScreen {
  constructor(ctx: GameContext, items: [ItemDef, number][], onUse: (item: ItemDef) => void) {
    super(ctx, 'screen-modal');
    const buttons = items.map(([item, qty]) => {
      const el = this.button('combat.items.entry', () => {
        ctx.ui.close(this);
        onUse(item);
      });
      el.textContent = t('combat.items.entry', { item: t(item.name_key), qty });
      return el;
    });
    const back = this.button('ui.common.back', () => ctx.ui.close(this), 'btn-primary');
    this.rows = [...buttons.map((b) => [b]), [back]];
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', t('combat.items.title'));
    this.el.append(h('div', 'panel dialog', {}, h('h2', '', {}, t('combat.items.title')), ...buttons, back));
  }

  protected override cancel(): void {
    this.ctx.audio.playSfx('ui_back');
    this.ctx.ui.close(this);
  }
}
