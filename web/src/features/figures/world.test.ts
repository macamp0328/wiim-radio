import { afterEach, describe, expect, it } from 'vitest';
import { clearOfStop, DEEP, platforms } from './world';

afterEach(() => {
  document.body.innerHTML = '';
});

const box = (el: Element, x: number, y: number, width: number, height: number) => {
  el.getBoundingClientRect = () => new DOMRect(x, y, width, height);
};

/** A tray 500 px tall with a column of keys at these heights. */
function column(...tops: number[]) {
  document.body.innerHTML = '<ul class="keys-grid"></ul>';
  const tray = document.querySelector('.keys-grid') as HTMLElement;
  box(tray, 0, 0, 390, 500);
  tops.forEach((top, i) => {
    const key = document.createElement('button');
    key.className = 'stkey';
    key.dataset.station = String(i);
    box(key, 10, top, 115, 114);
    tray.append(key);
  });
}

describe('where they may go', () => {
  it('stands them on the face of a key, past its outline', () => {
    column(60);
    expect(platforms()[0]?.look()?.y).toBe(60 + DEEP);
  });

  it('has no ledge at the top of the tray, in the shade at its foot, or right under the key that is down', () => {
    column(14, 152, 302, 428);
    // 24 px over the second and 36 over the third, whose key is down; 12 over the one under that.
    expect(platforms().map((p) => p.id)).toEqual(['k1', 'k2']);
    column(14, 152, 290, 470);
    expect(platforms().map((p) => p.id)).toEqual(['k1', 'k2']);
  });

  it('seats them on the strip between the cover and the plate', () => {
    column();
    document.body.insertAdjacentHTML(
      'beforeend',
      `<div class="shell-strip"><section class="strip"><div class="strip-body"></div><i class="strip-plate"></i></section></div>`,
    );
    box(document.querySelector('.strip') as Element, 12, 520, 400, 132);
    box(document.querySelector('.strip-body') as Element, 119, 529, 281, 88);
    box(document.querySelector('.strip-plate') as Element, 333, 530, 67, 21);
    expect(platforms()[0]?.seat()).toEqual({ x1: 129, x2: 319, y: 520 + DEEP });
  });

  it('has no ledge on the bottom keys, and no move across Stop', () => {
    column();
    document.body.insertAdjacentHTML(
      'beforeend',
      `<div class="bottom-keys"><button class="key bk-last10"></button><button class="key bk-stop"></button></div>`,
    );
    box(document.querySelector('.bk-last10') as Element, 10, 700, 90, 50);
    box(document.querySelector('.bk-stop') as Element, 110, 700, 90, 50);
    expect(platforms()).toEqual([]);
    // From one side of Stop to the other, and straight down onto it.
    expect(clearOfStop({ x: 20, y: 702 }, { x: 300, y: 702 })).toBe(false);
    expect(clearOfStop({ x: 150, y: 600 }, { x: 150, y: 710 })).toBe(false);
    expect(clearOfStop({ x: 20, y: 702 }, { x: 80, y: 702 })).toBe(true);
    expect(clearOfStop({ x: 20, y: 600 }, { x: 300, y: 600 })).toBe(true);
  });
});
