import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSampleAudio, createSampleStore, OnAirProvider } from '../api';
import { RETRY_MS } from '../api/store';
import { setKeySize } from '../features/keys/size';
import { stubMedia, unstubMedia } from '../theme/testMedia';
import { Shell, WIDE_QUERY } from './Shell';

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState(null, '', '#/');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  unstubMedia();
});

/** The public site at an address, with a pretend speaker that is told what happens. */
function open(hash: string, start: 'hold' | 'fail' = 'hold') {
  window.history.replaceState(null, '', hash);
  const audio = createSampleAudio({ start });
  const { store } = createSampleStore({ set: 'hosted', audio });
  render(
    <OnAirProvider store={store}>
      <Shell />
    </OnAirProvider>,
  );
  const raised: string[] = [];
  let id = 0;
  store.subscribe(() => {
    const { toast } = store.getSnapshot();
    if (toast && toast.id !== id) raised.push(toast.message);
    id = toast?.id ?? id;
  });
  const play = () => act(() => store.getSnapshot().actions.play(3));
  const hear = (event: 'playing' | 'error') => act(async () => audio.emit(event));
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  /** It was on, it stops, and the first try to get it back fails too. */
  const drop = async () => {
    await hear('playing');
    await wait(5000); // the tuning-in show is over
    await hear('error');
    await wait(RETRY_MS[0] ?? 0);
    await hear('error');
  };
  return { store, play, hear, wait, drop, raised };
}

describe('the paper that says a station is gone', () => {
  const paper = () => document.querySelector<HTMLElement>('.player-gone:not([inert])');
  const again = () => document.querySelector<HTMLElement>('.player-again');
  const key = () => document.querySelector<HTMLElement>('.stkey[data-station="3"]');
  const pressEscape = (at: Element = document.body) =>
    act(async () => void fireEvent.keyDown(at, { key: 'Escape' }));
  const fail = async (hash = '#/') => {
    const page = open(hash);
    await page.play();
    await page.hear('error');
    return page;
  };

  it('gives the keyboard to the station key when the sound comes', async () => {
    const page = await fail();
    act(() => again()?.focus());
    await act(async () => again()?.click());
    await page.hear('playing');
    expect(paper()).toBeNull();
    expect(key()).toHaveFocus();
  });

  it('gives it to Stop on the dial, which a key with the keyboard would turn', async () => {
    setKeySize('big');
    const page = await fail();
    act(() => again()?.focus());
    await act(async () => again()?.click());
    await page.hear('playing');
    expect(document.querySelector('.bk-stop')).toHaveFocus();
    setKeySize('small');
  });

  it('leaves the keyboard where it is when it was not on the paper', async () => {
    const page = await fail();
    const more = document.querySelector<HTMLElement>('.shell-more a, .shell-more button');
    act(() => more?.focus());
    await act(async () => again()?.click());
    await page.hear('playing');
    expect(more).toHaveFocus();
  });

  it('is put away by Escape, for this failure alone', async () => {
    const page = await fail();
    act(() => again()?.focus());
    await pressEscape(again() as Element);
    expect(paper()).toBeNull();
    expect(key()).toHaveFocus();
    expect(page.store.getSnapshot().phone.status).toBe('error');
    await page.play();
    await page.hear('error');
    expect(paper()).not.toBeNull();
  });

  it('stays away through the tries the page makes by itself', async () => {
    const page = open('#/');
    await page.play();
    await page.drop();
    expect(paper()).not.toBeNull();
    await pressEscape();
    for (const ms of RETRY_MS.slice(1)) {
      await page.wait(ms);
      await page.hear('error');
    }
    expect(page.store.getSnapshot().phone.status).toBe('error');
    expect(paper()).toBeNull();
  });

  it('is put away during a run of tries that somebody asked for, until they ask again', async () => {
    const page = open('#/');
    await page.play();
    await page.drop();
    for (const ms of RETRY_MS.slice(1)) {
      await page.wait(ms);
      await page.hear('error');
    }
    await act(async () => again()?.click());
    await page.hear('error');
    expect(page.store.getSnapshot().phone.status).toBe('loading');
    await pressEscape();
    expect(paper()).toBeNull();
    for (const ms of RETRY_MS) {
      await page.wait(ms);
      await page.hear('error');
    }
    expect(page.store.getSnapshot().phone.status).toBe('error');
    expect(paper()).toBeNull();
    await act(() => page.store.getSnapshot().actions.resumePhone());
    expect(paper()).not.toBeNull();
  });

  it('leaves Escape to a screen beside the deck, unless the keyboard is on the paper', async () => {
    stubMedia({ [WIDE_QUERY]: true });
    await fail('#/map');
    expect(paper()).not.toBeNull();
    await pressEscape();
    expect(window.location.hash).toBe('#/');
    expect(paper()).not.toBeNull();
    await pressEscape();
    expect(paper()).toBeNull();
  });
});

