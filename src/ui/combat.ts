import type { GameContext } from '../core/context';
import type { ActionEvent } from '../core/input';
import { t } from '../core/i18n';
import { usableInFight, type AbilityOption, type Ally, type Combat, type Fighter, type PlayerAction, type Side } from '../rules/combat';
import type { ItemDef } from '../rules/data';
import { h, img } from './dom';
import { itemFacts, itemName } from './item';
import { ChoiceScreen, DialogScreen, MenuScreen } from './menu';
import { SettingsScreen } from './settings';
import { TextBox } from './textbox';
import { meter } from './world';

const DIE_FACE_MS = 60;

export interface Die { sides: number; value: number }
export interface DiceView { dice: Die[]; math: string; result?: string; tone?: 'good' | 'bad' | 'great' }

/** Battle interface: status plates, log, action grid and the dice overlay. */
export class CombatScreen extends MenuScreen {
  private box: TextBox;
  private actions: HTMLElement;
  private plates: Record<Side, { el: HTMLElement; set(f: Fighter): void }>;
  private dice = h('div', 'dice-overlay', { role: 'status' });
  private spinning: { faces: { el: HTMLElement; sides: number }[]; time: number } | null = null;
  private inventory: Record<string, number>;
  private choose: ((a: PlayerAction) => void) | null = null;
  private acknowledge: (() => void) | null = null;
  private onSkip: () => void;
  private fight: Combat | null;
  private poison = h('span', 'poisoned');

