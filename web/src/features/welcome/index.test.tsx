import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createSampleAudio,
  createSampleStore,
  OnAirProvider,
  type SampleSetName,
  type Store,
} from '../../api';
import { LAST_KEY } from '../../api/comeback';
import { SCREEN_NAMES } from '../../shell/routes';
import { stubMedia, unstubMedia } from '../../theme/testMedia';
import { NEXT_MS } from '../figures/engine';
import { due, PLAYED_KEY } from '../figures/memory';
import { FIGURES_KEY, forgetFigures } from '../figures/setting';
import Welcome, { AFTER_MS } from './index';
import { GONE_MS, RISE_MS } from './Letter';
import { mouth } from './lay';
import { neverMet, noteSeen, SEEN_KEY } from './seen';
import { WelcomeRow } from './WelcomeRow';
import * as words from './words';

const CALM = '(prefers-reduced-motion: reduce)';
let store: Store | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  forgetFigures();
  window.location.hash = '';
});

afterEach(() => {
  cleanup();
  store?.destroy();
  store = undefined;
  unstubMedia();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const run = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
async function visit(set: SampleSetName = 'hosted', wide = false) {
  const made = createSampleStore({ set, audio: createSampleAudio() });
  store = made.store;
  const page = render(
    <OnAirProvider store={made.store}>
      <button type="button" className="stkey">
        A station
      </button>
      <WelcomeRow />
      <Welcome wide={wide} />
    </OnAirProvider>,
  );
  await run(0);
  return { ...page, store: made.store };
}
const letter = () => screen.queryByRole('region', { name: words.NAME });
const sheet = () => document.querySelector('.welcome-sheet') as HTMLElement;
const button = () => screen.getByRole('button', { name: words.CLOSE });
const go = async (hash: string) => {
  window.location.hash = hash;
  await act(async () => void window.dispatchEvent(new HashChangeEvent('hashchange')));
};

describe('who gets the letter', () => {
  it('is somebody new on the public site, once the deck has been there for a moment', async () => {
    await visit();
    await run(AFTER_MS - 50);
    expect(letter()).toBeNull();
    await run(60);
    expect(letter()).toBeInTheDocument();
    expect(sheet()).toHaveAttribute('data-at', 'here');
  });

  it("is nobody on the Mac's page or behind the lock", async () => {
    for (const set of ['house', 'stopped', 'locked'] as const) {
      await visit(set);
      await run(AFTER_MS * 2);
      expect(letter()).toBeNull();
      cleanup();
    }
  });

  it.each([SEEN_KEY, LAST_KEY, PLAYED_KEY])('is nobody whose device has kept %s', async (key) => {
    localStorage.setItem(key, 'x');
    await visit();
    await run(AFTER_MS * 2);
    expect(letter()).toBeNull();
  });

  it('is nobody whose browser keeps nothing: they would be greeted every time', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('no', 'QuotaExceededError');
    });
    expect(neverMet()).toBe(false);
    await visit();
    await run(AFTER_MS * 2);
    expect(letter()).toBeNull();
  });

  it('is nobody on another screen: it waits for the deck', async () => {
    window.location.hash = '#/guide';
    await visit();
    await run(AFTER_MS * 3);
    expect(letter()).toBeNull();
    await go('#/');
    await run(AFTER_MS + 10);
    expect(letter()).toBeInTheDocument();
  });

  it('is nobody who pressed a station before it came', async () => {
    const { store } = await visit();
    await act(async () => void store.getSnapshot().actions.play(2));
    await run(AFTER_MS * 2);
    expect(letter()).toBeNull();
  });
});

