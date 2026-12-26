import { NAME_LENGTH, SLOTS, type SaveSlot, type SlotId } from '../core/cloud';
import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import { needsUpdate, readSave } from '../core/save-file';
import type { SavedGame } from '../core/saves';
import { currentSession, type Session } from '../core/session';
import { AccountScreen, SignInScreen } from './account';
import { h } from './dom';
import { FormPage, OnlinePage } from './form';
import { ChoiceScreen, DialogScreen } from './menu';

export const savedOn = (ms: number): string => new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'medium', timeStyle: 'short' }).format(ms);

export function openSaves(ctx: GameContext, mode: 'save' | 'load', onLoaded: () => void = () => {}): void {
  ctx.ui.push(new SavesScreen(ctx, mode, onLoaded));
}

type Message = { text: string; tone: 'info' | 'error' };

/** The three slots of the player, to save the current game or to load one. Without an account they are the ones of this device. */
class SavesScreen extends OnlinePage {
  private mode: 'save' | 'load';
  private onLoaded: () => void;

  constructor(ctx: GameContext, mode: 'save' | 'load', onLoaded: () => void) {
    super(ctx, t(`ui.saves.${mode}_title`));
    this.mode = mode;
    this.onLoaded = onLoaded;
    this.rows = [[this.back]];
    this.refresh();
  }

  /** Reads the slots again. `message` stays on the page afterwards. */
  private refresh(message?: Message): void {
    void this.request(() => this.ctx.saves.list(), ({ games, problem }) => {
      this.render(games, problem !== null);
      if (message) this.say(message.text, message.tone);
      else if (problem === 'offline') this.say(t('ui.saves.offline'));
      else if (problem) this.say(t(`error.cloud.${problem}`), 'error');
    }, () => {
      const retry = this.button('ui.saves.retry', () => this.refresh());
      this.body.replaceChildren(h('div', 'list', {}, retry));
      this.rows = [[retry], [this.back]];
      this.focusFirst();
    });
  }

  private render(games: SavedGame[], retry: boolean): void {
    this.rows = [];
    const entries = SLOTS.map((id) => this.entry(id, games.find((g) => g.slot === id)));
    const extra = this.extras(retry);
    this.rows.push(...extra.map((b) => [b]), [this.back]);
    const note = this.ctx.saves.user?.verified ? [] : [h('p', 'form-note', {}, t('ui.saves.device_note'))];
    this.body.replaceChildren(...note, h('div', 'list', {}, ...entries, ...extra));
    this.focusFirst();
  }

  /** One slot, with its delete button when it holds a game. */
  private entry(id: SlotId, saved?: SavedGame): HTMLElement {
    const { ctx, mode } = this;
    const pick = this.button('ui.saves.empty', () => this.pick(id, saved), `btn-ability btn-item slot${mode === 'load' && !saved ? ' dim' : ''}`);
    const state = saved?.online ? 'ui.saves.two_versions' : saved?.pending ? 'ui.saves.pending' : null;
    const label = saved ? [saved.name, ...[describe(ctx, saved), t('ui.saves.date', { date: savedOn(saved.savedAt) })].map((text) => h('small', '', {}, text)), ...(state ? [h('small', 'slot-state', {}, t(state))] : [])] : [t('ui.saves.empty')];
    pick.replaceChildren(h('b', '', {}, id), h('span', '', {}, ...label), ...(ctx.saves.activeSlot === id ? [h('b', 'slot-active', {}, t('ui.saves.active'))] : []));
    if (!saved) {
      this.rows.push([pick]);
      return pick;
    }
    const remove = this.button('ui.saves.delete', () => ctx.ui.push(new DialogScreen(ctx, {
      title: 'ui.saves.delete_title', params: { name: saved.name }, body: 'ui.saves.delete_body', confirm: 'ui.saves.delete', cancel: 'ui.common.cancel',
      onConfirm: () => void this.request(() => ctx.saves.remove(id), () => this.refresh({ text: t('ui.saves.deleted'), tone: 'info' })),
    })), 'slot-delete');
    remove.setAttribute('aria-label', t('ui.saves.delete_name', { name: saved.name }));
    remove.textContent = '×';
    this.rows.push([pick, remove]);
    return h('div', 'slot-row', {}, pick, remove);
  }

