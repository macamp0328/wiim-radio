import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OnAirSample } from '../../api';
import { Shell } from '../../shell/Shell';
import { LONG_PRESS_MS } from '../keys/StationKey';
import { ALL, HOLD, OUT } from './film';
import { slips } from './slip';

/** Stands in for the browser's own animations, which jsdom has not got: this turns the clock. */
class Film {
  static all = new Set<Film>();
  currentTime = 0;
  playbackRate = 1;
  onfinish: (() => void) | null = null;
  constructor(
    readonly of: Element,
    readonly length: number,
  ) {
    Film.all.add(this);
  }
  pause() {
    this.playbackRate = 0;
  }
  cancel() {
    Film.all.delete(this);
  }
  static run(ms: number) {
    for (const film of [...Film.all]) {
      const to = film.currentTime + ms * film.playbackRate;
      film.currentTime = Math.max(0, Math.min(film.length, to));
      if (to <= 0 || to >= film.length) film.onfinish?.();
    }
  }
}

/** Time goes by, for the page and for its films, in steps of a frame. */
const pass = (ms: number) =>
  act(() => {
    for (let gone = 0; gone < ms; gone += 10) {
      vi.advanceTimersByTime(10);
      Film.run(10);
    }
  });

const key = (slot = 3) => document.querySelector(`.stkey[data-station="${slot}"]`) as HTMLElement;
const down = (el: HTMLElement) =>
  fireEvent.pointerDown(el, { isPrimary: true, button: 0, pointerType: 'touch' });
const sheet = () => document.querySelector('.sheet');
const go = (hash: string) =>
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
/** Where the paper is, ms from the end of the hold. */
const at = () => {
  const film = [...Film.all].find((f) => f.of.className === 'slip');
  return film ? film.currentTime - (film.length - (sheet() ? ALL : OUT)) : null;
};

function open(hash = '#/') {
  window.location.hash = hash;
  render(
    <OnAirSample set="house">
      <Shell />
    </OnAirSample>,
  );
}

async function hold(el = key()) {
  down(el);
  await pass(LONG_PRESS_MS);
  act(() => void window.dispatchEvent(new HashChangeEvent('hashchange')));
}
const close = () =>
  act(() => {
    fireEvent.click(document.querySelector('.sheet-close') as HTMLElement);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });

beforeEach(() => {
  vi.useFakeTimers();
  Element.prototype.animate = function (this: Element, _: unknown, options: { duration: number }) {
    return new Film(this, options.duration);
  } as unknown as Element['animate'];
  vi.spyOn(performance, 'now').mockImplementation(() => Date.now());
  // jsdom goes back in its own time.
  vi.spyOn(window.history, 'back').mockImplementation(() => {
    window.location.hash = '#/';
  });
  // jsdom lays nothing out: everything is somewhere on the page.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(100, 300, 120, 120),
  );
});

afterEach(() => {
  for (const slip of [...slips]) slip.end(true);
  Film.all.clear();
  Reflect.deleteProperty(Element.prototype, 'animate');
  vi.restoreAllMocks();
  vi.useRealTimers();
  window.location.hash = '';
});

