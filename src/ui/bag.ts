import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import { buy, buyPrice, capacity, discard, drink, equip, ownsUnique, sell, sellPrice, slotsUsed, suits, unequip, woundedAllies } from '../core/inventory';
import type { Session } from '../core/session';
import type { ItemDef, NpcDef, Slot } from '../rules/data';
import { h } from './dom';
import { itemFacts, itemIcon, itemName, itemUsers } from './item';
import { ChoiceScreen, DialogScreen } from './menu';
import type { Ally } from '../rules/combat';
import { PageScreen, selector } from './page';

/** Page with coins, free slots and a list of items that open a confirmation. */
export abstract class ItemListScreen extends PageScreen {
  protected session: Session;
  private purse = h('span');
  private room = h('span');

  constructor(ctx: GameContext, session: Session, title: string, intro?: string) {
    super(ctx, title);
    this.session = session;
    this.panel.prepend(h('header', '', {}, h('h2', '', {}, title), ...(intro ? [h('p', '', {}, intro)] : []), h('div', 'plate-line purse', { 'aria-live': 'polite' }, h('span', 'coins', {}, h('img', 'icon', { src: ctx.assets.images.gold_coin, alt: '' }), this.purse), this.room)));
  }

  /** Rebuilds the list, keeping the focus near the same entry. */
  protected abstract render(): void;

  protected refresh(): void {
    const { session, ctx } = this;
    this.purse.textContent = t('ui.bag.coins', { coins: session.coins });
    this.room.textContent = t('ui.bag.slots', { used: slotsUsed(session, ctx.data), total: capacity(session, ctx.data) });
    const row = this.rows.findIndex((r) => r.includes(this.focused!));
    const scroll = this.body.scrollTop;
    this.render();
    this.body.scrollTop = scroll;
    if (row < 0 || this.focused?.isConnected) return;
    this.focused = this.rows[Math.min(row, this.rows.length - 1)][0];
    this.onFocus();
  }

  protected entry(item: ItemDef, side: string, onClick: () => void, dim = false, ...details: HTMLElement[]): HTMLButtonElement {
    const el = this.button(item.name_key, onClick, `btn-ability btn-item${dim ? ' dim' : ''}`);
    const users = itemUsers(this.ctx, item);
    el.replaceChildren(itemIcon(this.ctx, item), h('span', '', {}, itemName(item), h('small', '', {}, itemFacts(item)), ...details, ...(item.rarity ? [h('small', `rarity ${item.rarity}`, {}, t(item.rarity === 'unique' ? 'ui.item.rarity.unique' : 'ui.item.rarity.rare'))] : []), ...(users ? [h('small', suits(this.session, item) ? 'users' : 'users unsuited', {}, users)] : [])), h('b', '', {}, side));
    return el;
  }

  protected refuse(key: string, params: Record<string, string> = {}): void {
    this.ctx.audio.playSfx('ui_locked');
    this.toast(t(key, params));
  }

  protected ask(item: ItemDef, confirm: string, body: string, params: Record<string, string | number>, onConfirm: () => void): void {
    const users = itemUsers(this.ctx, item);
    const facts = users ? t('ui.item.worn_by', { facts: itemFacts(item), users }) : itemFacts(item);
    this.ctx.ui.push(new DialogScreen(this.ctx, { title: 'ui.item.title', params: { item: itemName(item), facts, ...params }, body, confirm, cancel: 'ui.common.cancel', onConfirm }));
  }
}

/** What the hero wears and carries. */
export class BagScreen extends ItemListScreen {
  constructor(ctx: GameContext, session: Session) {
    super(ctx, session, t('ui.bag.title'));
    this.refresh();
  }

  protected render(): void {
    const { session, ctx: { data } } = this;
    const worn = (Object.entries(session.equipment) as [Slot, string][]).map(([slot, id]) => this.entry(data.items[id], t(`slot.${slot}`), () => this.takeOff(slot, data.items[id])));
    const carried = Object.entries(session.inventory).filter(([, qty]) => qty > 0).map(([id, qty]) => {
      const item = data.items[id];
      return this.entry(item, `x${qty}`, () => (item.heal_dice ? this.drink(item) : item.slot ? this.wear(item) : this.throwAway(item, qty)), !suits(session, item));
    });
    this.body.replaceChildren(
      h('h3', '', {}, t('ui.bag.worn')), h('div', 'list', {}, ...worn),
      h('h3', '', {}, t('ui.bag.carried')), carried.length ? h('div', 'list', {}, ...carried) : h('p', '', {}, t('ui.bag.empty')));
    this.rows = [...[...worn, ...carried].map((b) => [b]), [this.back]];
  }

  private takeOff(slot: Slot, item: ItemDef): void {
    if (slot === 'weapon') this.refuse('ui.bag.keep_weapon');
    else this.ask(item, 'ui.bag.take_off', 'ui.item.facts', {}, () => {
      if (unequip(this.session, this.ctx.data, slot)) this.refuse('ui.bag.full');
      else this.refresh();
    });
  }

