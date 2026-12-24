import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import { armorClass, classMaxHp } from '../rules/combat';
import type { Ability, ClassDef } from '../rules/data';
import { abilityModifier } from '../rules/dice';
import { h } from './dom';
import { DialogScreen } from './menu';
import { fact, heroPortrait, PageScreen, selector, signedMod } from './page';

/** The choice at level 1. Leaving without choosing is allowed. */
export class ClassSelectScreen extends PageScreen {
  private chosen!: ClassDef;

  constructor(ctx: GameContext, onChosen: (classId: string) => void) {
    super(ctx, t('ui.class.title'));
    const classes = Object.values(ctx.data.classes).filter((c) => c.role_key);
    const tabs = Object.fromEntries(classes.map((c) => {
      const el = this.button(c.name_key, () => {}, 'choice class-card');
      el.prepend(heroPortrait(ctx, c));
      return [c.id, el];
    }));
    const select = selector(tabs, (id) => {
      this.chosen = ctx.data.classes[id];
      this.body.replaceChildren(...this.describe(this.chosen));
      this.body.scrollTop = 0;
    });
    const choose = this.button('ui.class.choose', () => ctx.ui.push(new DialogScreen(ctx, {
      title: 'ui.class.confirm_title', params: { name: t(this.chosen.name_key) }, body: 'ui.class.confirm_body', confirm: 'ui.class.confirm', cancel: 'ui.common.cancel',
      onConfirm: () => {
        ctx.ui.close(this);
        onChosen(this.chosen.id);
      },
    })), 'btn-primary');
    this.back.classList.remove('btn-primary');
    this.panel.prepend(h('header', '', {}, h('h2', '', {}, t('ui.class.title'))), h('div', 'tabs', {}, ...Object.values(tabs)));
    this.panel.append(h('div', 'pair', {}, this.back, choose));
    this.rows = [Object.values(tabs), [this.back, choose]];
    select(classes[0].id);
  }

  private describe(c: ClassDef): HTMLElement[] {
    const { items } = this.ctx.data;
    const gear = Object.values(c.equipment).map((id) => items[id]);
    const best = (Object.keys(c.stats) as Ability[]).filter((a) => abilityModifier(c.stats[a]) >= 2);
    return [
      h('p', 'quote', {}, t(c.quote_key!)),
      h('p', '', {}, t(c.role_key!)),
      h('p', 'highlight', {}, [t('ui.hud.max_hp', { max: classMaxHp(c) }), t('ui.hud.ac', { ac: armorClass(c, gear) }), ...best.map((a) => `${t(`stat.${a}`)} ${signedMod(abilityModifier(c.stats[a]))}`)].join(' · ')),
      ...c.abilities.filter((a) => a.level === 1).map((a) => fact(a.name_key, t(a.description_key))),
      fact('ui.sheet.equipment', gear.map((i) => t(i.name_key)).join(', ')),
    ];
  }
}
