import { describe, expect, it, vi } from 'vitest';
import { dpadDirection, InputManager, KEY_BINDINGS, swipeDirection, type ActionEvent } from '../../src/core/input';
import { computeLayout } from '../../src/core/layout';
import { setDictionary, t } from '../../src/core/i18n';
import { SettingsStore } from '../../src/core/settings';

describe('InputManager', () => {
  const setup = () => {
    let now = 0;
    const input = new InputManager(() => now);
    const seen: ActionEvent[] = [];
    input.pressed.on((e) => seen.push(e));
    return { input, seen, advance: (ms: number) => { now += ms; input.update(); } };
  };

  it('fires once per press and tracks the held state per source', () => {
    const { input, seen } = setup();
    input.press('key:KeyW', 'up', 'keyboard');
    input.press('key:KeyW', 'up', 'keyboard');
    input.press('deck:dpad', 'up', 'touch');
    expect(seen).toHaveLength(2);
    input.release('key:KeyW');
    expect(input.isDown('up')).toBe(true);
    input.release('deck:dpad');
    expect(input.isDown('up')).toBe(false);
  });

  it('repeats held directions after a delay, but never confirm', () => {
    const { input, seen, advance } = setup();
    input.press('a', 'down', 'keyboard');
    input.press('b', 'confirm', 'keyboard');
    advance(200);
    expect(seen).toHaveLength(2);
    advance(200);
    advance(120);
    expect(seen.slice(2).map((e) => [e.action, e.repeat])).toEqual([['down', true], ['down', true]]);
  });

  it('releases everything at once', () => {
    const { input } = setup();
    input.press('a', 'left', 'touch');
    input.releaseAll();
    expect(input.isDown('left')).toBe(false);
  });

  it('binds every key listed in the specification', () => {
    const spec = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], confirm: ['Enter', 'Space', 'KeyZ'], cancel: ['Escape', 'Backspace', 'KeyX'], menu: ['KeyM', 'Tab'], speed: ['KeyF'] };
    for (const [action, codes] of Object.entries(spec)) for (const code of codes) expect(KEY_BINDINGS[code]).toBe(action);
  });

  it('turns gestures into directions and ignores small movements', () => {
    expect(swipeDirection(5, 6)).toBeNull();
    expect(swipeDirection(-60, 10)).toBe('left');
    expect(swipeDirection(3, 50)).toBe('down');
    expect(dpadDirection(0.05, 0.05)).toBeNull();
    expect(dpadDirection(0.8, -0.2)).toBe('right');
    expect(dpadDirection(0.1, -0.9)).toBe('up');
  });
});

describe('computeLayout', () => {
  it.each([[390, 844], [375, 667], [360, 640], [320, 568], [412, 915], [768, 1024]])('gives the portrait stage 55-60%% of a %ix%i screen', (w, h) => {
    const l = computeLayout(w, h, true, 3);
    expect(l.mode).toBe('portrait-deck');
    expect(l.cssHeight / h).toBeGreaterThanOrEqual(0.55);
    expect(l.cssHeight / h).toBeLessThanOrEqual(0.6);
    expect(l.cssWidth).toBeLessThanOrEqual(w);
  });

  it.each([[1920, 1080, 1], [1366, 768, 1], [1440, 900, 2], [1024, 600, 1], [2560, 1440, 1], [500, 900, 1]])('fits a desktop window of %ix%i at %ix density', (w, h, dpr) => {
    const l = computeLayout(w, h, false, dpr);
    expect(l.mode).toBe('desktop');
    expect(l.cssHeight).toBeLessThanOrEqual(h);
    expect(l.cssWidth).toBeLessThanOrEqual(w);
    expect(l.height).toBeGreaterThanOrEqual(368);
    expect(Math.abs(l.cssWidth / 360 - l.cssHeight / l.height)).toBeLessThan(0.01);
  });

  it('leaves room for controls on both sides in landscape', () => {
    const l = computeLayout(844, 390, true, 3);
    expect(l.mode).toBe('landscape-deck');
    expect((844 - l.cssWidth) / 2).toBeGreaterThan(150);
  });
});

describe('settings and i18n', () => {
  it('clamps volumes, toggles speed and restores sound', () => {
    const s = new SettingsStore();
    s.set({ musicVolume: 4, sfxVolume: -1 });
    expect([s.value.musicVolume, s.value.sfxVolume]).toEqual([1, 0]);
    s.toggleSpeed();
    expect(s.value.speed).toBe(2);
    s.toggleSpeed();
    expect(s.value.speed).toBe(1);
    s.toggleSound();
    expect(s.soundOn).toBe(false);
    s.toggleSound();
    expect(s.soundOn).toBe(true);
  });

  it('fills parameters and shows a missing key', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    setDictionary({ 'a.b': 'Ciao {name}' });
    expect(t('a.b', { name: 'Aldous' })).toBe('Ciao Aldous');
    expect(t('nope')).toBe('nope');
    expect(warn).toHaveBeenCalledOnce();
  });
});