describe('what is kept', () => {
  it('is nothing on the first paint, and the day once it is put away', async () => {
    vi.setSystemTime(new Date(2026, 11, 30, 23, 30));
    await visit();
    await run(AFTER_MS + 10);
    expect(localStorage.getItem(SEEN_KEY)).toBeNull();
    expect(Object.keys(localStorage)).toEqual(['figures-due']);
    fireEvent.click(button());
    expect(localStorage.getItem(SEEN_KEY)).toBe('2026-12-30');
    expect(neverMet()).toBe(false);
  });

  it('is the day of a station pressed with the letter there, which stays', async () => {
    const { store } = await visit();
    await run(AFTER_MS + 10);
    await act(async () => void store.getSnapshot().actions.play(2));
    await run(100);
    expect(localStorage.getItem(SEEN_KEY)).not.toBeNull();
    expect(letter()).toBeInTheDocument();
  });

  it("books the little figures' next visit, as far off as after any", async () => {
    await visit();
    await run(AFTER_MS + 10);
    const off = (due() ?? 0) - Date.now();
    expect(off).toBeGreaterThan(NEXT_MS[0] - 1000);
    expect(off).toBeLessThanOrEqual(NEXT_MS[1]);
  });

  it('does not throw where a line cannot be written', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    expect(() => noteSeen()).not.toThrow();
  });
});

describe('how it goes', () => {
  const pull = (...downBy: number[]) => {
    const at = { pointerId: 1, button: 0, bubbles: true };
    const title = screen.getByRole('heading', { name: words.HEAD });
    fireEvent.pointerDown(title, { ...at, clientY: 500 });
    for (const by of downBy)
      fireEvent.pointerMove(sheet(), { ...at, buttons: 1, clientY: 500 + by });
    return () => fireEvent.pointerUp(sheet(), { ...at, clientY: 500 + (downBy.at(-1) ?? 0) });
  };
  beforeEach(async () => {
    await visit();
    await run(AFTER_MS + RISE_MS + 20);
  });

  it('by its button: down first and then off the page, and the focus goes to the stations', async () => {
    button().focus();
    fireEvent.click(button());
    expect(sheet()).toHaveAttribute('data-at', 'out');
    expect(document.querySelector('.stkey')).toHaveFocus();
    await run(GONE_MS + 10);
    expect(letter()).toBeNull();
  });

  it('by Escape', async () => {
    fireEvent.keyDown(window, { key: 'Escape' });
    await run(GONE_MS + 10);
    expect(letter()).toBeNull();
  });

  it('by a finger that pulls it down far enough', async () => {
    const letGo = pull(10, 60, 130);
    expect(sheet().style.transform).toBe('translateY(120px)');
    letGo();
    expect(sheet().style.transform).toBe('');
    await run(GONE_MS + 10);
    expect(letter()).toBeNull();
    expect(localStorage.getItem(SEEN_KEY)).not.toBeNull();
  });

  it('and not by one that lets go early: it springs back, and nothing is pressed', async () => {
    pull(10, 25)(); // not far, and too little for a throw
    expect(sheet()).toHaveAttribute('data-back');
    expect(sheet()).toHaveAttribute('data-at', 'here');
    fireEvent.click(button(), { detail: 1 }); // the click that ends the pull
    await run(GONE_MS + 10);
    expect(letter()).toBeInTheDocument();
    fireEvent.click(button());
    await run(GONE_MS + 10);
    expect(letter()).toBeNull();
  });

  it('and not by a mouse that was let go beside it: it does not follow one with no button down', async () => {
    const [on, off] = [
      { pointerId: 1, button: 0, buttons: 1 },
      { pointerId: 1, button: -1, buttons: 0 },
    ];
    const title = screen.getByRole('heading', { name: words.HEAD });
    fireEvent.pointerDown(title, { ...on, clientY: 500 });
    // Its release was never seen here. Back over the paper, far below:
    for (const clientY of [600, 700]) fireEvent.pointerMove(sheet(), { ...off, clientY });
    expect(sheet().style.transform).toBe('');
    fireEvent.pointerUp(sheet(), { ...off, clientY: 700 });
    expect(sheet()).toHaveAttribute('data-at', 'here');
    // And the next pull works.
    pull(10, 60, 130)();
    expect(sheet()).toHaveAttribute('data-at', 'out');
  });

  it('by a key on its button too, right after a pull that was let go', async () => {
    pull(10, 25)();
    fireEvent.click(button(), { detail: 0 });
    expect(sheet()).toHaveAttribute('data-at', 'out');
  });

  it('never comes again by itself, and comes again from More', async () => {
    fireEvent.click(button());
    await run(GONE_MS + 10);
    await go('#/more');
    await go('#/');
    await run(AFTER_MS * 3);
    expect(letter()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^What is this\?/ }));
    await run(AFTER_MS + 50);
    expect(letter()).toBeInTheDocument();
  });

  it('cannot be used from another screen, and Escape there is not for it', async () => {
    await go('#/last10');
    expect(document.querySelector('.welcome')).toHaveAttribute('inert');
    fireEvent.keyDown(window, { key: 'Escape' });
    await go('#/');
    expect(document.querySelector('.welcome')).not.toHaveAttribute('inert');
    expect(letter()).toBeInTheDocument();
  });
});

