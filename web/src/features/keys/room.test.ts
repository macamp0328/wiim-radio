import { afterEach, describe, expect, it } from 'vitest';
import { makeRoom } from './room';

/** A tray 300 px high over 900 px of keys, and a paper that lies over its last 120 px. */
function tray({ covers = 120, high = 300 } = {}) {
  const at = { scroll: 0, high, covers };
  const grid = document.createElement('ul');
  const paper = document.createElement('section');
  const room = () => Number.parseFloat(grid.style.getPropertyValue('--paper-room') || '0');
  const over = () => Number.parseFloat(grid.style.getPropertyValue('--paper-over') || '0');
  /** The furthest it can scroll. The browser holds a scroll to this by itself: that is the jump. */
  const end = () => 900 + room() - at.high;
  Object.defineProperties(grid, {
    clientHeight: { get: () => at.high },
    scrollHeight: { get: () => 900 + room() },
    scrollTop: { get: () => Math.min(at.scroll, end()) },
  });
  grid.getBoundingClientRect = () => ({ bottom: at.high }) as DOMRect;
  grid.style.paddingBottom = '200px'; // keys.css: its own, and the room
  Object.defineProperty(paper, 'offsetTop', { get: () => at.high - at.covers });
  const scroll = (to: number) => {
    at.scroll = Math.min(to, end());
    grid.dispatchEvent(new Event('scroll'));
  };
  document.body.append(grid, paper);
  return { at, grid, paper, room, over, end, scroll };
}
afterEach(() => document.body.replaceChildren());

describe('the room under the paper', () => {
  it('lets the last row scroll clear, and a focused key stop above it', () => {
    const t = tray();
    const before = t.grid.scrollTop;
    makeRoom(t.grid, t.paper);
    expect(t.grid.scrollTop).toBe(before);
    expect(t.room()).toBe(120);
    expect(t.over()).toBe(120);
  });

  it('goes with the paper where that moves nothing', () => {
    const t = tray();
    const paperGoes = makeRoom(t.grid, t.paper);
    t.scroll(480); // 600 is the end without the room
    paperGoes();
    expect(t.room()).toBe(0);
    expect(t.over()).toBe(0);
    expect(t.grid.scrollTop).toBe(480);
  });

  it('stays while taking it away would move the keys, and goes once it would not', () => {
    const t = tray();
    const paperGoes = makeRoom(t.grid, t.paper);
    t.scroll(720);
    paperGoes();
    expect(t.over()).toBe(0);
    expect(t.grid.scrollTop).toBe(720);
    t.scroll(601);
    expect(t.grid.scrollTop).toBe(601);
    expect(t.room()).toBe(120);
    t.scroll(600);
    expect(t.room()).toBe(0);
    expect(t.grid.scrollTop).toBe(600);
  });

  it('is kept for the next paper', () => {
    const t = tray();
    makeRoom(t.grid, t.paper)();
    const first = makeRoom(t.grid, t.paper);
    t.scroll(720);
    first();
    makeRoom(t.grid, t.paper); // up again
    t.scroll(100);
    expect(t.room()).toBe(120);
  });

  it('makes none where the paper lies on no key', () => {
    const t = tray({ covers: -10 });
    makeRoom(t.grid, t.paper);
    expect(t.room()).toBe(0);
    expect(t.over()).toBe(0);
  });

  it('goes at once where the tray has a padding of its own, as on a phone on its side', () => {
    const t = tray();
    const paperGoes = makeRoom(t.grid, t.paper);
    t.scroll(720);
    t.grid.style.paddingBottom = '18px';
    paperGoes();
    expect(t.room()).toBe(0);
  });
});
