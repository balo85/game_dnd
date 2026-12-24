import { Emitter } from '../core/events';
import { dpadDirection, type Action, type InputManager } from '../core/input';
import { computeLayout, type StageLayout } from '../core/layout';
import type { SettingsStore } from '../core/settings';
import { t } from '../core/i18n';
import { h, img } from './dom';

/** Page skeleton: stage, touch deck, HUD badges and desktop key hints. */
export class Shell {
  readonly stage = h('main', 'stage');
  readonly canvasHost = h('div', 'canvas-host');
  readonly uiRoot = h('div', 'ui-root');
  readonly resized = new Emitter<StageLayout>();
  layout!: StageLayout;
  private root: HTMLElement;
  private settings: SettingsStore;
  private input: InputManager;
  private coarse = matchMedia('(pointer: coarse)');

  constructor(root: HTMLElement, settings: SettingsStore, input: InputManager) {
    this.root = root;
    this.settings = settings;
    this.input = input;
    this.stage.append(this.canvasHost, this.uiRoot, this.badges());
    root.append(this.hints(), h('div', 'stage-frame', {}, this.stage), this.deck());
    input.attachKeyboard(window);
    input.attachStage(this.stage);
    new ResizeObserver(() => this.relayout()).observe(root);
    this.coarse.addEventListener('change', () => this.relayout());
    settings.changed.on(() => this.relayout());
    this.relayout();
  }

  private relayout(): void {
    const { touch } = this.settings.value;
    const deck = touch === 'on' || (touch === 'auto' && this.coarse.matches);
    const style = getComputedStyle(this.root);
    const w = this.root.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const height = this.root.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const next = computeLayout(w, height, deck, window.devicePixelRatio);
    const same = this.layout && Object.entries(next).every(([k, v]) => this.layout[k as keyof StageLayout] === v);
    if (same) return;
    this.layout = next;
    this.root.dataset.mode = next.mode;
    this.root.classList.toggle('show-hints', next.showHints);
    this.root.style.setProperty('--stage-w', `${next.cssWidth}px`);
    this.root.style.setProperty('--stage-h', `${next.cssHeight}px`);
    this.root.style.setProperty('--u', `${next.cssWidth / 360}px`);
    this.resized.emit(next);
  }

  private badges(): HTMLElement {
    const badge = (label: string, onClick: () => void): [HTMLButtonElement, HTMLImageElement] => {
      const icon = img('controls/icon_speed_1x', 'icon');
      const el = h('button', 'badge', { type: 'button', tabindex: '-1', 'aria-label': t(label) }, icon);
      // Keeps focus on the active menu control.
      el.addEventListener('pointerdown', (e) => e.preventDefault());
      el.addEventListener('click', onClick);
      return [el, icon];
    };
    const [speed, speedIcon] = badge('ui.hud.speed', () => this.input.tap('speed', 'mouse'));
    const [sound, soundIcon] = badge('ui.hud.sound', () => this.settings.toggleSound());
    speed.dataset.testid = 'speed';
    sound.dataset.testid = 'sound';
    const sync = (): void => {
      speedIcon.src = `assets/ui/controls/icon_speed_${this.settings.value.speed}x.png`;
      speed.dataset.speed = String(this.settings.value.speed);
      soundIcon.src = `assets/ui/controls/icon_sound_${this.settings.soundOn ? 'on' : 'off'}.png`;
      sound.setAttribute('aria-pressed', String(this.settings.soundOn));
    };
    this.settings.changed.on(sync);
    sync();
    return h('div', 'badges', {}, sound, speed);
  }

  private hold(el: HTMLElement, action: Action): void {
    const source = `deck:${action}`;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      el.classList.add('held');
      this.input.press(source, action, 'touch');
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      el.addEventListener(type, () => {
        el.classList.remove('held');
        this.input.release(source);
      });
    }
  }

  private deck(): HTMLElement {
    const pad = h('div', 'dpad', { role: 'img', 'aria-label': t('ui.deck.dpad') }, img('controls/dpad_idle', 'dpad-idle'), img('controls/dpad_pressed', 'dpad-pressed'));
    let pointer: number | null = null;
    const steer = (e: PointerEvent): void => {
      if (e.pointerId !== pointer) return;
      const r = pad.getBoundingClientRect();
      const dir = dpadDirection(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
      if (!dir) return;
      pad.dataset.dir = dir;
      this.input.press('deck:dpad', dir, 'touch');
    };
    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (pointer !== null) return;
      pointer = e.pointerId;
      pad.setPointerCapture(e.pointerId);
      steer(e);
    });
    pad.addEventListener('pointermove', steer);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      pad.addEventListener(type, (e) => {
        if (e.pointerId !== pointer) return;
        pointer = null;
        delete pad.dataset.dir;
        this.input.release('deck:dpad');
      });
    }

    const action = (name: Action, label: string, file: string, className: string): HTMLElement => {
      const el = h('button', className, { type: 'button', tabindex: '-1', 'aria-label': t(label) }, img(file));
      this.hold(el, name);
      return el;
    };
    const iconButton = (label: string, file: string, name?: Action): HTMLElement => {
      const el = h('button', 'deck-icon', { type: 'button', tabindex: '-1' }, img(file, 'icon'), h('span', '', {}, t(label)));
      if (name) {
        el.dataset.action = name;
        this.hold(el, name);
      } else el.disabled = true;
      return el;
    };
    const deck = h('div', 'deck', {},
      pad,
      h('div', 'ab', {}, action('cancel', 'ui.deck.b', 'controls/btn_b', 'round b'), action('confirm', 'ui.deck.a', 'controls/btn_a', 'round a')),
      h('div', 'deck-bar', {}, iconButton('ui.deck.menu', 'controls/icon_menu', 'menu'), iconButton('ui.deck.bag', 'backpack_icon'), iconButton('ui.deck.map', 'controls/icon_map', 'map')));
    deck.addEventListener('contextmenu', (e) => e.preventDefault());
    return deck;
  }

  private hints(): HTMLElement {
    const line = (file: string, label: string): HTMLElement => h('li', '', {}, img(`keys/${file}`), h('span', '', {}, t(label)));
    return h('aside', 'hints', {}, h('h2', '', {}, t('ui.hints.title')), h('ul', '', {},
      line('key_wasd', 'ui.hints.move'), line('key_space', 'ui.hints.confirm'), line('key_esc', 'ui.hints.cancel'), line('key_m', 'ui.hints.menu'), line('key_f', 'ui.hints.speed')));
  }
}
