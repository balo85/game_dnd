import { Emitter } from './events';

export type Direction = 'up' | 'down' | 'left' | 'right';
export type Action = Direction | 'confirm' | 'cancel' | 'menu' | 'map' | 'bag' | 'speed';
export type InputDevice = 'keyboard' | 'touch' | 'mouse';
export interface ActionEvent {
  action: Action;
  repeat: boolean;
  device: InputDevice;
}

/** Physical key positions, so WASD keeps its shape on every keyboard layout. */
export const KEY_BINDINGS: Readonly<Record<string, Action>> = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Enter: 'confirm', NumpadEnter: 'confirm', Space: 'confirm', KeyZ: 'confirm',
  Escape: 'cancel', Backspace: 'cancel', KeyX: 'cancel',
  KeyM: 'menu', Tab: 'menu', KeyI: 'bag', KeyF: 'speed',
};

/** Keys that still drive the menu while the player writes in a text field. */
const FIELD_KEYS = ['Enter', 'NumpadEnter', 'Escape', 'ArrowUp', 'ArrowDown'];

const DIRECTIONS: readonly Action[] = ['up', 'down', 'left', 'right'];
const REPEAT_DELAY = 380;
const REPEAT_RATE = 110;
const SWIPE_THRESHOLD = 28;

/**
 * Single entry point for every device. Game code listens to `pressed` for discrete
 * actions and reads `isDown` for held ones; it never sees keys or pointers.
 */
export class InputManager {
  readonly pressed = new Emitter<ActionEvent>();
  /** source id -> action currently held by that source */
  private held = new Map<string, { action: Action; device: InputDevice; nextRepeat: number }>();
  private now: () => number;

  constructor(now: () => number = () => performance.now()) {
    this.now = now;
  }

  isDown(action: Action): boolean {
    for (const h of this.held.values()) if (h.action === action) return true;
    return false;
  }

  /** The direction pressed most recently among those still held. */
  heldDirection(): Direction | null {
    const held = [...this.held.values()].filter((h) => DIRECTIONS.includes(h.action));
    return (held.at(-1)?.action as Direction | undefined) ?? null;
  }

  /** Marks `source` as holding `action`. Holding the same action again is ignored. */
  press(source: string, action: Action, device: InputDevice): void {
    if (this.held.get(source)?.action === action) return;
    this.held.delete(source);
    this.held.set(source, { action, device, nextRepeat: this.now() + REPEAT_DELAY });
    this.pressed.emit({ action, device, repeat: false });
  }

  release(source: string): void {
    this.held.delete(source);
  }

  releaseAll(): void {
    this.held.clear();
  }

  /** One-shot action with no held state, for clicks and taps. */
  tap(action: Action, device: InputDevice): void {
    this.pressed.emit({ action, device, repeat: false });
  }

  /** Emits repeats for held directions. Call once per frame. */
  update(): void {
    const now = this.now();
    for (const h of [...this.held.values()]) {
      if (!DIRECTIONS.includes(h.action) || now < h.nextRepeat) continue;
      h.nextRepeat = now + REPEAT_RATE;
      this.pressed.emit({ action: h.action, device: h.device, repeat: true });
    }
  }

  attachKeyboard(target: Window): void {
    const writing = (e: KeyboardEvent): boolean => e.isComposing || (isTextField(e.target) && !FIELD_KEYS.includes(e.code));
    target.addEventListener('keydown', (e) => {
      const action = KEY_BINDINGS[e.code];
      if (!action || e.ctrlKey || e.metaKey || e.altKey || writing(e)) return;
      e.preventDefault();
      if (!e.repeat) this.press(`key:${e.code}`, action, 'keyboard');
    });
    target.addEventListener('keyup', (e) => {
      if (!KEY_BINDINGS[e.code]) return;
      this.release(`key:${e.code}`);
      if (writing(e)) return;
      // Buttons activate on Space keyup, which would confirm a second time.
      e.preventDefault();
    });
    target.addEventListener('blur', () => this.releaseAll());
    target.document.addEventListener('visibilitychange', () => this.releaseAll());
  }

  /** Right click cancels; touch swipes on the stage act as directions. */
  attachStage(stage: HTMLElement): void {
    stage.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if ((e as PointerEvent).pointerType !== 'touch') this.tap('cancel', 'mouse');
    });
    let start: { id: number; x: number; y: number } | null = null;
    stage.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' || (e.target as Element).closest('input, .scroll, .gesture')) return;
      start = { id: e.pointerId, x: e.clientX, y: e.clientY };
    });
    window.addEventListener('pointermove', (e) => {
      if (!start || e.pointerId !== start.id) return;
      const direction = swipeDirection(e.clientX - start.x, e.clientY - start.y);
      if (direction) this.press('swipe', direction, 'touch');
    });
    const end = (e: PointerEvent): void => {
      if (start?.id !== e.pointerId) return;
      start = null;
      this.release('swipe');
    };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }
}

export function isTextField(target: EventTarget | null): target is HTMLInputElement {
  return target instanceof HTMLInputElement && target.type !== 'range';
}

export function swipeDirection(dx: number, dy: number): Direction | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_THRESHOLD) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

/** Direction for a touch at (dx, dy) from the D-pad centre, where 1 is the pad's edge. */
export function dpadDirection(dx: number, dy: number): Direction | null {
  if (Math.hypot(dx, dy) < 0.18) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}