  private wear(item: ItemDef): void {
    if (!suits(this.session, item)) this.refuse('ui.bag.unsuited');
    else this.ask(item, 'ui.bag.wear', 'ui.item.facts', {}, () => {
      if (equip(this.session, this.ctx.data, item)) this.refuse('ui.bag.full');
      else this.refresh();
    });
  }

  private throwAway(item: ItemDef, qty: number): void {
    this.ask(item, 'ui.bag.discard', 'ui.bag.discard_body', { qty }, () => {
      discard(this.session, item);
      this.refresh();
    });
  }

  private drink(item: ItemDef): void {
    const { session, ctx } = this;
    const wounded = woundedAllies(session, ctx.data);
    if (wounded.length > 1) {
      const pet = t(ctx.data.monsters[session.pet!.monster].name_key);
      ctx.ui.push(new ChoiceScreen<Ally>(ctx, 'combat.target.title', { player: t('combat.target.player'), pet }, (target) => this.give(item, target)));
    } else this.give(item, wounded[0] ?? 'player');
  }

  private give(item: ItemDef, target: Ally): void {
    this.ask(item, target === 'pet' ? 'ui.bag.give_pet' : 'ui.bag.drink', 'ui.item.facts', {}, () => {
      const gained = drink(this.session, this.ctx.data, item, target);
      if (!gained) {
        this.refuse('ui.bag.healthy');
        return;
      }
      this.ctx.audio.playSfx('heal');
      this.refresh();
      this.toast(t(target === 'pet' ? 'ui.bag.pet_healed' : 'ui.bag.healed', { hp: gained }));
    });
  }
}

/** The merchant's counter. */
export class ShopScreen extends ItemListScreen {
  private tabs: Record<'buy' | 'sell', HTMLButtonElement>;
  private mode: 'buy' | 'sell' = 'buy';
  private stock: ItemDef[];

  constructor(ctx: GameContext, session: Session, npc: NpcDef) {
    super(ctx, session, t(npc.name_key), t(npc.greeting_key!));
    this.stock = npc.stock!.map((id) => ctx.data.items[id]).sort((a, b) => Number(!!a.rarity) - Number(!!b.rarity));
    const tab = (key: string): HTMLButtonElement => this.button(key, () => {}, 'choice');
    this.tabs = { buy: tab('ui.shop.buy'), sell: tab('ui.shop.sell') };
    const select = selector(this.tabs, (mode) => {
      this.mode = mode;
      // The tab gets the focus, so the new list must not restore it to an old entry.
      this.focused = this.tabs[mode];
      this.refresh();
      this.body.scrollTop = 0;
    });
    this.panel.insertBefore(h('div', 'tabs', {}, this.tabs.buy, this.tabs.sell), this.body);
    select('buy');
  }

  protected render(): void {
    const { session, ctx: { data } } = this;
    const price = (coins: number): string => t('ui.bag.coins', { coins });
    const entries = this.mode === 'buy'
      ? this.stock.map((i) => this.entry(i, ownsUnique(session, i) ? t('ui.shop.owned') : price(buyPrice(session, data, i)), () => this.buy(i), !suits(session, i) || ownsUnique(session, i) || buyPrice(session, data, i) > session.coins))
      : Object.keys(session.inventory).map((id) => data.items[id]).filter((i) => session.inventory[i.id] > 0 && sellPrice(session, data, i) !== null)
        .map((i) => this.entry(i, `x${session.inventory[i.id]} · ${price(sellPrice(session, data, i)!)}`, () => this.sell(i)));
    // Rare goods close the counter, under their own title.
    const common = this.mode === 'buy' ? this.stock.filter((i) => !i.rarity).length : entries.length;
    this.body.replaceChildren(
      entries.length ? h('div', 'list', {}, ...entries.slice(0, common)) : h('p', '', {}, t('ui.shop.nothing')),
      ...(common < entries.length ? [h('h3', '', {}, t('ui.shop.rare')), h('div', 'list', {}, ...entries.slice(common))] : []));
    this.rows = [[this.tabs.buy, this.tabs.sell], ...entries.map((b) => [b]), [this.back]];
  }

  private buy(item: ItemDef): void {
    const { session, ctx } = this;
    const price = buyPrice(session, ctx.data, item);
    if (ownsUnique(session, item)) {
      this.refuse('ui.shop.only_one');
      return;
    }
    if (session.coins < price) {
      this.refuse('ui.shop.poor');
      return;
    }
    this.ask(item, 'ui.shop.buy', 'ui.shop.price', { price }, () => {
      if (buy(session, ctx.data, item)) {
        this.refuse('ui.bag.full');
        return;
      }
      ctx.audio.playSfx('coins');
      this.refresh();
      this.toast(t('ui.shop.bought'));
    });
  }

  private sell(item: ItemDef): void {
    const { session, ctx } = this;
    this.ask(item, 'ui.shop.sell', 'ui.shop.price', { price: sellPrice(session, ctx.data, item)! }, () => {
      sell(session, ctx.data, item);
      ctx.audio.playSfx('coins');
      this.refresh();
    });
  }
}
