import { NAME_LENGTH, SLOTS, type SaveSlot, type SlotId } from '../core/cloud';
import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import { readSave } from '../core/save-file';
import { currentSession, type Session } from '../core/session';
import { AccountScreen, SignInScreen } from './account';
import { h } from './dom';
import { FormPage, OnlinePage } from './form';
import { DialogScreen } from './menu';

export const savedOn = (ms: number): string => new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'medium', timeStyle: 'short' }).format(ms);

/** Opens the saved games, asking for an account first when there is none. */
export function openSaves(ctx: GameContext, mode: 'save' | 'load', onLoaded: () => void = () => {}): void {
  const { ui, saves } = ctx;
  const show = (): void => ui.push(new SavesScreen(ctx, mode, onLoaded));
  if (saves.user?.verified) show();
  else if (saves.user) ui.push(new AccountScreen(ctx, show));
  else {
    ui.push(new DialogScreen(ctx, { title: 'ui.saves.account_title', body: 'ui.saves.account_body', confirm: 'ui.title.sign_in', cancel: 'ui.common.cancel', onConfirm: () => ui.push(new SignInScreen(ctx, 'in', show)) }));
  }
}

/** The three slots of the player, to save the current game or to load one. */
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
  private refresh(message?: { text: string; tone: 'info' | 'error' }): void {
    void this.request(() => this.ctx.saves.list(), (slots) => {
      this.render(slots);
      if (message) this.say(message.text, message.tone);
    }, () => {
      const retry = this.button('ui.saves.retry', () => this.refresh());
      this.body.replaceChildren(h('div', 'list', {}, retry));
      this.rows = [[retry], [this.back]];
      this.focusFirst();
    });
  }

  private render(slots: SaveSlot[]): void {
    const { ctx, mode } = this;
    this.rows = [];
    const entries = SLOTS.map((id) => {
      const saved = slots.find((s) => s.slot === id);
      const pick = this.button('ui.saves.empty', () => this.pick(id, saved), `btn-ability btn-item slot${mode === 'load' && !saved ? ' dim' : ''}`);
      const label = saved ? [saved.name, h('small', '', {}, this.describe(saved)), h('small', '', {}, t('ui.saves.date', { date: savedOn(saved.savedAt) }))] : [t('ui.saves.empty')];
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
    });
    this.body.replaceChildren(h('div', 'list', {}, ...entries));
    this.rows.push([this.back]);
    this.focusFirst();
  }

  private focusFirst(): void {
    this.focused = null;
    if (this.ctx.ui.top === this) this.onFocus();
  }

  /** Hero and place, or a warning when this version of the game cannot read the save. */
  private describe({ state, version }: SaveSlot): string {
    const { data } = this.ctx;
    const game = readSave(state, version, data);
    return game ? summary(this.ctx, game.session) : t('ui.saves.unreadable');
  }

  private pick(slot: SlotId, saved?: SaveSlot): void {
    const { ctx } = this;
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
      else this.say(t('ui.saves.unreadable'), 'error');
    };
    if (ctx.saves.unsaved) ctx.ui.push(new DialogScreen(ctx, { title: 'ui.saves.load_ask', params: { name: saved.name }, body: 'ui.quit.body_unsaved', confirm: 'ui.saves.load', cancel: 'ui.common.cancel', onConfirm: load }));
    else load();
  }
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
  private onSaved: (result: { text: string; tone: 'info' | 'error' }) => void;

  constructor(ctx: GameContext, slot: SlotId, replaced: SaveSlot | undefined, onSaved: (result: { text: string; tone: 'info' | 'error' }) => void) {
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
    void this.request(() => saves.save(currentSession(), this.slot, name, this.replaced?.savedAt ?? null), () => close(t('ui.saves.saved', { name }), 'info'), (e) => {
      // The slot changed meanwhile, so the player has to choose again on a fresh list.
      if (e.code === 'conflict') close(t('error.cloud.conflict'), 'error');
    });
  }
}