  /** What else the player can do here: try the service again, open an account or move the games of a guest to it. */
  private extras(retry: boolean): HTMLButtonElement[] {
    const { ctx } = this;
    const { saves, ui } = ctx;
    const buttons = retry ? [this.button('ui.saves.retry', () => this.refresh())] : [];
    if (!saves.user) buttons.push(this.button('ui.title.sign_in', () => ui.push(new SignInScreen(ctx, 'in', () => this.refresh()))));
    else if (!saves.user.verified) buttons.push(this.button('ui.title.account', () => ui.push(new AccountScreen(ctx, () => this.refresh()))));
    else if (saves.guestGames) buttons.push(this.button('ui.saves.adopt', () => void this.request(() => saves.adoptGuestGames(), (left) => this.refresh(left ? { text: t('ui.saves.adopt_full'), tone: 'error' } : undefined))));
    return buttons;
  }

  private focusFirst(): void {
    this.focused = null;
    if (this.ctx.ui.top === this) this.onFocus();
  }

  private pick(slot: SlotId, saved?: SavedGame): void {
    const { ctx } = this;
    if (saved?.online) {
      const { online } = saved;
      const label = (key: string, game: SaveSlot): string => t(key, { summary: describe(ctx, game), date: savedOn(game.savedAt) });
      ctx.ui.push(new ChoiceScreen(ctx, 'ui.saves.choose', { device: label('ui.saves.keep_device', saved), online: label('ui.saves.keep_online', online) }, (keep) => {
        void this.request(() => ctx.saves.choose(saved, keep), () => this.refresh(), () => this.refresh());
      }));
      return;
    }
    if (this.mode === 'save') {
      ctx.ui.push(new SaveNameScreen(ctx, slot, saved, (result) => this.refresh(result)));
      return;
    }
    if (!saved) {
      ctx.audio.playSfx('ui_locked');
      this.say(t('ui.saves.nothing'));
      return;
    }
    const load = (): void => {
      if (ctx.saves.load(saved)) this.onLoaded();
      else this.say(describe(ctx, saved), 'error');
    };
    if (ctx.saves.unsaved) ctx.ui.push(new DialogScreen(ctx, { title: 'ui.saves.load_ask', params: { name: saved.name }, body: 'ui.quit.body_unsaved', confirm: 'ui.saves.load', cancel: 'ui.common.cancel', onConfirm: load }));
    else load();
  }
}

/** Hero and place, or why this version of the game cannot open the save. */
function describe(ctx: GameContext, { state, version }: SaveSlot): string {
  const { data } = ctx;
  if (needsUpdate(state, version, data)) return t('ui.saves.update_first');
  const game = readSave(state, version, data);
  return game ? summary(ctx, game.session) : t('ui.saves.unreadable');
}

function summary(ctx: GameContext, s: Session): string {
  const { classes, biomes } = ctx.data;
  return t('ui.saves.summary', { class: t(classes[s.classId].name_key), level: s.level, place: t(biomes[s.position.biome].name_key) });
}

/** Asks for the name of a saved game, and warns when it takes the place of another. */
class SaveNameScreen extends FormPage {
  private name: HTMLInputElement;
  private slot: SlotId;
  private replaced?: SaveSlot;
  private onSaved: (result: Message) => void;

  constructor(ctx: GameContext, slot: SlotId, replaced: SaveSlot | undefined, onSaved: (result: Message) => void) {
    super(ctx, t('ui.saves.save_title'));
    this.slot = slot;
    this.replaced = replaced;
    this.onSaved = onSaved;
    if (replaced) this.form.append(h('p', '', {}, t('ui.saves.replace', { name: replaced.name, date: savedOn(replaced.savedAt) })));
    this.name = this.field('ui.saves.name', { type: 'text', maxlength: String(NAME_LENGTH), autocomplete: 'off', enterkeyhint: 'done' });
    this.name.value = replaced?.name ?? t('ui.saves.default_name', { slot });
    const send = this.button(replaced ? 'ui.saves.overwrite' : 'ui.saves.save', () => this.submit(), 'btn-primary');
    this.form.append(send);
    this.rows = [[this.name], [send], [this.back]];
    this.focused = send;
  }

  protected override submit(): void {
    const name = this.name.value.trim();
    if (!name) {
      this.say(t('ui.saves.name_missing'), 'error');
      this.name.focus({ preventScroll: true });
      return;
    }
    const { saves, ui } = this.ctx;
    const close = (text: string, tone: 'info' | 'error'): void => {
      ui.close(this);
      this.onSaved({ text, tone });
    };
    void this.request(() => saves.save(currentSession(), this.slot, name, this.replaced?.savedAt ?? null), (where) => close(t(where === 'device' && saves.user?.verified ? 'ui.saves.saved_pending' : 'ui.saves.saved', { name }), 'info'), (e) => {
      // The slot changed meanwhile, so the player has to choose again on a fresh list.
      if (e.code === 'conflict') close(t('error.cloud.conflict'), 'error');
    });
  }
}
