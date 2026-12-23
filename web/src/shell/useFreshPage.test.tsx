import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSampleStore, OnAirProvider, type SampleSetName, sampleSet } from '../api';
import { changing } from '../api/changing';
import { createClient } from '../api/client';
import { takeReload } from '../api/reload';
import { nativeShare } from '../api/share';
import {
  ANSWER_MS,
  ASK_EVERY_MS,
  buildOf,
  HELD_MS,
  TOUCH_MS,
  TRIED_KEY,
  useFreshPage,
} from './useFreshPage';

const html = (script: string, style = 'index-a.css') =>
  `<!doctype html><html><head><script type="module" crossorigin src="./assets/${script}"></script>` +
  `<link rel="stylesheet" crossorigin href="./assets/${style}"></head><body></body></html>`;
const parse = (text: string) => new DOMParser().parseFromString(text, 'text/html');

const OWN = buildOf(parse(html('index-old.js')));
const NEW = html('index-new.js');
const page = (body: string, status = 200, type = 'text/html; charset=utf-8') =>
  Promise.resolve(new Response(body, { status, headers: { 'content-type': type } }));

const asked = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
const reload = vi.fn();
let hidden = false;

function Page() {
  useFreshPage({ own: OWN, reload });
  return null;
}

/** The page on a sample set, with its store and pretend speaker. */
function open(set: SampleSetName = 'hosted') {
  const sample = createSampleStore({ set });
  const view = render(
    <OnAirProvider store={sample.store}>
      <Page />
    </OnAirProvider>,
  );
  return { ...sample, view };
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const see = async (visible: boolean) => {
  hidden = !visible;
  document.dispatchEvent(new Event('visibilitychange'));
  await wait(0);
};
/** Away, and back a while later. */
const comeBack = async (after = ASK_EVERY_MS) => {
  await see(false);
  await wait(after);
  await see(true);
};

beforeEach(() => {
  vi.useFakeTimers();
  hidden = false;
  asked.mockReset().mockImplementation(() => page(NEW));
  reload.mockReset();
  vi.stubGlobal('fetch', asked);
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
  window.sessionStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('the build a page is', () => {
  it('is the names of its own script and style files', () => {
    expect(buildOf(parse(html('index-1.js', 'index-2.css')))).toBe('index-1.js index-2.css');
  });

  it('is nothing for a page that names no built script', () => {
    expect(buildOf(parse('<script type="module" src="/src/main.tsx"></script>'))).toBeNull();
    expect(buildOf(parse('<p>Sign in to this network</p>'))).toBeNull();
  });
});

describe('coming back to a page left open', () => {
  it('loads the newer build, asking past the cache', async () => {
    window.location.hash = '#/more';
    open();
    await comeBack();
    expect(asked).toHaveBeenCalledExactlyOnceWith(
      window.location.pathname,
      expect.objectContaining({ cache: 'no-store' }),
    );
    expect(reload).toHaveBeenCalledOnce();
    expect(window.location.hash).toBe('#/more'); // a reload keeps the address
  });

  it('counts a new style sheet as a new build', async () => {
    asked.mockImplementation(() => page(html('index-old.js', 'index-b.css')));
    open();
    await comeBack();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('leaves the same build alone', async () => {
    asked.mockImplementation(() => page(html('index-old.js')));
    open();
    await comeBack();
    expect(reload).not.toHaveBeenCalled();
  });

  it('is also a return from the back and forward cache', async () => {
    open();
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false }));
    await wait(0);
    expect(asked).not.toHaveBeenCalled();
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    await wait(0);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('asks nothing while hidden, and not again within a few minutes', async () => {
    asked.mockImplementation(() => page(html('index-old.js')));
    open();
    await see(false);
    await wait(10 * ASK_EVERY_MS);
    expect(asked).not.toHaveBeenCalled();
    await see(true);
    await comeBack(ASK_EVERY_MS - 1000);
    expect(asked).toHaveBeenCalledOnce();
    await comeBack(1000);
    expect(asked).toHaveBeenCalledTimes(2);
  });
});

describe('never with sound', () => {
  it('waits while this phone plays', async () => {
    const { store } = open();
    await act(() => store.getSnapshot().actions.play(1));
    expect(store.getSnapshot().phone.status).toBe('playing');
    await comeBack(2 * HELD_MS);
    expect(asked).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it('waits while a stream loads or is being got back', async () => {
    const { store, audio } = open();
    await act(() => store.getSnapshot().actions.play(1));
    await act(async () => audio.emit('error'));
    expect(store.getSnapshot().phone.status).toBe('loading');
    await comeBack(0);
    expect(reload).not.toHaveBeenCalled();
  });

  it('leaves a paused station on the lock screen for an hour', async () => {
    const { store } = open();
    await act(() => store.getSnapshot().actions.play(1));
    act(() => store.getSnapshot().actions.pausePhone());
    await comeBack(HELD_MS - 60_000);
    expect(reload).not.toHaveBeenCalled();
    await comeBack(60_000);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('does not load over sound that started while it asked', async () => {
    const { store } = open();
    let answer: (r: Response) => void = () => {};
    asked.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await comeBack();
    await act(() => store.getSnapshot().actions.play(1));
    await act(async () => answer(await page(NEW)));
    await wait(0);
    expect(reload).not.toHaveBeenCalled();
  });

  it('tries again at the next return once the sound has stopped', async () => {
    const { store } = open();
    await act(() => store.getSnapshot().actions.play(1));
    await comeBack();
    act(() => store.getSnapshot().actions.stopPhone());
    await wait(0);
    expect(reload).not.toHaveBeenCalled(); // not out of the blue
    await comeBack(0);
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe('never in the middle of something', () => {
  const add = (markup: string) => {
    document.body.insertAdjacentHTML('beforeend', markup);
    return document.body.lastElementChild as HTMLElement;
  };

  it.each([
    ['a sheet', '<div role="dialog"></div>'],
    ['the copy box', '<dialog open></dialog>'],
    ['a key at work', '<button aria-busy="true"></button>'],
  ])('not over %s', async (_, markup) => {
    open();
    const there = add(markup);
    await comeBack();
    expect(reload).not.toHaveBeenCalled();
    there.remove();
    await comeBack();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('not over words typed, a password too; an empty or read-only field is nothing', async () => {
    open();
    add('<input readonly value="On Air">');
    const field = add('<input type="password">') as HTMLInputElement;
    field.focus(); // the lock screen focuses its own field
    field.value = 'secr';
    await comeBack();
    expect(reload).not.toHaveBeenCalled();
    field.value = '';
    await comeBack();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('not while a request that changes something is in flight', async () => {
    open();
    let done: (r: Response) => void = () => {};
    const client = createClient({ fetch: () => new Promise((resolve) => (done = resolve)) });
    const saving = client.save({ station: 'A', title: 'B' });
    expect(changing()).toBe(true);
    await comeBack(1000);
    expect(reload).not.toHaveBeenCalled();
    done(new Response('{"ok":true}'));
    await saving;
    expect(changing()).toBe(false);
  });

  it('counts no read, so a slow poll holds nothing up', () => {
    const client = createClient({ fetch: () => new Promise(() => {}) });
    void client.guide();
    expect(changing()).toBe(false);
  });

  it('not while the share sheet is up', async () => {
    let close: () => void = () => {};
    const nav = { share: () => new Promise<void>((resolve) => (close = resolve)) };
    const sharing = nativeShare({ title: 'A' }, nav as unknown as Navigator, true);
    expect(changing()).toBe(true);
    close();
    await sharing;
    expect(changing()).toBe(false);
  });

  it('not for someone who has already touched the page', async () => {
    open();
    let answer: (r: Response) => void = () => {};
    asked.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await comeBack();
    window.dispatchEvent(new Event('pointerdown'));
    await act(async () => answer(await page(NEW)));
    await wait(0);
    expect(reload).not.toHaveBeenCalled();
  });

  it('not in the first moments after a touch', async () => {
    open();
    await see(false);
    await wait(ASK_EVERY_MS);
    window.dispatchEvent(new Event('keydown'));
    await wait(TOUCH_MS - 1000);
    await see(true);
    expect(reload).not.toHaveBeenCalled();
    await comeBack(1000);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('not while offline', async () => {
    open();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await comeBack();
    expect(asked).not.toHaveBeenCalled();
  });
});

describe('never in a loop', () => {
  it('loads for one build once, even when the page comes back old', async () => {
    const first = open();
    await comeBack();
    expect(reload).toHaveBeenCalledOnce();
    first.view.unmount();
    open(); // the reload brought the old page again
    await comeBack();
    await comeBack();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('still loads a build newer than the one it gave up on', async () => {
    open();
    await comeBack();
    asked.mockImplementation(() => page(html('index-newer.js')));
    await comeBack();
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it.each(['getItem', 'setItem'] as const)(
    'does nothing when storage refuses %s',
    async (method) => {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException('no', 'SecurityError');
      });
      open();
      await comeBack();
      expect(reload).not.toHaveBeenCalled();
    },
  );

  it('does nothing over a note it cannot read', async () => {
    window.sessionStorage.setItem(TRIED_KEY, 'not json');
    open();
    await comeBack();
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('any failure', () => {
  it.each([
    ['offline', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['not found', () => page(NEW, 404)],
    ['a damaged build', () => page(NEW, 503)],
    ['not a page', () => page(NEW, 200, 'application/json')],
    ['another page', () => page('<p>Sign in</p>')],
  ])('%s: nothing happens', async (_, answer) => {
    asked.mockImplementation(answer);
    open();
    await comeBack();
    expect(reload).not.toHaveBeenCalled();
    expect(document.body.textContent).toBe('');
  });

  it('gives up on an answer that is too slow', async () => {
    asked.mockImplementation(
      (_, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    open();
    await comeBack();
    await wait(ANSWER_MS);
    expect(reload).not.toHaveBeenCalled();
    asked.mockImplementation(() => page(NEW));
    await comeBack();
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe('the page it loads', () => {
  it('is told that the load was its own, so that it starts no sound (#297)', async () => {
    open();
    await comeBack();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(takeReload()).toBe(true);
    expect(takeReload()).toBe(false);
  });
});

describe('a station waiting for its first tap (#297)', () => {
  it('does not keep a newer version from loading', async () => {
    const { store } = open();
    const slot = store.getSnapshot().stations[0]?.slot ?? 0;
    await act(() => store.getSnapshot().actions.play(slot));
    act(() => store.getSnapshot().actions.pausePhone());
    await comeBack();
    expect(reload).not.toHaveBeenCalled();
    cleanup();
    const sample = sampleSet('hosted');
    sample.phone = { slot, status: 'paused', ready: true };
    const waiting = createSampleStore({ set: sample });
    render(
      <OnAirProvider store={waiting.store}>
        <Page />
      </OnAirProvider>,
    );
    await comeBack();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
