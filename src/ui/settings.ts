import type { GameContext } from '../core/context';
import type { GameSpeed, Settings, TouchMode } from '../core/settings';
import { t } from '../core/i18n';
import { h } from './dom';
import { MenuScreen } from './menu';

type YesNo = 'on' | 'off';

/** Settings overlay, shared by the start menu and the in-game pause. */
export class SettingsScreen extends MenuScreen {
  private sync: ((s: Readonly<Settings>) => void)[] = [];
  private unsubscribe: () => void;

  constructor(ctx: GameContext) {
    super(ctx, 'screen-modal');
    const { settings } = ctx;
    const back = this.button('ui.common.back', () => ctx.ui.close(this), 'btn-primary');
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', t('ui.settings.title'));
    this.el.append(h('div', 'panel settings', {},
      h('h2', '', {}, t('ui.settings.title')),
      h('div', 'settings-rows scroll', {},
        this.volumeRow('ui.settings.music', 'ui.settings.music_volume', 'musicOn', 'musicVolume'),
        this.volumeRow('ui.settings.sfx', 'ui.settings.sfx_volume', 'sfxOn', 'sfxVolume'),
        this.choiceRow<GameSpeed>('ui.settings.speed', [[1, 'ui.settings.speed_1x'], [2, 'ui.settings.speed_2x']],
          (s) => s.speed, (speed) => settings.set({ speed })),
        this.choiceRow<TouchMode>('ui.settings.touch', [['auto', 'ui.settings.touch_auto'], ['on', 'ui.settings.touch_on'], ['off', 'ui.settings.touch_off']],
          (s) => s.touch, (touch) => settings.set({ touch })),
        this.choiceRow<YesNo>('ui.settings.auto_save', [['on', 'ui.common.on'], ['off', 'ui.common.off']],
          (s) => (s.autoSave ? 'on' : 'off'), (choice) => settings.set({ autoSave: choice === 'on' }))),
      back));
    this.rows.push([back]);
    const refresh = (s: Readonly<Settings>): void => this.sync.forEach((fn) => fn(s));
    this.unsubscribe = settings.changed.on(refresh);
    refresh(settings.value);
  }

  onClose(): void {
    this.unsubscribe();
  }

  protected override cancel(): void {
    this.ctx.audio.playSfx('ui_back');
    this.ctx.ui.close(this);
  }

  protected override menu(): void {
    this.cancel();
  }

  protected override adjust(control: HTMLElement, step: number): boolean {
    if (!(control instanceof HTMLInputElement)) return false;
    const next = Math.min(10, Math.max(0, Number(control.value) + step));
    // At the low end, left leaves the slider so its on/off switch stays reachable.
    if (step < 0 && Number(control.value) === 0) return false;
    control.value = String(next);
    control.dispatchEvent(new Event('input'));
    return true;
  }

  private volumeRow(label: string, volumeLabel: string, on: 'musicOn' | 'sfxOn', volume: 'musicVolume' | 'sfxVolume'): HTMLElement {
    const { settings, audio } = this.ctx;
    const toggle = h('button', 'btn toggle', { type: 'button', role: 'switch', 'aria-label': t(label) });
    toggle.addEventListener('click', () => {
      settings.set({ [on]: !settings.value[on] });
      audio.playSfx('ui_click');
    });
    const slider = h('input', 'slider', { type: 'range', min: '0', max: '10', step: '1', 'aria-label': t(volumeLabel) });
    slider.addEventListener('input', () => {
      settings.set({ [volume]: Number(slider.value) / 10, [on]: true });
      audio.playSfx('ui_move');
    });
    this.sync.push((s) => {
      toggle.textContent = t(s[on] ? 'ui.common.on' : 'ui.common.off');
      toggle.setAttribute('aria-checked', String(s[on]));
      slider.value = String(Math.round(s[volume] * 10));
      slider.style.setProperty('--fill', `${s[volume] * 100}%`);
      slider.classList.toggle('muted', !s[on]);
    });
    this.rows.push([toggle, slider]);
    return h('div', 'row', {}, h('span', 'row-label', {}, t(label)), toggle, slider);
  }

  private choiceRow<T extends string | number>(label: string, options: [T, string][], read: (s: Readonly<Settings>) => T, write: (v: T) => void): HTMLElement {
    const buttons = options.map(([value, key]) => {
      const el = this.button(key, () => write(value), 'choice');
      this.sync.push((s) => el.setAttribute('aria-pressed', String(read(s) === value)));
      return el;
    });
    this.rows.push(buttons);
    return h('div', 'row', { role: 'group', 'aria-label': t(label) }, h('span', 'row-label', {}, t(label)), ...buttons);
  }
}
