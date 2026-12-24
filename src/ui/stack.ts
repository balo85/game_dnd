import type { ActionEvent } from '../core/input';

export interface Screen {
  readonly el: HTMLElement;
  /** Runs every frame while the screen is on top. `dt` is game time in seconds. */
  update?(dt: number): void;
  /** Receives actions while the screen is on top. */
  onAction(e: ActionEvent): void;
  /** Called when the screen becomes the top one: on open, and again when a cover closes. */
  onFocus?(): void;
  /** Called when another screen covers this one. */
  onBlur?(): void;
  onClose?(): void;
}

/** Screen stack: only the top screen gets input, and closing it returns focus below. */
export class UiStack {
  private stack: Screen[] = [];
  private root: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  get top(): Screen | undefined {
    return this.stack.at(-1);
  }

  push(screen: Screen): void {
    const below = this.top;
    if (below) {
      below.el.inert = true;
      below.onBlur?.();
    }
    this.stack.push(screen);
    this.root.append(screen.el);
    screen.onFocus?.();
  }

  close(screen: Screen): void {
    if (this.top !== screen) return;
    this.stack.pop();
    screen.el.remove();
    screen.onClose?.();
    const below = this.top;
    if (below) {
      below.el.inert = false;
      below.onFocus?.();
    }
  }

  /** Replaces the whole stack with one screen. */
  reset(screen: Screen): void {
    for (const s of this.stack.splice(0).reverse()) {
      s.el.remove();
      s.onClose?.();
    }
    this.push(screen);
  }

  update(dt: number): void {
    this.top?.update?.(dt);
  }

  dispatch(e: ActionEvent): void {
    this.top?.onAction(e);
  }
}
