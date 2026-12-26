import { afterEach, describe, expect, it } from 'vitest';
import { clearOfStop, platforms } from './world';

afterEach(() => {
  document.body.innerHTML = '';
});

const box = (el: Element, x: number, y: number, width: number, height: number) => {
  el.getBoundingClientRect = () => new DOMRect(x, y, width, height);
};

describe('where they may go', () => {
  it('has no ledge on Stop, and no move across it', () => {
    document.body.innerHTML = `<ul class="keys-grid"></ul><div class="bottom-keys">
      <button class="key bk-last10"></button><button class="key bk-stop"></button></div>`;
    box(document.querySelector('.bk-last10') as Element, 10, 700, 90, 50);
    box(document.querySelector('.bk-stop') as Element, 110, 700, 90, 50);
    expect(platforms().map((p) => p.id)).toEqual(['last10']);
    // From one side of Stop to the other, and straight down onto it.
    expect(clearOfStop({ x: 20, y: 702 }, { x: 300, y: 702 })).toBe(false);
    expect(clearOfStop({ x: 150, y: 600 }, { x: 150, y: 710 })).toBe(false);
    expect(clearOfStop({ x: 20, y: 702 }, { x: 80, y: 702 })).toBe(true);
    expect(clearOfStop({ x: 20, y: 600 }, { x: 300, y: 600 })).toBe(true);
  });
});
