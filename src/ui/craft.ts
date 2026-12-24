import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import { craftBlock } from '../core/inventory';
import type { Session } from '../core/session';
import type { ItemDef, RecipeDef } from '../rules/data';
import { ItemListScreen } from './bag';
import { BrewScreen } from './brew';
import { h } from './dom';
import { ForgeScreen } from './forge';
import { itemName } from './item';
import { selector } from './page';
import { StitchScreen } from './stitch';

type Trade = RecipeDef['minigame_type'];
const SCREENS = { alchemy: BrewScreen, tailoring: StitchScreen, forging: ForgeScreen };

/** Recipes of the workbench by trade, with the materials at hand. */
export class CraftScreen extends ItemListScreen {
  private bgm: string;
  private trade: Trade = 'alchemy';
  private tabs: Record<Trade, HTMLButtonElement>;

  constructor(ctx: GameContext, session: Session, bgm: string) {
    super(ctx, session, t('ui.craft.title'), t('ui.craft.intro'));
    this.bgm = bgm;
    const tab = (key: string): HTMLButtonElement => this.button(key, () => {}, 'choice');
    this.tabs = { alchemy: tab('ui.craft.alchemy'), tailoring: tab('ui.craft.tailoring'), forging: tab('ui.craft.forging') };
    const select = selector(this.tabs, (trade) => {
      this.trade = trade;
      // The tab gets the focus, so the new list must not restore it to an old entry.
      this.focused = this.tabs[trade];
      this.refresh();
      this.body.scrollTop = 0;
    });
    this.panel.insertBefore(h('div', 'tabs', {}, ...Object.values(this.tabs)), this.body);
    select('alchemy');
  }

  override onFocus(): void {
    this.ctx.audio.playMusic(this.bgm);
    super.onFocus();
  }

  protected render(): void {
    const { session, ctx: { data } } = this;
    const entries = Object.values(data.recipes).filter((r) => r.minigame_type === this.trade).map((recipe) => {
      const item = data.items[recipe.result_item_id];
      const needs = recipe.ingredients.map((i) => t('ui.craft.need', { item: itemName(data.items[i.item_id]), have: session.inventory[i.item_id] ?? 0, qty: i.qty })).join(' · ');
      return this.entry(item, '', () => this.make(recipe, item), craftBlock(session, data, recipe) !== null, needs);
    });
    this.body.replaceChildren(h('div', 'list', {}, ...entries));
    this.rows = [Object.values(this.tabs), ...entries.map((b) => [b]), [this.back]];
  }

  private make(recipe: RecipeDef, item: ItemDef): void {
    const block = craftBlock(this.session, this.ctx.data, recipe);
    if (block) this.refuse(block === 'missing' ? 'ui.craft.missing' : 'ui.bag.full');
    else this.ask(item, 'ui.craft.make', 'ui.item.facts', {}, () => this.ctx.ui.push(new SCREENS[recipe.minigame_type](this.ctx, this.session, recipe, () => this.refresh())));
  }
}
