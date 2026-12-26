import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSampleStore, OnAirProvider } from '../../api';
import { cellAt, watchDial } from './dial';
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
    const row = screen.getByRole('button', { name: /Bigger keys and text/ });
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

describe('the dial', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  /** Three stations, 230 px apart, with a key in each. `across`: a phone on its side. */
  const dial = (across = false) => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const grid = document.createElement('ul');
    const tapped = vi.fn();
    for (const place of [0, 230, 460]) {
      const cell = document.createElement('li');
      cell.className = 'keys-cell';
      Object.defineProperty(cell, across ? 'offsetLeft' : 'offsetTop', { value: place });
      grid.append(cell);
    }
    grid.addEventListener('click', tapped);
    document.body.replaceChildren(grid);
    grid.getBoundingClientRect = () => new DOMRect(0, 0, 400, 500);
    grid.style.paddingLeft = '46px';
    const buzz = vi.fn(() => true);
    Object.defineProperty(navigator, 'vibrate', { value: buzz, configurable: true });
    const stop = watchDial(grid);
    const finger = (type: string, y: number, t: number, x = 200) => {
      const event = new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true });
      Object.defineProperties(event, {
        pointerId: { value: 1 },
        isPrimary: { value: true },
        pointerType: { value: 'touch' },
        timeStamp: { value: t },
      });
      grid.dispatchEvent(event);
    };
    /** `px` up in 50 ms, and let go. */
    const flick = (px: number) => {
      finger('pointerdown', 300, 0);
      for (let i = 1; i <= 5; i++) finger('pointermove', 300 - (px * i) / 5, i * 10);
      finger('pointerup', 300 - px, 51);
    };
    return { grid, buzz, stop, finger, flick, tapped };
  };

  it('lands a flick on a station, and clicks once for each that comes to the needle', () => {
    const { grid, buzz, flick } = dial();
    flick(40);
    expect(buzz).not.toHaveBeenCalled();
    expect(grid.style.scrollSnapType).toBe('none');
    vi.advanceTimersByTime(1500);
    expect(grid.scrollTop).toBe(230);
    expect(buzz).toHaveBeenCalledTimes(1);
    expect(grid.style.scrollSnapType).toBe('');
    flick(-40);
    vi.advanceTimersByTime(1500);
    expect(grid.scrollTop).toBe(0);
    expect(buzz).toHaveBeenCalledTimes(2);
  });

  it('is caught by a tap while it turns, which tunes nothing', () => {
    const { grid, finger, flick, tapped } = dial();
    flick(60);
    vi.advanceTimersByTime(60);
    finger('pointerdown', 300, 200);
    finger('pointerup', 300, 240);
    grid.click();
    expect(tapped).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1500);
    expect([0, 230, 460]).toContain(grid.scrollTop);
    finger('pointerdown', 300, 3000);
    finger('pointerup', 300, 3040);
    grid.click();
    expect(tapped).toHaveBeenCalledTimes(1);
  });

  it('runs through every station from the scale beside the keys', () => {
    const { grid, finger } = dial();
    finger('pointerdown', 40, 0, 20);
    finger('pointermove', 480, 100, 20);
    vi.advanceTimersByTime(1000);
    expect(grid.scrollTop).toBe(460);
    finger('pointermove', 250, 1100, 20);
    vi.advanceTimersByTime(1000);
    finger('pointerup', 250, 2200, 20);
    vi.advanceTimersByTime(1000);
    expect(grid.scrollTop).toBe(230);
  });

  it('leaves a finger to the browser while the page is zoomed in', () => {
    const view = Object.assign(new EventTarget(), { scale: 1 });
    vi.stubGlobal('visualViewport', view);
    const { grid, flick, buzz } = dial();
    expect(grid.style.touchAction).toBe('');
    view.scale = 2;
    view.dispatchEvent(new Event('resize'));
    expect(grid.style.touchAction).toBe('auto');
    flick(60);
    vi.advanceTimersByTime(1500);
    expect([grid.scrollTop, buzz.mock.calls.length]).toEqual([0, 0]);
    view.scale = 1;
    view.dispatchEvent(new Event('resize'));
    expect(grid.style.touchAction).toBe('');
    flick(60);
    vi.advanceTimersByTime(1500);
    expect(grid.scrollTop).toBeGreaterThan(0);
    vi.unstubAllGlobals();
  });

  it('stops when it goes off the page', () => {
    const { grid, flick, stop, buzz } = dial();
    flick(60);
    stop();
    vi.advanceTimersByTime(1500);
    expect(buzz).not.toHaveBeenCalled();
    expect(grid.style.scrollSnapType).toBe('');
  });

  it('is not felt when no finger turned it', () => {
    const { grid, buzz } = dial();
    grid.scrollTop = 460;
    grid.dispatchEvent(new Event('scroll'));
    expect(buzz).not.toHaveBeenCalled();
  });

  it('counts its keys only, wherever the little figures have their layers', () => {
    const { grid } = dial();
    grid.scrollTop = 230;
    expect(cellAt(grid)).toBe(1);
    const layer = document.createElement('li');
    layer.className = 'figures figures-tray';
    grid.prepend(layer);
    expect(cellAt(grid)).toBe(1);
  });

  it('turns a station a notch when a wheel rolls over the dial on its side', () => {
    const { grid } = dial(true);
    const turned = vi.fn();
    grid.scrollTo = turned;
    const roll = (deltaY: number) => grid.dispatchEvent(new WheelEvent('wheel', { deltaY }));
    roll(100);
    expect(turned).toHaveBeenLastCalledWith({ left: 230, behavior: 'smooth' });
    roll(100);
    roll(100); // the last station: it stays there
    expect(turned).toHaveBeenLastCalledWith({ left: 460, behavior: 'smooth' });
    turned.mockClear();
    roll(-30); // a trackpad: small moves add up
    expect(turned).not.toHaveBeenCalled();
    for (let i = 0; i < 3; i++) roll(-30);
    expect(turned).toHaveBeenCalledTimes(1);
    expect(turned).toHaveBeenLastCalledWith({ left: 230, behavior: 'smooth' });
  });
});
