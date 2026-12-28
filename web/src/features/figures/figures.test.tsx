import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OnAirSample } from '../../api';
import { stubMedia, unstubMedia } from '../../theme/testMedia';
import { forgetKeySize, SIZE_KEY } from '../keys/size';
import { VISIT_MS } from './cast';
import { FIRST_MS, NEXT_MS, stage } from './engine';
import { FiguresRow } from './FiguresRow';
import Figures, { ON_ITS_SIDE } from './index';
import {
  ASKED_KEY,
  askedToday,
  due,
  noteAsked,
  noteDue,
  notePlayed,
  PLAYED_KEY,
  played,
  welcome,
} from './memory';
import { FIGURES_KEY, forgetFigures } from './setting';

beforeEach(() => {
  localStorage.clear();
  forgetFigures();
  forgetKeySize();
  window.location.hash = '';
});

afterEach(() => {
  cleanup();
  unstubMedia();
  vi.useRealTimers();
  vi.restoreAllMocks();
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
  it("are on the Mac's page and on the public site", async () => {
    await show('house');
    expect(layer()).toHaveAttribute('aria-hidden', 'true');
    cleanup();
    await show('hosted');
    expect(layer()).toHaveAttribute('aria-hidden', 'true');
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
    // Switched on again, one comes at once to say hello.
    noteDue(Date.now() + 1e6);
    act(() => row.click());
    expect(due()).toBe(0);
  });

  it('is on the public site too', () => {
    render(
      <OnAirSample set="hosted">
        <FiguresRow />
      </OnAirSample>,
    );
    expect(screen.getByRole('button', { name: /^Little figures/ })).toBeVisible();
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
    key.dataset.station = String(i);
    key.setAttribute('aria-label', `${name}, Somewhere. Playing.`);
    key.dataset.playing = String(playing && i === 0);
    box(key, 10 + i * 125, 60, 115, 130);
    grid.append(key);
    return key;
  });
  return { keys, at: document.getElementById('layer') as HTMLElement };
}

const all = () => [...document.querySelectorAll<HTMLElement>('.fig')];
const one = () => all()[0] as HTMLElement;
const tap = () =>
  document.querySelector('.fig-hit')?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
const among = () => document.querySelector('.figures-tray');
const run = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const play = (keys: HTMLElement[], on: number | null) =>
  keys.forEach((key, i) => {
    key.dataset.playing = String(i === on);
  });
/** Every pose struck over a while, and the most of them at once. */
async function watch(ms: number, step = 50) {
  const seen = new Set<string>();
  let most = 0;
  for (let t = 0; t < ms; t += step) {
    await run(step);
    most = Math.max(most, all().length);
    for (const f of all()) seen.add(f.dataset.pose ?? '');
  }
  return { seen, most };
}
/** The dice, from now on: where the first throw of a visit lands says what it is (ODDS, cast.ts). */
const throws = (r: number) => vi.spyOn(Math, 'random').mockReturnValue(r);

describe('how seldom', () => {
  beforeEach(() => void vi.useFakeTimers());

  it('has nobody there at first, then one for less than half a minute, then nobody for minutes', async () => {
    const { at } = deck();
    const stop = stage(at, { still: false });
    let [came, there, most] = [0, 0, 0];
    let was = false;
    await run(FIRST_MS[0] - 1000);
    expect(all()).toHaveLength(0);
    const hour = 60 * 60_000;
    for (let t = 0; t < hour; t += 250) {
      await run(250);
      const now = all().length;
      most = Math.max(most, now);
      if (now) there += 250;
      if (now && !was) came++;
      was = now > 0;
    }
    expect(most).toBe(1);
    expect(came).toBeGreaterThanOrEqual(3);
    expect(came).toBeLessThanOrEqual(10);
    expect(there / hour).toBeLessThan(0.06);
    stop();
  });

  it('brings no other one sooner when the page is opened again', async () => {
    welcome();
    const { at } = deck();
    let stop = stage(at, { still: false });
    await run(1500);
    expect(all()).toHaveLength(1);
    stop();
    expect(due()).toBeGreaterThan(Date.now() + NEXT_MS[0]);
    stop = stage(at, { still: false });
    await run(NEXT_MS[0]);
    expect(all()).toHaveLength(0);
    stop();
  });

  it('comes at no door: a time that passed while the page was closed starts the wait again', async () => {
    noteDue(Date.now() - 1e9);
    const { at } = deck();
    const stop = stage(at, { still: false });
    await run(FIRST_MS[0] - 1000);
    expect(all()).toHaveLength(0);
    await run(FIRST_MS[1] - FIRST_MS[0] + 2000);
    expect(due()).toBeGreaterThan(Date.now());
    stop();
  });

  it('stays away while nothing plays', async () => {
    welcome();
    const { keys, at } = deck(false);
    const stop = stage(at, { still: false });
    await run(10 * 60_000);
    expect(all()).toHaveLength(0);
    play(keys, 0);
    await run(500);
    expect(all()).toHaveLength(1);
    stop();
  });
});

describe('a visit', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    welcome();
  });

  it('is one with headphones among the keys, and leaves nothing behind', async () => {
    const { keys, at } = deck();
    const stop = stage(at, { still: false });
    await run(1500);
    expect(all()).toHaveLength(1);
    expect(among()?.parentElement).toHaveClass('keys-grid');
    expect(among()).toHaveAttribute('aria-hidden', 'true');
    expect(among()?.querySelectorAll('.fig-hit')).toHaveLength(1);
    const { seen, most } = await watch(30_000);
    expect(most).toBe(1);
    for (const pose of ['walk1', 'wave']) expect(seen).toContain(pose);
    expect(all()).toHaveLength(0);
    expect([...(document.querySelector('.keys-grid')?.children ?? [])]).toEqual(keys);
    stop();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('presses no key and starts no music when it is tapped', async () => {
    const { keys, at } = deck();
    const pressed = vi.fn();
    for (const key of keys) key.addEventListener('click', pressed);
    const stop = stage(at, { still: false });
    await run(1500);
    tap();
    // Its hop first, and now and then it falls over on landing.
    expect((await watch(2500)).seen).toContain('wave');
    expect(pressed).not.toHaveBeenCalled();
    expect(keys.map((k) => k.dataset.playing)).toEqual(['true', 'false', 'false']);
    stop();
  });

  it('turns its head when the station changes', async () => {
    const { keys, at } = deck();
    const stop = stage(at, { still: false });
    await run(1500);
    play(keys, 2);
    await run(600);
    expect(one().dataset.pose).toBe('awe');
    stop();
  });

  it('goes when its time is up, also when it was called off late and began again', async () => {
    localStorage.removeItem('figures-due');
    const dice = throws(0.3);
    const { keys, at } = deck();
    const stop = stage(at, { still: false });
    while (!all().length) await run(250);
    dice.mockRestore();
    expect(one().dataset.act).toBe('sit');
    await run(13_000);
    play(keys, 2);
    await run(5000);
    expect(one().dataset.pose).toMatch(/sit|swing/); // from the beginning
    await run(VISIT_MS - 18_000 + 1000);
    expect(all()).toHaveLength(0);
    stop();
  });

  it('is over at Stop', async () => {
    const { keys, at } = deck();
    const stop = stage(at, { still: false });
    await run(1500);
    play(keys, null);
    await run(500);
    expect(all()).toHaveLength(0);
    stop();
  });

  it('asks about a station this device has not heard, once a day, until its key is pressed', async () => {
    for (const name of ['KUTX 98.9', 'KEXP 90.3']) notePlayed(name);
    localStorage.removeItem('figures-due');
    const dice = throws(0.88);
    const { keys, at } = deck();
    const stop = stage(at, { still: false });
    await run(FIRST_MS[1]);
    expect(one().dataset.act).toBe('ask');
    expect(askedToday()).toBe(true);
    dice.mockRestore();
    expect((await watch(3000)).seen).toContain('point');
    play(keys, 2);
    await run(400); // it leaves off where it is, and turns to it
    expect((await watch(8000)).seen).not.toContain('point');
    expect(all()).toHaveLength(0);
    stop();
  });

  it('asks nobody about a station heard before, or a second time that day', async () => {
    for (const before of [
      () => ['KUTX 98.9', 'KEXP 90.3', 'WWOZ 90.7'].forEach(notePlayed),
      () => noteAsked(),
    ]) {
      localStorage.clear();
      before();
      const dice = throws(0.88);
      const { at } = deck();
      const stop = stage(at, { still: true });
      await run(FIRST_MS[1]);
      expect(one().dataset.act).not.toBe('ask');
      stop();
      dice.mockRestore();
    }
  });

  it('under reduce motion only stands there, waves at a tap, and is gone', async () => {
    const { at } = deck();
    const stop = stage(at, { still: true });
    await run(1500);
    const rest = at.innerHTML + among()?.innerHTML;
    await run(10_000);
    expect(at.innerHTML + among()?.innerHTML).toBe(rest);
    tap();
    expect(one().dataset.pose).toBe('wave');
    tap();
    expect(one().dataset.pose).toBe('stand');
    await run(15_000);
    expect(all()).toHaveLength(0);
    stop();
  });

  it('is out of sight and stops while a finger holds a key, and goes on after', async () => {
    const { keys, at } = deck();
    const stop = stage(at, { still: false });
    await run(1500);
    keys[1]?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await run(200);
    for (const layer of [at, among()]) expect(layer).not.toHaveAttribute('data-away');
    await run(800); // no tap, a hold, and the key has long been down
    for (const layer of [at, among()]) expect(layer).toHaveAttribute('data-away');
    const snapshot = () => at.innerHTML + among()?.innerHTML;
    const rest = snapshot();
    await run(5000);
    expect(snapshot()).toBe(rest);
    keys[1]?.dispatchEvent(new Event('pointerup', { bubbles: true }));
    await run(1000);
    expect(at).not.toHaveAttribute('data-away');
    expect(all()).toHaveLength(1);
    await run(1500);
    expect(snapshot()).not.toBe(rest);
    stop();
  });

  it('is out of sight under a cover that is taped up and under the paper', async () => {
    const { at } = deck();
    const stop = stage(at, { still: true });
    await run(1500);
    for (const thing of ['taped', 'slip-layer']) {
      const el = document.createElement('div');
      el.className = thing;
      document.body.append(el);
      await run(300);
      for (const layer of [at, among()]) expect(layer).toHaveAttribute('data-away');
      el.remove();
      await run(300);
      expect(at).not.toHaveAttribute('data-away');
    }
    stop();
  });

  it('stays on its key while the keys scroll', async () => {
    const { keys, at } = deck();
    const stop = stage(at, { still: false });
    await run(1500);
    const grid = document.querySelector('.keys-grid') as HTMLElement;
    for (let i = 1; i <= 20; i++) {
      grid.scrollTop = i * 5;
      keys.forEach((key, n) => {
        box(key, 10 + n * 125, 60 - i, 115, 130);
      });
      grid.dispatchEvent(new Event('scroll'));
      await run(16);
      expect(among()?.querySelectorAll('.fig')).toHaveLength(1);
      for (const layer of [at, among()]) expect(layer).not.toHaveAttribute('data-away');
    }
    expect(one().dataset.pose).toBe('up'); // whee
    await run(1000);
    expect(all()).toHaveLength(1);
    stop();
  });

  it('comes back on the new list when the list of keys is another one of the same size', async () => {
    const { keys, at } = deck();
    const stop = stage(at, { still: false });
    await run(1500);
    const old = document.querySelector('.keys-grid') as HTMLElement;
    const next = old.cloneNode() as HTMLElement;
    box(next, 0, 0, 390, 600);
    next.append(...keys);
    old.replaceWith(next);
    await run(1500);
    expect(among()?.parentElement).toBe(next);
    expect(all()).toHaveLength(1);
    stop();
  });

  it('is over when the page is hidden, and nobody waits at the door on the way back', async () => {
    const { at } = deck();
    const stop = stage(at, { still: false });
    await run(1500);
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    await run(NEXT_MS[1]);
    expect(all()).toHaveLength(0);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    await run(FIRST_MS[0] - 1000);
    expect(all()).toHaveLength(0);
    stop();
  });
});
