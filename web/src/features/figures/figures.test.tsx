import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OnAirSample } from '../../api';
import { stubMedia, unstubMedia } from '../../theme/testMedia';
import { forgetKeySize, SIZE_KEY } from '../keys/size';
import { forgetVisit, stage } from './engine';
import { FiguresRow } from './FiguresRow';
import Figures, { ON_ITS_SIDE } from './index';
import { ASKED_KEY, askedToday, noteAsked, notePlayed, PLAYED_KEY, played } from './memory';
import { FIGURES_KEY, forgetFigures } from './setting';

beforeEach(() => {
  localStorage.clear();
  forgetFigures();
  forgetKeySize();
  forgetVisit();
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

const who = (role: string) => document.querySelectorAll(`.fig[data-role="${role}"]`);
const lead = () => who('phones')[0] as HTMLElement;
const hit = () => document.querySelector('.fig-hit') as HTMLElement;
const tap = () => hit().dispatchEvent(new Event('pointerdown', { bubbles: true }));
const behind = () => document.querySelector('.figures-behind');
const on = () => document.querySelector('.figures-on');
const run = (ms: number) => vi.advanceTimersByTimeAsync(ms);
/** Every pose each of them strikes over a while. */
async function watch(ms: number) {
  const seen = new Set<string>();
  for (let t = 0; t < ms; t += 50) {
    await run(50);
    for (const f of document.querySelectorAll<HTMLElement>('.fig')) seen.add(f.dataset.pose ?? '');
  }
  return seen;
}

describe('the stage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('brings the gang, one of them behind the keys, with one tap area', async () => {
    const { at } = deck();
    const stop = stage(at, { still: false });
    await run(1000);
    expect(who('phones')).toHaveLength(1);
    expect(who('sitter')).toHaveLength(1);
    expect(who('walker')).toHaveLength(2);
    expect(behind()?.querySelectorAll('.fig[data-role="lurker"]')).toHaveLength(1);
    // Among the keys, so that they scroll with them.
    for (const layer of [on(), behind()]) expect(layer?.parentElement).toHaveClass('keys-grid');
    expect(document.querySelectorAll('.fig-hit')).toHaveLength(1);
    expect(lead().querySelector('.fig-hit')).not.toBeNull();
    stop();
    expect(at.children).toHaveLength(0);
    expect(behind()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('has as many as it is told', async () => {
    const { at } = deck();
    const stop = stage(at, { still: false, count: 3 });
    await run(1000);
    expect(document.querySelectorAll('.fig')).toHaveLength(3);
    stop();
  });

  it('presses no key and starts no music when the one with headphones is tapped', async () => {
    const { keys, at } = deck();
    const pressed = vi.fn();
    for (const key of keys) key.addEventListener('click', pressed);
    const stop = stage(at, { still: false });
    await run(1000);
    tap();
    expect((await watch(2000)).has('wave')).toBe(true);
    expect(pressed).not.toHaveBeenCalled();
    expect(keys.map((k) => k.dataset.playing)).toEqual(['true', 'false', 'false']);
    stop();
  });

  it('turns every head when the station changes', async () => {
    const { keys, at } = deck();
    const stop = stage(at, { still: false, askAfterMs: 1e9 });
    await run(1500);
    (keys[0] as HTMLElement).dataset.playing = 'false';
    (keys[2] as HTMLElement).dataset.playing = 'true';
    await run(600);
    const poses = [...document.querySelectorAll<HTMLElement>('.fig')].map((f) => f.dataset.pose);
    expect(new Set(poses)).toEqual(new Set(['awe']));
    stop();
  });

  it('does something unasked again and again, after a new wait each time', async () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0); // the stare, after the shortest wait
    const { at } = deck();
    let stop = stage(at, { still: false, askAfterMs: 1e9 });
    const standing = () =>
      [...document.querySelectorAll<HTMLElement>('.fig')].every((f) => f.dataset.pose === 'stand');
    await run(20_000);
    // Built again, as after a scroll: the wait carries on and does not start over.
    stop();
    stop = stage(at, { still: false, askAfterMs: 1e9 });
    await run(9000);
    expect(standing()).toBe(false);
    await run(3000);
    expect(standing()).toBe(true);
    await run(30_000);
    expect(standing()).toBe(true);
    stop();
    random.mockRestore();
  });

  it('lies down at Stop, and nothing moves after', async () => {
    const { keys, at } = deck();
    const stop = stage(at, { still: false, askAfterMs: 1e9 });
    await run(3000);
    (keys[0] as HTMLElement).dataset.playing = 'false';
    await run(4000);
    const snapshot = () => at.innerHTML + on()?.innerHTML + behind()?.innerHTML;
    await run(1000); // a hold, and the key has long been down
    const rest = snapshot();
    expect(lead().dataset.pose).toBe('nap');
    await run(20_000);
    expect(snapshot()).toBe(rest);
    stop();
  });

  it('asks about a station this device has not heard, once a day, until its key is pressed', async () => {
    const { keys, at } = deck();
    for (const name of ['KUTX 98.9', 'KEXP 90.3']) notePlayed(name);
    const stop = stage(at, { still: false, askAfterMs: 1000 });
    expect((await watch(12_000)).has('point')).toBe(true);
    expect(askedToday()).toBe(true);
    (keys[0] as HTMLElement).dataset.playing = 'false';
    (keys[2] as HTMLElement).dataset.playing = 'true';
    // Every head turns, the one who was asking among them, and holds it.
    await run(500);
    for (let i = 0; i < 10; i++) {
      await run(100);
      expect(lead().dataset.pose).toBe('awe');
    }
    await run(5000);
    expect((await watch(3000)).has('point')).toBe(false);
    stop();
  });

  it('asks nobody about a station heard before, or a second time that day', async () => {
    for (const before of [
      () => ['KUTX 98.9', 'KEXP 90.3', 'WWOZ 90.7'].forEach(notePlayed),
      () => noteAsked(),
    ]) {
      localStorage.clear();
      forgetVisit();
      before();
      const { at } = deck();
      const stop = stage(at, { still: true, askAfterMs: 0 });
      await run(3000);
      expect(lead().dataset.pose).toBe('sit');
      stop();
    }
  });

  it('only sits and points under reduce motion', async () => {
    const { at } = deck();
    for (const name of ['KUTX 98.9', 'KEXP 90.3']) notePlayed(name);
    const stop = stage(at, { still: true, askAfterMs: 1000 });
    await run(2000);
    expect(lead().dataset.pose).toBe('point');
    const rest = at.innerHTML + behind()?.innerHTML;
    await run(20_000);
    expect(at.innerHTML + behind()?.innerHTML).toBe(rest);
    tap();
    expect(lead().dataset.pose).toBe('wave');
    tap();
    expect(lead().dataset.pose).toBe('point');
    stop();
  });

  it('has nobody on the strip when nothing plays', async () => {
    const { at } = deck(false);
    const stop = stage(at, { still: false, askAfterMs: 0 });
    await run(3000);
    expect(who('walker')).toHaveLength(2);
    expect(who('sitter')).toHaveLength(0);
    stop();
  });

  it('is out of sight while a finger holds a key, a cover is taped up, or the paper is out', async () => {
    const { keys, at } = deck();
    const stop = stage(at, { still: true });
    await run(1500);
    keys[1]?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await run(200);
    for (const layer of [at, on(), behind()]) expect(layer).not.toHaveAttribute('data-away');
    await run(100); // no tap, a hold
    for (const layer of [at, on(), behind()]) expect(layer).toHaveAttribute('data-away');
    keys[1]?.dispatchEvent(new Event('pointerup', { bubbles: true }));
    await run(1000);
    expect(at).not.toHaveAttribute('data-away');
    for (const thing of ['taped', 'slip-layer']) {
      const el = document.createElement('div');
      el.className = thing;
      document.body.append(el);
      await run(300);
      for (const layer of [at, on(), behind()]) expect(layer).toHaveAttribute('data-away');
      el.remove();
      await run(300);
      expect(at).not.toHaveAttribute('data-away');
    }
    stop();
  });

  it('stops them while they are out of sight', async () => {
    const { keys, at } = deck();
    const stop = stage(at, { still: false, askAfterMs: 1e9 });
    await run(2000);
    keys[1]?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    const snapshot = () => at.innerHTML + on()?.innerHTML + behind()?.innerHTML;
    await run(1000); // a hold, and the key has long been down
    const rest = snapshot();
    await run(5000);
    expect(snapshot()).toBe(rest);
    keys[1]?.dispatchEvent(new Event('pointerup', { bubbles: true }));
    await run(6000);
    expect(snapshot()).not.toBe(rest);
    stop();
  });

  it('keeps them on their keys while these scroll', async () => {
    const { keys, at } = deck();
    const stop = stage(at, { still: false, askAfterMs: 1e9 });
    await run(1500);
    const many = document.querySelectorAll('.fig').length;
    const there = () => [...document.querySelectorAll<HTMLElement>('.figures-on .fig')];
    expect(there().length).toBeGreaterThan(0);
    const grid = document.querySelector('.keys-grid') as HTMLElement;
    for (let i = 1; i <= 20; i++) {
      grid.scrollTop = i * 5;
      keys.forEach((key, n) => {
        box(key, 10 + n * 125, 60 - i, 115, 130);
      });
      grid.dispatchEvent(new Event('scroll'));
      await run(16);
      expect(document.querySelectorAll('.fig')).toHaveLength(many);
      for (const layer of [at, on(), behind()]) expect(layer).not.toHaveAttribute('data-away');
    }
    expect(there().map((f) => f.dataset.pose)).toContain('up'); // whee
    await run(1000);
    expect(document.querySelectorAll('.fig')).toHaveLength(many);
    stop();
  });

  it('comes back on the new list when the list of keys is another one of the same size', async () => {
    const { keys, at } = deck();
    const stop = stage(at, { still: false, askAfterMs: 1e9 });
    await run(1500);
    const old = document.querySelector('.keys-grid') as HTMLElement;
    const next = old.cloneNode() as HTMLElement;
    box(next, 0, 0, 390, 600);
    next.append(...keys);
    old.replaceWith(next);
    await run(1500);
    for (const layer of [on(), behind()]) expect(layer?.parentElement).toBe(next);
    expect(document.querySelectorAll('.figures-tray .fig').length).toBeGreaterThan(0);
    stop();
  });

  it('is gone from the list of keys with its stage', async () => {
    const { keys, at } = deck();
    const stop = stage(at, { still: false });
    await run(1500);
    stop();
    expect([...(document.querySelector('.keys-grid')?.children ?? [])]).toEqual(keys);
  });

  it('takes them off while the page is hidden', async () => {
    const { at } = deck();
    const stop = stage(at, { still: false });
    await run(1500);
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    await run(2000);
    expect(at.children).toHaveLength(0);
    hidden.mockRestore();
    stop();
  });
});