describe('the creature', () => {
  const written = () => document.querySelector('.welcome-words')?.hasAttribute('data-written');

  it('crosses out the polite words, writes the true ones and takes about five seconds', async () => {
    await visit();
    await run(AFTER_MS + 10);
    expect(written()).toBe(false);
    await act(() => import('./act'));
    await run(RISE_MS + 50);
    expect(document.querySelector('.welcome .fig')).not.toBeNull();
    let took = 0;
    while (!written() && took < 10_000) {
      await run(100);
      took += 100;
    }
    expect(document.querySelector('.welcome-wrong')).toHaveAttribute('data-crossed');
    const right = [...document.querySelectorAll('.welcome-right > span')];
    expect(right.every((word) => word.hasAttribute('data-on'))).toBe(true);
    expect(took).toBeGreaterThan(2500);
    expect(took).toBeLessThan(6000);
  });

  it('stands still under reduce motion: all is there at once, and gone at once', async () => {
    stubMedia({ [CALM]: true });
    await visit();
    await act(() => import('./act'));
    await run(20);
    expect(written()).toBe(true);
    expect(document.querySelectorAll('.welcome .fig')).toHaveLength(1);
    expect(screen.getByRole('img', { name: words.STILL })).toBeInTheDocument();
    fireEvent.click(button());
    await run(1);
    expect(letter()).toBeNull();
  });

  it('stays away when the little figures are switched off, and the words are right without it', async () => {
    localStorage.setItem(FIGURES_KEY, 'off');
    forgetFigures();
    await visit();
    await run(AFTER_MS + RISE_MS + 50);
    expect(written()).toBe(true);
    expect(document.querySelector('.welcome-stage')).toBeNull();
  });

  it('stays away when its words are out of sight, on a page zoomed far in', async () => {
    const spy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      // The last red word ends under the edge of what shows of the letter.
      return new DOMRect(0, 0, 195, this.matches('.welcome-right > span:last-child') ? 200 : 100);
    });
    await visit();
    for (const part of ['shell-tray', 'shell-strip'])
      document
        .querySelector('.stkey')
        ?.after(Object.assign(document.createElement('div'), { className: part }));
    await run(AFTER_MS + 10);
    await act(() => import('./act'));
    await run(RISE_MS + 50);
    expect(written()).toBe(true);
    expect(document.querySelector('.welcome-stage')).toBeNull();
    // And the links scroll with the words, so that the button is always in sight.
    const foot = document.querySelector('.welcome-foot');
    expect(foot?.querySelectorAll('a')).toHaveLength(0);
    expect(foot).toContainElement(button());
    expect(document.querySelectorAll('.welcome-words a')).toHaveLength(2);
    spy.mockRestore();
  });

  it('is over at once when another screen comes over the letter', async () => {
    await visit();
    await act(() => import('./act'));
    await run(AFTER_MS + 10);
    await run(RISE_MS + 900);
    expect(written()).toBe(false);
    await go('#/last10');
    expect(written()).toBe(true);
  });
});

