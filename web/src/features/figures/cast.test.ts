import { afterEach, describe, expect, it, vi } from 'vitest';
import { gather } from './cast';
import { platforms, type World } from './world';

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

const box = (el: Element, x: number, y: number, width: number, height: number) => {
  el.getBoundingClientRect = () => new DOMRect(x, y, width, height);
};

describe('the two by Last 10', () => {
  it('go back to it after they have been moved off, as by the tower', async () => {
    vi.useFakeTimers();
    document.body.innerHTML = `<ul class="keys-grid"></ul>
      <div class="shell-strip"><section class="strip"></section></div>
      <div class="bottom-keys"><button class="key bk-last10"></button></div><div id="layer"></div>`;
    box(document.querySelector('.strip') as Element, 0, 500, 390, 130);
    box(document.querySelector('.bk-last10') as Element, 10, 640, 90, 50);
    const layer = document.getElementById('layer') as HTMLElement;
    const world: World = {
      platforms,
      host: () => layer,
      live: () => true,
      playing: () => null,
      still: false,
    };
    const all = gather(world, { asking: () => null, poked: () => {} });
    const jumpers = all.filter((m) => m.role === 'jumper').map((m) => m.who);
    expect(jumpers).toHaveLength(2);
    const strip = platforms().find((p) => p.id === 'strip');
    for (const who of jumpers) {
      if (strip) who.plat = strip;
      who.stick();
      who.job?.();
    }
    await vi.advanceTimersByTimeAsync(8000);
    expect(jumpers.map((who) => who.plat.id)).toEqual(['last10', 'last10']);
    for (const m of all) m.who.remove();
  });
});