const COVERS = ['#/map', '#/guide', '#/stations', '#/screensaver', '#/last10/3'];
const host = () => document.querySelector('.toast-host');

describe('a station that fails under a screen that covers the deck', () => {
  it.each(COVERS)('says on %s that it never came, once for each tap', async (hash) => {
    const page = open(hash);
    await page.play();
    expect(page.raised).toEqual([]);
    await page.hear('error');
    expect(page.raised).toEqual(['KEXP is not reaching you. Try another station']);
    expect(host()).toHaveTextContent('KEXP is not reaching you');
    expect(host()?.closest('[inert]')).toBeNull();
    await page.play();
    expect(page.raised).toHaveLength(1);
    await page.hear('error');
    expect(page.raised).toHaveLength(2);
  });

  it.each(COVERS)('says on %s that the signal went, and not again on each try', async (hash) => {
    const page = open(hash);
    await page.play();
    await page.drop();
    expect(page.raised).toEqual(['KEXP lost its signal. Trying again']);
    for (const ms of RETRY_MS.slice(1)) {
      await page.wait(ms);
      await page.hear('error');
    }
    expect(page.store.getSnapshot().phone.status).toBe('error');
    expect(page.raised).toHaveLength(1);
    // Back, and gone once more: that is another failure.
    await page.play();
    await page.drop();
    expect(page.raised).toHaveLength(2);
  });

  it('says that the browser would not start it', async () => {
    const page = open('#/guide', 'fail');
    await page.play();
    expect(page.raised).toEqual(['KEXP would not start. Try again, or another station']);
  });

  it('leaves it to the paper while the deck shows, and says nothing late', async () => {
    const page = open('#/');
    await page.play();
    await page.hear('error');
    expect(document.querySelector('.player-gone')).not.toBeNull();
    await act(async () => {
      window.location.hash = '#/map';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(page.raised).toEqual([]);
  });

  it('leaves it to the paper beside a wide window too, where only the column is covered', async () => {
    stubMedia({ [WIDE_QUERY]: true });
    const page = open('#/map');
    await page.play();
    await page.hear('error');
    expect(page.raised).toEqual([]);
  });

  it('keeps the truth on the map when the toast has gone', async () => {
    const page = open('#/map');
    const line = () => document.querySelector('.map-words')?.textContent;
    await page.play();
    await page.hear('error');
    await page.wait(10_000);
    expect(host()).toHaveTextContent('');
    expect(line()).toBe('KEXP is not reaching you. Tap another station.');
    await page.play();
    expect(line()).toMatch(/^Tuning in KEXP/);
    await page.drop();
    expect(line()).toBe('KEXP lost its signal. Trying again.');
    await page.hear('playing');
    expect(line()).toMatch(/over the internet|^KEXP 90.3, from/);
  });

  it('keeps the truth on the screensaver when the toast has gone', async () => {
    const page = open('#/screensaver');
    const words = () => document.querySelector('.saver-words')?.textContent;
    await page.play();
    await page.drop();
    await page.wait(3000);
    expect(words()).toBe('EXPKEXP 90.3SeattleSignal lostTrying again');
    await page.hear('playing');
    expect(words()).not.toContain('Signal lost');
    for (const ms of [0, ...RETRY_MS]) {
      await page.wait(ms);
      await page.hear('error');
    }
    expect(words()).toBe('EXPKEXP 90.3SeattleSignal lostTap a face to bring a station in');
    expect(document.querySelector('.saver .light')).toHaveAttribute('data-state', 'dark');
  });
});