describe('the words', () => {
  it('count the stations and never have the number typed', () => {
    expect(words.plainly(17)).toMatch(/^Seventeen live stations\./);
    expect(words.plainly(21)).toMatch(/^Twenty-one live stations\./);
    expect(words.plainly(40)).toMatch(/^40 live stations\./);
  });

  // The number in it is held to the lineup by tests/test_stations.py.
  it("are the page's description too", () => {
    const page = readFileSync('index.html', 'utf8');
    const said = [...page.matchAll(/(?:name|property)="(?:og:)?description" content="([^"]+)"/g)];
    const rest = (line = '') => line.replace(/^\S+ /, '');
    const line = rest(words.plainly(18));
    expect(said.map(([, text]) => rest(text))).toEqual([line, line]);
  });

  it('let a search engine quote the plain sentence and none of the jabs', async () => {
    await visit();
    await run(AFTER_MS + 10);
    const quoted = letter()?.cloneNode(true) as HTMLElement;
    for (const el of quoted.querySelectorAll('[data-nosnippet]')) {
      expect(['DIV', 'SPAN', 'SECTION']).toContain(el.tagName); // where a search engine heeds it
      el.remove();
    }
    expect(quoted.textContent?.trim()).toMatch(/^\S+ live stations\. Touch one\./);
    expect(quoted.textContent).not.toMatch(/front door|solution/);
  });

  it('lead somewhere: to their own page once it is built, and to More until then', async () => {
    await visit();
    await run(AFTER_MS + 10);
    for (const [page, name] of Object.entries(words.LINKS)) {
      const built = (SCREEN_NAMES as readonly string[]).includes(page);
      const to = built ? `#/${page}` : '#/more';
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', to);
    }
  });
});

describe('where it comes out', () => {
  const box = (name: string, x: number, y: number, width: number, height: number) => {
    const el = document.createElement('div');
    el.className = name;
    el.getBoundingClientRect = () => new DOMRect(x, y, width, height);
    return el;
  };
  const room = (...parts: HTMLElement[]) => {
    const at = document.createElement('div');
    at.append(...parts);
    return at;
  };

  it('is the top of the strip on a phone, and it goes up with it', () => {
    const [tray, strip] = [
      box('shell-tray', 12, 80, 366, 620),
      box('shell-strip', 12, 720, 366, 40),
    ];
    const at = mouth(room(tray, strip), 'upright', false);
    expect(at).toMatchObject({ left: 17, width: 356 });
    expect((at?.top ?? 0) + (at?.height ?? 0)).toBe(722);
    strip.getBoundingClientRect = () => new DOMRect(12, 600, 366, 160);
    const up = mouth(room(tray, strip), 'upright', true);
    expect((up?.top ?? 0) + (up?.height ?? 0)).toBe(602);
  });

  it('is the foot of the column in a wide window, and it never fills it', () => {
    const at = mouth(room(box('shell-side', 880, 16, 380, 780)), 'wide', false);
    expect(at).toMatchObject({ left: 880, width: 380 });
    expect((at?.top ?? 0) + (at?.height ?? 0)).toBe(796);
    expect(at?.most).toBeLessThan(780);
  });

  it('is over the strip on a phone on its side until a station plays, and then under it', () => {
    const parts = () =>
      room(box('shell-strip', 510, 8, 320, 130), box('shell-side', 510, 150, 320, 230));
    const [before, after] = [false, true].map((live) => mouth(parts(), 'side', live)?.most ?? 0);
    expect(before).toBeGreaterThan(330);
    expect(after).toBeLessThan(260);
  });

  it('is nowhere without the deck', () => {
    expect(mouth(room(), 'upright', false)).toBeNull();
    expect(mouth(room(), 'wide', false)).toBeNull();
  });
});