  constructor(ctx: GameContext, inventory: Record<string, number>, /** Null for a hero without a class. */ fight: Combat | null, boss: boolean, onSkip: () => void) {
    super(ctx, 'screen-combat');
    this.inventory = inventory;
    this.onSkip = onSkip;
    this.fight = fight;
    this.box = new TextBox(ctx.audio);
    this.plates = { enemy: this.plate('enemy'), player: this.plate('player'), pet: this.plate('pet') };
    this.plates.pet.el.hidden = true;
    this.poison.hidden = true;
    this.poison.textContent = t('combat.poisoned');
    this.plates.player.el.lastElementChild!.prepend(this.poison);
    const attack = this.button('combat.action.attack', () => this.pick({ type: 'attack' }), 'btn-primary');
    const ability = fight
      ? this.button('combat.action.ability', () => ctx.ui.push(new AbilityScreen(ctx, fight.options(), (a) => this.aim(a))))
      : this.lockedButton('combat.action.ability', 'combat.no_ability');
    const item = this.button('combat.action.item', () => this.openItems());
    const flee = boss ? this.lockedButton('combat.action.flee', 'combat.no_flee') : this.button('combat.action.flee', () => this.pick({ type: 'flee' }));
    this.rows = [[attack, ability], [item, flee]];
    this.actions = h('div', 'combat-actions', { role: 'group', 'aria-label': t('combat.choose') }, attack, ability, item, flee);
    this.actions.hidden = true;
    this.dice.hidden = true;
    this.el.append(this.plates.enemy.el, this.plates.pet.el, this.plates.player.el, this.dice, this.box.el, this.actions);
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

  setPoisoned(on: boolean): void {
    this.poison.hidden = !on;
  }

  dropPet(): void {
    this.plates.pet.el.hidden = true;
  }

  /** Yes or no question over the fight. */
  ask(key: string, params: Record<string, string>): Promise<boolean> {
    return new Promise((resolve) => this.ctx.ui.push(new DialogScreen(this.ctx, {
      title: `${key}.title`, body: `${key}.body`, params, confirm: `${key}.confirm`, cancel: `${key}.cancel`, onConfirm: () => resolve(true), onCancel: () => resolve(false),
    })));
  }

  setFighter(side: Side, f: Fighter): void {
    if (side === 'pet') this.plates.pet.el.hidden = false;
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
  spin(dice: Die[]): void {
    this.el.querySelector('.toast')?.remove();
    const faces = dice.map(({ sides }) => ({ el: h('b'), sides }));
    this.spinning = { faces, time: DIE_FACE_MS };
    this.dice.replaceChildren(h('div', 'dice-row', {}, ...faces.map(({ el, sides }) => h('span', `die d${sides} rolling`, {}, img(`dice_d${sides}`), el))));
    this.dice.hidden = false;
    this.tumble();
  }

  /** Stops the dice on the real result and shows the sum. */
  settle(view: DiceView): void {
    this.spinning?.faces.forEach((f, i) => { f.el.textContent = String(view.dice[i].value); });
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
    for (const { el, sides } of this.spinning!.faces) el.textContent = String(1 + Math.floor(Math.random() * sides));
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

  /** Asks who gets a cure when both hero and pet need one. */
  private aim(action: Extract<PlayerAction, { type: 'ability' | 'item' }>): void {
    const heals = action.type === 'item' ? action.item.heal_dice : action.ability.effect.kind === 'heal';
    const { wounded = [], pet = null } = this.fight ?? {};
    // A potion that also cures poison is for whoever drinks it, and only the hero can be poisoned.
    if (!heals || !pet || !wounded.includes('pet')) this.pick(action);
    else if (wounded.length === 1) this.pick({ ...action, target: 'pet' });
    else this.ctx.ui.push(new ChoiceScreen<Ally>(this.ctx, 'combat.target.title', { player: t('combat.target.player'), pet: t(pet.nameKey) }, (target) => this.pick({ ...action, target })));
  }

  private openItems(): void {
    const usable = Object.entries(this.inventory).filter(([id, qty]) => qty > 0 && usableInFight(this.ctx.data.items[id]));
    if (!usable.length && !this.fight) {
      this.toast(t('combat.no_items'));
      return;
    }
    this.ctx.ui.push(new ItemScreen(this.ctx, usable.map(([id, qty]) => [this.ctx.data.items[id], qty]), this.fight, (a) => (a.type === 'item' ? this.aim(a) : this.pick(a))));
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

/** Ability menu. Spent or recharging abilities stay visible but locked. */
class AbilityScreen extends MenuScreen {
  constructor(ctx: GameContext, options: AbilityOption[], onUse: (a: Extract<PlayerAction, { type: 'ability' }>) => void) {
    super(ctx, 'screen-modal');
    const buttons = options.map(({ ability, damageType, ready, usesLeft, suits }) => {
      const reason = !suits ? 'combat.ability.unsuited' : usesLeft === 0 ? 'combat.ability.spent' : 'combat.ability.cooling';
      const el = ready ? this.button(ability.name_key, () => {
        ctx.ui.close(this);
        onUse({ type: 'ability', ability, damageType });
      }) : this.lockedButton(ability.name_key, reason);
      const state = !suits ? t(reason) : usesLeft === null ? t(ready ? 'combat.ability.ready' : 'combat.ability.cooling') : t('combat.ability.uses', { left: usesLeft, uses: ability.uses! });
      el.classList.add('btn-ability');
      el.replaceChildren(
        ...(damageType ? [h('img', 'icon', { src: ctx.assets.images[`spell_${damageType}`], alt: '' })] : []),
        h('span', '', {}, damageType ? `${t(ability.name_key)}: ${t(`damage.${damageType}`)}` : t(ability.name_key), h('small', '', {}, state)));
      return el;
    });
    const back = this.button('ui.common.back', () => ctx.ui.close(this), 'btn-primary');
    const columns = buttons.length > 2 ? 2 : 1;
    for (let i = 0; i < buttons.length; i += columns) this.rows.push(buttons.slice(i, i + columns));
    this.rows.push([back]);
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', t('combat.ability.title'));
    this.el.append(h('div', 'panel dialog', {}, h('h2', '', {}, t('combat.ability.title')), h('div', columns > 1 ? 'pair scroll ability-list' : 'list', {}, ...buttons), back));
  }

  protected override cancel(): void {
    this.ctx.audio.playSfx('ui_back');
    this.ctx.ui.close(this);
  }
}

class ItemScreen extends MenuScreen {
  constructor(ctx: GameContext, items: [ItemDef, number][], fight: Combat | null, onUse: (a: PlayerAction) => void) {
    super(ctx, 'screen-modal');
    const buttons = items.map(([item, qty]) => {
      const el = this.button('combat.items.entry', () => {
        ctx.ui.close(this);
        onUse({ type: 'item', item });
      });
      el.replaceChildren(t('combat.items.entry', { item: itemName(item), qty }), h('small', '', {}, itemFacts(item)));
      el.classList.add('btn-tame');
      return el;
    });
    if (fight) {
      const odds = fight.tameOdds();
      const tame = odds ? this.button('combat.tame', () => {
        ctx.ui.close(this);
        onUse({ type: 'tame' });
      }) : this.lockedButton('combat.tame', 'combat.untamable');
      tame.append(h('small', '', {}, odds ? t('combat.tame_odds', { percent: (21 - odds.needs) * 5 }) : t('combat.untamable')));
      tame.classList.add('btn-tame');
      buttons.unshift(tame);
    }
    const back = this.button('ui.common.back', () => ctx.ui.close(this), 'btn-primary');
    this.rows = [...buttons.map((b) => [b]), [back]];
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', t('combat.items.title'));
    this.el.append(h('div', 'panel dialog', {}, h('h2', '', {}, t('combat.items.title')), h('div', 'list scroll', {}, ...buttons), back));
  }

  protected override cancel(): void {
    this.ctx.audio.playSfx('ui_back');
    this.ctx.ui.close(this);
  }
}
