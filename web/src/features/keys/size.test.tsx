import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSampleStore, OnAirProvider } from '../../api';
import { watchDial } from './dial';
import Keys, { SizeRow } from './index';
import { forgetKeySize, keySize, SIZE_KEY, setKeySize } from './size';

beforeEach(() => {
  localStorage.clear();
  forgetKeySize();
});

afterEach(() => {
  localStorage.clear();
  forgetKeySize();
  vi.restoreAllMocks();
});

const tray = () => document.querySelector<HTMLElement>('.keys-tray');
const page = () => {
  const s = createSampleStore({ set: 'house' });
  render(
    <OnAirProvider store={s.store}>
      <SizeRow />
      <Keys />
    </OnAirProvider>,
  );
  return s;
};

describe('the two sizes of station key (#346)', () => {
  it('starts small, three to a row', () => {
    page();
    expect(tray()).toHaveAttribute('data-size', 'small');
    expect(document.querySelector('.keys-needle')).toBeNull();
  });

  it('changes at the row in More, which says so', () => {
    page();
    const row = screen.getByRole('button', { name: /Bigger station keys/ });
    fireEvent.click(row);
    expect(tray()).toHaveAttribute('data-size', 'big');
    expect(row).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(row);
    expect(tray()).toHaveAttribute('data-size', 'small');
    expect(row).toHaveAttribute('aria-pressed', 'false');
  });

  it('is remembered on the device', () => {
    setKeySize('big');
    expect(localStorage.getItem(SIZE_KEY)).toBe('big');
    forgetKeySize();
    expect(keySize()).toBe('big');
  });

  it('works where the browser refuses storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('refused');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('refused');
    });
    expect(keySize()).toBe('small');
    setKeySize('big');
    expect(keySize()).toBe('big');
  });

  it('never tunes: changing size leaves what plays alone', async () => {
    const { store } = page();
    const before = store.getSnapshot().playing?.slot;
    expect(before).toBeDefined();
    await act(async () => setKeySize('big'));
    expect(store.getSnapshot().playing?.slot).toBe(before);
    expect(store.getSnapshot().switching).toBeNull();
  });

  it('is a plain list under "reduce motion"', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduce'),
      addEventListener() {},
      removeEventListener() {},
    }));
    setKeySize('big');
    page();
    expect(tray()).toHaveAttribute('data-size', 'big');
    expect(tray()).not.toHaveAttribute('data-dial');
    expect(document.querySelector('.keys-needle')).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe('the click of the dial', () => {
  /** Three stations, 100 px apart. */
  const dial = () => {
    const grid = document.createElement('ul');
    for (const top of [0, 100, 200]) {
      const cell = document.createElement('li');
      Object.defineProperty(cell, 'offsetTop', { value: top });
      grid.append(cell);
    }
    const buzz = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: buzz, configurable: true });
    const stop = watchDial(grid);
    const scroll = (to: number) => {
      grid.scrollTop = to;
      grid.dispatchEvent(new Event('scroll'));
    };
    return { grid, buzz, scroll, stop };
  };

  it('is felt once for each station a finger turns past', () => {
    const { grid, buzz, scroll, stop } = dial();
    grid.dispatchEvent(new Event('touchmove'));
    scroll(30);
    expect(buzz).not.toHaveBeenCalled();
    scroll(80);
    scroll(110);
    expect(buzz).toHaveBeenCalledTimes(1);
    scroll(190);
    expect(buzz).toHaveBeenCalledTimes(2);
    stop();
    scroll(0);
    expect(buzz).toHaveBeenCalledTimes(2);
  });

  it('turns a station a notch when a wheel rolls over the dial on its side', () => {
    const { grid } = dial();
    Object.defineProperty(grid, 'scrollWidth', { value: 300 });
    [...grid.children].forEach((cell, i) => {
      Object.defineProperty(cell, 'offsetLeft', { value: i * 100 });
    });
    const turned = vi.fn();
    grid.scrollTo = turned;
    const roll = (deltaY: number) => grid.dispatchEvent(new WheelEvent('wheel', { deltaY }));
    roll(100);
    expect(turned).toHaveBeenLastCalledWith({ left: 100, behavior: 'smooth' });
    roll(100);
    roll(100); // the last station: it stays there
    expect(turned).toHaveBeenLastCalledWith({ left: 200, behavior: 'smooth' });
    turned.mockClear();
    roll(-30); // a trackpad: small moves add up
    expect(turned).not.toHaveBeenCalled();
    for (let i = 0; i < 3; i++) roll(-30);
    expect(turned).toHaveBeenCalledTimes(1);
    expect(turned).toHaveBeenLastCalledWith({ left: 100, behavior: 'smooth' });
  });

  it('is not felt when no finger turned it', () => {
    const { buzz, scroll } = dial();
    scroll(200);
    expect(buzz).not.toHaveBeenCalled();
  });
});