describe('the paper between a key and the Last 10 (#169)', () => {
  it('goes from the hold to the sheet without starting again', async () => {
    open();
    await hold();
    expect(screen.getByRole('dialog', { name: 'Last 10' })).toHaveFocus();
    expect(slips.size).toBe(1);
    expect(at()).toBeGreaterThan(-60);
    expect(at()).toBeLessThan(60);
    await pass(ALL + 100);
    // An ordinary piece of the page now: nothing of the film is left on it.
    expect(Film.all.size).toBe(0);
    expect(document.querySelector('[data-moving]')).toBeNull();
  });

  it('gives the deck and the focus back at once, while the paper is still on its way', async () => {
    open();
    await hold();
    await pass(ALL + 100);
    close();
    expect(document.querySelector('.shell-deck-col')).not.toHaveAttribute('inert');
    expect(key()).toHaveFocus();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sheet()?.closest('[inert]')).not.toBeNull();
    await pass(900);
    expect(sheet()).toBeNull();
    expect(document.querySelector('.slip-layer')).toBeNull();
  });

  it('turns round where it is when it is closed on its way, and again when wanted again', async () => {
    open();
    await hold();
    await pass(300);
    const was = at() as number;
    close();
    expect(at()).toBeCloseTo(was);
    await pass(50);
    const back = at() as number;
    expect(back).toBeLessThan(was);
    fireEvent.keyDown(key(), { key: 'Enter', shiftKey: true });
    act(() => void window.dispatchEvent(new HashChangeEvent('hashchange')));
    expect(at()).toBeCloseTo(back);
    expect(slips.size).toBe(1);
    await pass(ALL);
    expect(screen.getByRole('dialog', { name: 'Last 10' })).toBeInTheDocument();
  });

  it('lets the first paper finish its way home when another list is opened', async () => {
    open();
    await hold();
    await pass(ALL + 100);
    close();
    await pass(50);
    const body = document.querySelector('.sheet-body') as HTMLElement;
    body.scrollTop = 40;
    fireEvent.keyDown(key(7), { key: 'Enter', shiftKey: true });
    // Both are on their way: the first with a copy of its own sheet.
    expect(slips.size).toBe(2);
    const copy = document.querySelector('.slip-layer .sheet-window') as HTMLElement;
    expect(copy.closest('[aria-hidden]')).not.toBeNull();
    const first = copy.textContent;
    act(() => void window.dispatchEvent(new HashChangeEvent('hashchange')));
    expect(copy.isConnected).toBe(true);
    expect(copy.textContent).toBe(first);
    // The first list goes as it was left, and the second starts at its top.
    expect(copy.querySelector('.sheet-body')?.scrollTop).toBe(40);
    expect(body.isConnected).toBe(true);
    expect(body.scrollTop).toBe(0);
    expect(screen.getByRole('dialog', { name: 'Last 10' }).textContent).not.toBe(first);
    await pass(700);
    expect(copy.isConnected).toBe(false);
    expect(slips.size).toBe(1);
    await pass(ALL);
    expect(screen.getByRole('dialog', { name: 'Last 10' })).toHaveFocus();
    expect(Film.all.size).toBe(0);
  });

  it('drops the slip back into the key when it is let go early', async () => {
    open();
    down(key());
    await pass(250);
    expect(at()).toBeGreaterThan(-HOLD);
    fireEvent.pointerUp(key());
    await pass(400);
    expect(slips.size).toBe(0);
    expect(sheet()).toBeNull();
  });

  it('comes out of the Last 10 key too, and not out of nowhere for an opened address', async () => {
    open();
    const link = document.querySelector('.bk-last10') as HTMLElement;
    fireEvent.click(link);
    go('#/last10');
    expect(slips.size).toBe(1);
    expect(at()).not.toBeNull();
    await pass(ALL + 200);
    close();
    await pass(900);
    go('#/last10/7');
    expect(sheet()).not.toBeNull();
    expect(slips.size).toBe(0);
  });

  it('is not closed by the finger that opened it, only by a press of its own', async () => {
    open();
    await hold();
    const scrim = document.querySelector('.sheet-scrim') as HTMLElement;
    fireEvent.click(scrim, { detail: 1 });
    expect(window.location.hash).toBe('#/last10/3');
    fireEvent.pointerDown(scrim);
    fireEvent.click(scrim, { detail: 1 });
    expect(window.location.hash).toBe('#/');
  });

  it('is simply there, and simply gone, where nothing may move', async () => {
    Reflect.deleteProperty(Element.prototype, 'animate');
    open();
    down(key());
    await pass(200);
    expect(document.querySelector('.slip-layer')).not.toHaveAttribute('hidden');
    await pass(LONG_PRESS_MS - 200);
    act(() => void window.dispatchEvent(new HashChangeEvent('hashchange')));
    expect(screen.getByRole('dialog', { name: 'Last 10' })).toBeInTheDocument();
    expect(document.querySelector('.slip-layer')).toBeNull();
    close();
    expect(sheet()).toBeNull();
    expect(key()).toHaveFocus();
  });
});
