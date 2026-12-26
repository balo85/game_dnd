import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import { craftBlock, lockedBy } from '../core/inventory';
import type { Session } from '../core/session';
import type { ItemDef, NpcDef, RecipeDef, Tier } from '../rules/data';
import { ItemListScreen } from './bag';
import { BrewScreen } from './brew';
import { h } from './dom';
import { EnchantScreen } from './enchant';
import { ForgeScreen } from './forge';
import { itemName } from './item';
import { StitchScreen } from './stitch';

const SCREENS = { alchemy: BrewScreen, tailoring: StitchScreen, forging: ForgeScreen, enchanting: EnchantScreen };
const TIERS: Record<Tier, string> = { minor: 'ui.craft.tier.minor', major: 'ui.craft.tier.major', epic: 'ui.craft.tier.epic' };

/** Recipes of one artisan by tier, with the materials at hand. */
export class CraftScreen extends ItemListScreen {
  private bgm: string;
  private recipes: RecipeDef[];

  constructor(ctx: GameContext, session: Session, npc: NpcDef, bgm: string) {
    super(ctx, session, t(npc.name_key), t(npc.greeting_key!));
    this.bgm = bgm;
    this.recipes = Object.values(ctx.data.recipes).filter((r) => r.minigame_type === npc.trade);
    this.refresh();
  }

  override onFocus(): void {
    this.ctx.audio.playMusic(this.bgm);
    super.onFocus();
  }

  protected render(): void {
    const { session, ctx: { data } } = this;
    const entries: HTMLElement[] = [];
    const sections = (Object.keys(TIERS) as Tier[]).flatMap((tier) => {
      const recipes = this.recipes.filter((r) => r.tier === tier);
      const gate = lockedBy(session, data, recipes[0]);
      const list = recipes.map((recipe) => {
        const item = data.items[recipe.result_item_id];
        const needs = recipe.ingredients.map((i) => t('ui.craft.need', { item: itemName(data.items[i.item_id]), have: session.inventory[i.item_id] ?? 0, qty: i.qty })).join(' · ');
        return this.entry(item, '', () => this.make(recipe, item), craftBlock(session, data, recipe) !== null, h('small', 'needs', {}, needs));
      });
      entries.push(...list);
      return [h('h3', '', {}, t(TIERS[tier])), ...(gate ? [h('p', 'gate', {}, t('ui.craft.gate', { place: t(gate.name_key) }))] : []), h('div', 'list', {}, ...list)];
    });
    this.body.replaceChildren(...sections);
    this.rows = [...entries.map((b) => [b]), [this.back]];
  }

  private make(recipe: RecipeDef, item: ItemDef): void {
    const { session, ctx } = this;
    const block = craftBlock(session, ctx.data, recipe);
    if (block === 'locked') this.refuse('ui.craft.gate', { place: t(lockedBy(session, ctx.data, recipe)!.name_key) });
    else if (block) this.refuse(block === 'missing' ? 'ui.craft.missing' : 'ui.bag.full');
    else this.ask(item, 'ui.craft.make', 'ui.item.facts', {}, () => ctx.ui.push(new SCREENS[recipe.minigame_type](ctx, session, recipe, () => this.refresh())));
  }
}
