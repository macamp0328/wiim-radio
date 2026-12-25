import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OnAirSample } from '../../api';
import { REDUCED_MOTION_QUERY } from '../../theme';
import { stubMedia, unstubMedia } from '../../theme/testMedia';
import { forgetKeySize, SIZE_KEY } from '../keys/size';
import { forgetAsking, stage } from './engine';
import { FiguresRow } from './FiguresRow';
import Figures, { ON_ITS_SIDE } from './index';
import { ASKED_KEY, askedToday, noteAsked, notePlayed, PLAYED_KEY, played } from './memory';
import { FIGURES_KEY, forgetFigures } from './setting';
import { figuresShown } from './shown';

beforeEach(() => {
  localStorage.clear();
  forgetFigures();
  forgetKeySize();
  forgetAsking();
  window.location.hash = '';
});

afterEach(() => {
  cleanup();
  unstubMedia();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

const layer = () => document.querySelector('.figures');
const show = async (set: 'house' | 'hosted' | 'stopped' = 'house') => {
  render(
    <OnAirSample set={set}>
      <Figures />
    </OnAirSample>,
  );
  // The stage's code comes on its own.
  await act(() => import('./Stage'));
};

describe('when the figures are there', () => {
  it("are on the Mac's page and not on the public site yet", async () => {
    expect(figuresShown(false)).toBe(true);
    expect(figuresShown(true)).toBe(false);
    await show('house');
    expect(layer()).toHaveAttribute('aria-hidden', 'true');
    cleanup();
    await show('hosted');
    expect(layer()).toBeNull();
  });

  it('remember what this device has heard', async () => {
    await show('house');
    expect([...played()]).toEqual(['The Current']);
  });

  it('are gone when switched off, with the bigger keys, on a phone on its side and off the deck', async () => {
    localStorage.setItem(FIGURES_KEY, 'off');
    await show();
    expect(layer()).toBeNull();
    cleanup();

    localStorage.clear();
    forgetFigures();
    localStorage.setItem(SIZE_KEY, 'big');
    forgetKeySize();
    await show();
    expect(layer()).toBeNull();
    cleanup();

    localStorage.clear();
    forgetKeySize();
    stubMedia({ [ON_ITS_SIDE]: true });
    await show();
    expect(layer()).toBeNull();
    cleanup();
    unstubMedia();

    window.location.hash = '#/last10';
    await show();
    expect(layer()).toBeNull();
  });
});

describe('the switch in More', () => {
  it('is a key that stays down while they are on, and is remembered', () => {
    render(
      <OnAirSample set="house">
        <FiguresRow />
      </OnAirSample>,
    );
    const row = screen.getByRole('button', { name: /^Little figures/ });
    expect(row).toHaveAttribute('aria-pressed', 'true');
    act(() => row.click());
    expect(row).toHaveAttribute('aria-pressed', 'false');
    expect(row).toHaveTextContent('Off');
    expect(localStorage.getItem(FIGURES_KEY)).toBe('off');
  });

  it('is not on the public site', () => {
    render(
      <OnAirSample set="hosted">
        <FiguresRow />
      </OnAirSample>,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('what the asker goes by', () => {
  it('keeps each station heard once, and survives a bad value', () => {
    notePlayed('WFMU 91.1');
    notePlayed('WFMU 91.1');
    expect([...played()]).toEqual(['WFMU 91.1']);
    localStorage.setItem(PLAYED_KEY, '{not json');
    expect([...played()]).toEqual([]);
  });

  it('asks at most once a day', () => {
    const day = new Date(2026, 11, 25, 9);
    expect(askedToday(day)).toBe(false);
    noteAsked(day);
    expect(askedToday(new Date(2026, 11, 25, 23))).toBe(true);
    expect(askedToday(new Date(2026, 11, 26, 1))).toBe(false);
    expect(localStorage.getItem(ASKED_KEY)).toBe(day.toDateString());
  });
});

// jsdom lays nothing out, so the deck here is three keys and a strip that say where they are.
const box = (el: Element, x: number, y: number, width: number, height: number) => {
  el.getBoundingClientRect = () => new DOMRect(x, y, width, height);
};

function deck(playing = true) {
  document.body.innerHTML = `
    <div class="shell-deck"><ul class="keys-grid"></ul>
      <div class="shell-strip"><section class="strip"></section></div></div>
    <div id="layer"></div>`;
  const grid = document.querySelector('.keys-grid') as HTMLElement;
  box(grid, 0, 0, 390, 600);
  box(document.querySelector('.strip') as Element, 0, 620, 390, 130);
  const keys = ['KUTX 98.9', 'KEXP 90.3', 'WWOZ 90.7'].map((name, i) => {
    const key = document.createElement('button');
    key.className = 'stkey';
    key.setAttribute('aria-label', `${name}, Somewhere. Playing.`);
    key.dataset.playing = String(playing && i === 0);
    box(key, 10 + i * 125, 60, 115, 130);
    grid.append(key);
    return key;
  });
  return { keys, at: document.getElementById('layer') as HTMLElement };
}

const who = (role: string) => document.querySelectorAll(`.fig[data-role="${role}"]`);

describe('the stage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    stubMedia({ [REDUCED_MOTION_QUERY]: true });
  });

  it('brings two loiterers with no tap area, one of the crew, and in time the asker', () => {
    const { keys, at } = deck();
    for (const name of ['KUTX 98.9', 'KEXP 90.3']) notePlayed(name);
    const stop = stage(at, { still: true, askAfterMs: 2000 });
    vi.advanceTimersByTime(1500);
    expect(who('loiterer')).toHaveLength(2);
    expect(who('sitter')).toHaveLength(1);
    expect(who('asker')).toHaveLength(0);
    expect(at.querySelectorAll('.fig-hit, button')).toHaveLength(0);
    vi.advanceTimersByTime(1000);
    // Only the station this device has not heard is asked about.
    expect(who('asker')).toHaveLength(1);
    expect(at.querySelectorAll('.fig-hit')).toHaveLength(1);
    expect(askedToday()).toBe(true);
    // A tap on the asker presses no key.
    const pressed = vi.fn();
    for (const key of keys) key.addEventListener('click', pressed);
    at.querySelector('.fig-hit')?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(pressed).not.toHaveBeenCalled();
    stop();
    expect(at.children).toHaveLength(0);
  });

  it('only points when tapped under reduce motion, and takes no tap while it leaves', () => {
    const { keys, at } = deck();
    for (const name of ['KUTX 98.9', 'KEXP 90.3']) notePlayed(name);
    const stop = stage(at, { still: true, askAfterMs: 0 });
    vi.advanceTimersByTime(1500);
    at.querySelector('.fig-hit')?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    const asker = who('asker')[0] as HTMLElement;
    for (let i = 0; i < 40; i++) {
      vi.advanceTimersByTime(100);
      expect(asker.dataset.pose).toBe('point');
    }
    // Its station is tuned: it waves and goes.
    (keys[2] as HTMLElement).dataset.playing = 'true';
    vi.advanceTimersByTime(300);
    expect(asker.dataset.pose).toBe('wave');
    expect(at.querySelector('.fig-hit')).toBeNull();
    vi.advanceTimersByTime(1000);
    expect(who('asker')).toHaveLength(0);
    stop();
  });

  it('asks nobody about a station heard before, or a second time that day', () => {
    const { at } = deck();
    for (const name of ['KUTX 98.9', 'KEXP 90.3', 'WWOZ 90.7']) notePlayed(name);
    const stop = stage(at, { still: true, askAfterMs: 0 });
    vi.advanceTimersByTime(3000);
    expect(who('asker')).toHaveLength(0);
    stop();
    localStorage.clear();
    noteAsked();
    const again = stage(at, { still: true, askAfterMs: 0 });
    vi.advanceTimersByTime(3000);
    expect(who('asker')).toHaveLength(0);
    again();
  });

  it('has nobody on the strip and nobody asking when nothing plays', () => {
    const { at } = deck(false);
    const stop = stage(at, { still: true, askAfterMs: 0 });
    vi.advanceTimersByTime(3000);
    expect(who('loiterer')).toHaveLength(2);
    expect(who('sitter')).toHaveLength(0);
    expect(who('asker')).toHaveLength(0);
    stop();
  });

  it('is out of sight while a finger is on a key, a cover is taped up, or the paper is out', () => {
    const { keys, at } = deck();
    const stop = stage(at, { still: true });
    vi.advanceTimersByTime(1500);
    keys[1]?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(at).toHaveAttribute('data-away');
    keys[1]?.dispatchEvent(new Event('pointerup', { bubbles: true }));
    vi.advanceTimersByTime(1000);
    expect(at).not.toHaveAttribute('data-away');
    for (const thing of ['taped', 'slip-layer']) {
      const el = document.createElement('div');
      el.className = thing;
      document.body.append(el);
      vi.advanceTimersByTime(300);
      expect(at).toHaveAttribute('data-away');
      el.remove();
      vi.advanceTimersByTime(300);
      expect(at).not.toHaveAttribute('data-away');
    }
    stop();
  });

  it('takes them off while the keys scroll, and while the page is hidden', () => {
    const { at } = deck();
    const stop = stage(at, { still: true });
    vi.advanceTimersByTime(1500);
    document.querySelector('.keys-grid')?.dispatchEvent(new Event('scroll'));
    expect(at.children).toHaveLength(0);
    vi.advanceTimersByTime(1000);
    expect(at.children.length).toBeGreaterThan(0);
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(2000);
    expect(at.children).toHaveLength(0);
    hidden.mockRestore();
    stop();
    expect(vi.getTimerCount()).toBe(0);
  });
});
