import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createStirrer, STIR_GAP_MS, warmthOf } from './stir';

let shell: HTMLElement;
const animate = vi.fn();
const warm = () => Number(shell.style.getPropertyValue('--warm'));
const who = () => animate.mock.contexts as Element[];

beforeEach(() => {
  animate.mockClear();
  Element.prototype.animate = animate;
  shell = document.createElement('div');
  shell.innerHTML = `<div class="shell-light"></div><ul class="keys-grid">${'<button class="stkey"><i class="stkey-song"></i></button>'.repeat(9)}</ul>`;
  document.body.append(shell);
});
afterEach(() => {
  shell.remove();
  Reflect.deleteProperty(Element.prototype, 'animate');
});

function typist(options: { reduced?: boolean; chance?: () => number } = {}) {
  let at = 0;
  const stirrer = createStirrer(shell, { chance: () => 0.5, ...options, now: () => at });
  return {
    ...stirrer,
    type(length: number, { after = STIR_GAP_MS, deleted = false } = {}) {
      at += after;
      stirrer.typed(length, deleted);
    },
  };
}

describe('typing stirs the sleeping deck', () => {
  it('stirs once for a character and lies a little lighter', () => {
    const { type } = typist();
    type(1);
    expect(animate).toHaveBeenCalledTimes(1);
    const one = warm();
    type(2);
    expect(warm()).toBeGreaterThan(one);
  });

  it('never gets near awake by typing, and marks no length as enough', () => {
    for (let n = 1; n < 200; n++) {
      expect(warmthOf(n)).toBeGreaterThanOrEqual(warmthOf(n - 1));
      expect(warmthOf(n)).toBeLessThan(0.33);
    }
  });

  it('stirs fewer than 3 times in a second, however fast the typing', () => {
    const { type } = typist();
    for (let n = 1; n <= 100; n++) type(n, { after: 10 }); // one second
    expect(animate.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it('does not wake the same key twice in a row, even if chance would', () => {
    const { type } = typist();
    for (let n = 1; n <= 5; n++) type(n);
    expect(new Set(who()).size).toBe(5);
  });

  it('varies: a key, its small screen, or the sign', () => {
    const seen = [0.05, 0.2, 0.9].map((what) => {
      animate.mockClear();
      typist({ chance: () => what }).type(1);
      return who()[0]?.className;
    });
    expect(seen).toEqual(['shell-light', 'stkey-song', 'stkey']);
  });

  it('sinks back when characters are deleted, without a stir', () => {
    const { type } = typist();
    type(1);
    type(2);
    const [two, stirs] = [warm(), animate.mock.calls.length];
    type(1, { deleted: true });
    expect(warm()).toBeLessThan(two);
    type(0, { deleted: true });
    expect(warm()).toBe(0);
    expect(animate).toHaveBeenCalledTimes(stirs);
  });

  it('takes a password that is filled in whole as one stir of the whole deck', () => {
    typist().type(20);
    expect(animate).toHaveBeenCalledTimes(1);
    expect(who()[0]?.className).toBe('keys-grid');
  });

  it('goes back to deep sleep after a wrong one, and stirs again at the next character', () => {
    const { type, sleep } = typist();
    type(8);
    sleep();
    expect(warm()).toBe(0);
    type(7, { deleted: true });
    expect(animate).toHaveBeenCalledTimes(1);
    sleep();
    type(1); // typed over the old one
    expect(animate).toHaveBeenCalledTimes(2);
    expect(who()[1]?.className).not.toBe('keys-grid');
  });

  it('only changes colour with "reduce motion", and leaves nothing behind', () => {
    const { type, stop } = typist({ reduced: true });
    type(1);
    expect(animate).not.toHaveBeenCalled();
    expect(warm()).toBeGreaterThan(0);
    stop();
    expect(shell.getAttribute('style') ?? '').toBe('');
  });
});
