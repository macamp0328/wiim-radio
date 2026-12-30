import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createClient,
  createSampleAudio,
  createSampleServer,
  createSampleStore,
  createStore,
  type Fetch,
  OnAirProvider,
  SAMPLE_SET_NAMES,
  type SampleSet,
  type SampleSetName,
  type Store,
  sampleSet,
} from '../../api';
import { readCss } from '../../theme/readCss';
import Status, { STATUS_EVERY_MS } from './index';
import { ARM_MS, BOUNCE_MS } from './useBringUpToDate';
import { DOING, titleFirst } from './words';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** Let the answers that are waiting arrive, and `ms` go by. */
const pass = (ms = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

async function show(set: SampleSetName | SampleSet = 'house') {
  const s = createSampleStore({ set });
  const view = render(
    <OnAirProvider store={s.store}>
      <Status />
    </OnAirProvider>,
  );
  await pass();
  return { ...s, ...view };
}

async function showStore(store: Store) {
  render(
    <OnAirProvider store={store}>
      <Status />
    </OnAirProvider>,
  );
  await pass();
}

/** A sample house whose answers to some requests are the test's own. */
function storeWith(
  set: SampleSet,
  answer: (path: string, method: string) => Promise<Response> | null,
) {
  const server = createSampleServer({ set });
  const fetch: Fetch = (input, init) =>
    answer(input, init?.method ?? 'GET') ?? server.fetch(input, init);
  return createStore({
    client: createClient({ fetch }),
    audio: createSampleAudio(),
    storage: null,
    poll: false,
  });
}

const posts = (calls: string[]) => calls.filter((c) => !c.startsWith('GET '));
const reads = (calls: string[]) => calls.filter((c) => c === 'GET /api/status');

const fixKey = () => screen.getByRole('button', { name: /bring up to date|tap again|writing/i });
const armedName = 'Tap again to write 12 presets to Kitchen';
const tap = async (element: Element) => {
  fireEvent.pointerDown(element);
  fireEvent.click(element);
  await pass();
};
const kitchenIp = () => sampleSet('needs-look').now.devices?.[1]?.ip ?? '';

const panel = (name: string) => screen.getByRole('region', { name });
const streamer = (name: string) =>
  within(screen.getByRole('heading', { level: 4, name }).closest('li') as HTMLElement);
const row = (name: string) => screen.getByRole('button', { name: new RegExp(name) });

/** Two streamers behind, so there are two keys. */
function twoBehind(): SampleSet {
  const set = sampleSet('needs-look');
  const bedroom = set.now.devices?.[2];
  if (!bedroom?.firmware) throw new Error('sample house is missing streamers');
  bedroom.firmware = { ...bedroom.firmware, problems: [] };
  bedroom.presets = { behind: 1, of: 12, lines: ['Preset 1 is empty'], checked: set.now.now };
  return set;
}

describe('the order of the screen', () => {
  it('is streamers, station feeds, version, then YouTube Music', async () => {
    await show();
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Streamers',
      'Station feeds',
      'Version',
      'YouTube Music',
    ]);
    expect(screen.getByText(/^As of .* every 30 s$/)).toBeInTheDocument();
  });
});

describe('station feeds', () => {
  it('lists every station in lineup order, however many there are', async () => {
    const { server } = await show('padded');
    const names = server.state.status.feeds.map((f) => f.name);
    expect(names.length).toBe(18);
    const rows = within(panel('Station feeds')).getAllByRole('button');
    expect(rows.map((r) => r.querySelector('.status-feed-name')?.textContent)).toEqual(names);
    expect(within(panel('Station feeds')).getByText('18 of 18 answering')).toBeInTheDocument();
  });

  it('keeps the row that was opened when stations change places (#257)', async () => {
    const { server, store } = await show();
    await tap(row('KEXP'));
    const { feeds } = server.state.status;
    const [a, b] = [feeds[1], feeds[2]];
    if (!a || !b) throw new Error('no such feeds');
    [a.slot, b.slot] = [b.slot, a.slot];
    feeds.splice(1, 2, b, a);
    await act(() => store.getSnapshot().actions.loadStatus());
    expect(row('KEXP')).toHaveAttribute('aria-expanded', 'true');
    expect(row('WFMU')).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens a row for its details, keeps it open as data comes, and closes it again', async () => {
    const { server } = await show();
    const kexp = row('KEXP');
    expect(kexp).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/^Source:/)).toBeNull();

    await tap(kexp);
    expect(kexp).toHaveAttribute('aria-expanded', 'true');
    const details = document.getElementById(
      kexp.getAttribute('aria-controls') ?? '',
    ) as HTMLElement;
    expect(within(details).getByText("Source: The station's own feed")).toBeInTheDocument();
    expect(within(details).getByText(/^Says: Aquemini, OutKast \(.*ago\)$/)).toBeInTheDocument();
    expect(within(details).getByText(/^The feed gives no song lengths/)).toBeInTheDocument();
    expect(
      within(details).getByText(/^Programme schedule: The station's weekly time slots\. 20 shows/),
    ).toBeInTheDocument();

    await pass(STATUS_EVERY_MS);
    expect(reads(server.calls).length).toBeGreaterThan(1);
    expect(row('KEXP')).toHaveAttribute('aria-expanded', 'true');
    await tap(row('KEXP'));
    expect(row('KEXP')).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText(/^Source:/)).toBeNull();
  });

  it('says a feed is down, how long, and what went wrong', async () => {
    await show('down');
    expect(within(panel('Station feeds')).getByText('15 of 17 answering')).toBeInTheDocument();
    const wncu = row('WNCU');
    expect(wncu).toHaveTextContent('Not answering');
    expect(wncu).toHaveTextContent('15 min');
    await tap(wncu);
    expect(screen.getByText(/^Failing since .*Connection refused$/)).toBeInTheDocument();
  });

  it('says plainly that a source refuses, though its key says the programme (#539)', async () => {
    await show('down');
    const kxlu = row('KXLU');
    expect(kxlu).toHaveTextContent('Not answering');
    await tap(kxlu);
    expect(
      screen.getByText(/^Failing since .*spinitron\.com refused us \(429\)/),
    ).toBeInTheDocument();
  });

  it('says a stale feed still shows its last answer', async () => {
    await show('stale');
    expect(within(panel('Station feeds')).getByText('15 of 17 answering')).toBeInTheDocument();
    await tap(row('WXPN'));
    expect(
      screen.getByText('Its key still shows the last good answer, greyed out.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/^Last said: Hudson Freeman .*, World Cafe \(.*\)$/),
    ).toBeInTheDocument();
  });
});

describe('what a feed said, title first', () => {
  const on = (title: string, artist: string, note?: string) => ({ title, artist, note });
  it.each([
    ['OutKast / Aquemini', undefined, 'Aquemini, OutKast'],
    ['OutKast / Aquemini', on('Another one', 'Someone'), 'Aquemini, OutKast'],
    // The store knows where the artist ends, whatever the names hold.
    ['A / B / C', on('C', 'A / B'), 'C, A / B'],
    ['A / B / C', on('B / C', 'A'), 'B / C, A'],
    // A programme's or a note's name is one thing.
    ['News / Talk', on('News / Talk', ''), 'News / Talk'],
    ['Off air / back at 6', on('', '', 'Off air / back at 6'), 'Off air / back at 6'],
    ['Here & Now', undefined, 'Here & Now'],
    ['', undefined, ''],
  ])('%s', (said, station, want) => {
    expect(titleFirst(said, station)).toBe(want);
  });
});

describe('streamers', () => {
  it('says who leads, who follows, what they play and at what volume', async () => {
    await show();
    expect(screen.getByText('3 of 3 on')).toBeInTheDocument();
    expect(
      streamer('Living room').getByText('Leads the house \u00b7 playing The Current'),
    ).toBeInTheDocument();
    expect(
      streamer('Kitchen').getByText('Following the leader \u00b7 playing The Current'),
    ).toBeInTheDocument();
    expect(
      streamer('Kitchen').getByText('Volume 40 \u00b7 Firmware 4.6.000002'),
    ).toBeInTheDocument();
  });

  it('says a Mini that is off quietly, as a normal thing', async () => {
    await show('mini-off');
    expect(screen.getByText('2 of 3 on')).toBeInTheDocument();
    const bedroom = streamer('Bedroom');
    expect(bedroom.getByText('Off, or not answering')).toBeInTheDocument();
    expect(bedroom.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/did not answer|Errno/)).toBeNull();
  });

  it('does not say what a streamer in some other group is doing', async () => {
    const set = sampleSet('house');
    const kitchen = set.now.devices?.[1];
    if (!kitchen) throw new Error('sample house is missing streamers');
    kitchen.synced = false;
    await show(set);
    expect(streamer('Kitchen').getByText('In another group')).toBeInTheDocument();
    expect(streamer('Kitchen').queryByText(/playing|stopped/)).toBeNull();
    cleanup();

    kitchen.grouped = false;
    await show(set);
    expect(streamer('Kitchen').getByText('On its own \u00b7 stopped')).toBeInTheDocument();
  });

  it('says a changed firmware plainly and offers no key that clears it', async () => {
    const set = sampleSet('needs-look');
    const held = set.now.devices?.[2];
    if (!held) throw new Error('sample house is missing streamers');
    // Behind as well: still nothing may be written to it.
    held.presets = { behind: 3, of: 12, lines: ['Preset 2 is empty'], checked: set.now.now };
    await show(set);
    const bedroom = streamer('Bedroom');
    expect(bedroom.getByText(/Presets will not be written to it until/)).toBeInTheDocument();
    expect(
      bedroom.getByText('Slot 3: holds KEXP 90.3 Seattle, but not the way this code writes it'),
    ).toBeInTheDocument();
    expect(bedroom.getByText('3 of 12 presets are behind the lineup.')).toBeInTheDocument();
    expect(bedroom.queryByRole('button')).toBeNull();
  });

  it('points out a firmware change that is harmless for a week', async () => {
    const set = sampleSet('house');
    const kitchen = set.now.devices?.[1];
    if (!kitchen) throw new Error('sample house is missing streamers');
    const today = new Date().toISOString().slice(0, 10);
    kitchen.firmware = { now: '4.6.3', was: '4.6.2', since: today, problems: [] };
    await show(set);
    expect(
      streamer('Kitchen').getByText(/^Firmware changed on .*presets are safe to write\.$/),
    ).toBeInTheDocument();
  });

  it('has a word for every state the dashboard counts as in use', () => {
    // house/dashboard.py: BUSY = ("play", "load", "loading")
    for (const state of ['play', 'load', 'loading', 'pause']) expect(DOING[state]).toBeTruthy();
    expect(DOING.stop).toBeUndefined();
  });
});

describe('Bring up to date', () => {
  it('writes on the second tap only, and that is the one thing it sends', async () => {
    const { server } = await show('needs-look');
    expect(screen.getByText('2 of 12 presets are behind the lineup.')).toBeInTheDocument();
    expect(fixKey()).toHaveAccessibleName('Bring up to date');

    await tap(fixKey());
    expect(fixKey()).toHaveAccessibleName(armedName);
    expect(
      screen.getByText('Its presets as they are now are saved on the Mac first.'),
    ).toBeInTheDocument();
    expect(posts(server.calls)).toEqual([]);

    await pass(BOUNCE_MS);
    await tap(fixKey());
    expect(posts(server.calls)).toEqual(['POST /api/presets/apply']);
    expect(screen.getByText(/Done: 2 presets put right\./)).toHaveTextContent(
      'The old ones are saved on the Mac as presets-sample.json.',
    );
    expect(screen.queryByText(/behind the lineup/)).toBeNull();
    expect(screen.getByText(/Done: 2 presets put right\./).closest('[aria-live]')).not.toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('button', { name: /bring up to date|tap again/i })).toBeNull();
  });

  it('writes to the streamer whose key was tapped', async () => {
    const bodies: string[] = [];
    const server = createSampleServer({ set: twoBehind() });
    const fetch: Fetch = (input, init) => {
      if (typeof init?.body === 'string') bodies.push(init.body);
      return server.fetch(input, init);
    };
    await showStore(
      createStore({
        client: createClient({ fetch }),
        audio: createSampleAudio(),
        storage: null,
        poll: false,
      }),
    );
    const second = () => streamer('Bedroom').getByRole('button');
    await tap(second());
    await pass(BOUNCE_MS);
    await tap(second());
    expect(bodies).toEqual([JSON.stringify({ ip: twoBehind().now.devices?.[2]?.ip })]);
  });

  it('is busy while it writes, and takes no other tap', async () => {
    let finish: (() => void) | undefined;
    const store = storeWith(twoBehind(), (path) =>
      path === '/api/presets/apply'
        ? new Promise((resolve) => {
            finish = () => resolve(new Response('{"ok":true,"written":0,"backup":""}'));
          })
        : null,
    );
    await showStore(store);
    const first = () => streamer('Kitchen').getByRole('button');
    await tap(first());
    await pass(BOUNCE_MS);
    await tap(first());
    expect(first()).toHaveAccessibleName('Writing presets to Kitchen...');
    expect(first()).toBeDisabled();
    expect(streamer('Bedroom').getByRole('button')).toBeDisabled();
    await act(async () => finish?.());
    await pass();
    expect(screen.getByText('It was already up to date.')).toBeInTheDocument();
    expect(streamer('Bedroom').getByRole('button')).toBeEnabled();
  });

  it.each<[string, () => void | Promise<void>]>([
    ['time passes', () => pass(ARM_MS + 1)],
    ['a touch elsewhere', () => void fireEvent.pointerDown(screen.getByText('Station feeds'))],
    ['a click elsewhere', () => void fireEvent.click(row('KEXP'))],
    ['Escape', () => void fireEvent.keyDown(fixKey(), { key: 'Escape' })],
    ['Tab', () => void fireEvent.keyDown(fixKey(), { key: 'Tab' })],
    ['a key pressed elsewhere', () => void fireEvent.keyDown(row('KEXP'), { key: 'Enter' })],
    ['focus leaving the key', () => void fireEvent.blur(fixKey())],
    ['leaving the window', () => void fireEvent.blur(window)],
    [
      'the page being hidden',
      () => {
        vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
        fireEvent(document, new Event('visibilitychange'));
      },
    ],
  ])('is put back by %s, and then needs two taps again', async (_why, happens) => {
    const { server } = await show('needs-look');
    await tap(fixKey());
    expect(fixKey()).toHaveAccessibleName(armedName);
    await act(async () => {
      await happens();
    });
    expect(fixKey()).toHaveAccessibleName('Bring up to date');
    await pass(BOUNCE_MS);
    await tap(fixKey());
    expect(fixKey()).toHaveAccessibleName(armedName);
    expect(posts(server.calls)).toEqual([]);
  });

  it('is put back by another streamer\u2019s key, which arms instead', async () => {
    const { server } = await show(twoBehind());
    await tap(streamer('Kitchen').getByRole('button'));
    await pass(BOUNCE_MS);
    await tap(streamer('Bedroom').getByRole('button'));
    expect(streamer('Kitchen').getByRole('button')).toHaveAccessibleName('Bring up to date');
    expect(streamer('Bedroom').getByRole('button')).toHaveAccessibleName(
      'Tap again to write 12 presets to Bedroom',
    );
    expect(posts(server.calls)).toEqual([]);
  });

  it('is put back when the streamer is no longer behind', async () => {
    const { server, store } = await show('needs-look');
    await tap(fixKey());
    // Somebody else puts it right: the next answer says so.
    await act(async () => {
      await store.getSnapshot().actions.applyPresets(kitchenIp());
    });
    await pass();
    expect(screen.queryByRole('button', { name: /bring up to date|tap again/i })).toBeNull();
    expect(posts(server.calls)).toHaveLength(1); // the other one's
  });

  it('does not take a bouncing finger or a held key for a second tap', async () => {
    const { server } = await show('needs-look');
    await tap(fixKey());
    await pass(BOUNCE_MS - 100);
    await tap(fixKey());
    expect(fixKey()).toHaveAccessibleName(armedName);
    // A repeating Enter is stopped before the browser turns it into a click.
    expect(fireEvent.keyDown(fixKey(), { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(fixKey(), { key: 'Enter' })).toBe(true);
    expect(posts(server.calls)).toEqual([]);
  });

  it('says why nothing was written when the server refuses', async () => {
    const set = sampleSet('needs-look');
    set.now.switching = { slot: 7, name: 'WYEP 91.3' };
    await show(set);
    expect(screen.getByText('Switching the house to WYEP 91.3 now.')).toBeInTheDocument();
    await tap(fixKey());
    await pass(BOUNCE_MS);
    await tap(fixKey());
    expect(
      screen.getByText('Not written. The house is switching station. Try again in a moment.'),
    ).toBeInTheDocument();
  });

  it('does not claim nothing was written when no answer comes', async () => {
    await showStore(
      storeWith(sampleSet('needs-look'), (path) =>
        path === '/api/presets/apply' ? Promise.reject(new TypeError('gone')) : null,
      ),
    );
    await tap(fixKey());
    await pass(BOUNCE_MS);
    await tap(fixKey());
    expect(
      screen.getByText(
        'The dashboard did not answer, so it is not known whether anything was written.',
      ),
    ).toBeInTheDocument();
  });

  it('is at least 44 px tall', () => {
    const css = readCss()['features/status/status.css'];
    expect(css).toMatch(/\.status-apply\.key \{[^}]*min-height: 48px/);
    expect(css).toMatch(/\.status-feed-row \{[^}]*min-height: var\(--tap-min\)/);
  });
});

describe('nothing else on the screen changes anything', () => {
  it.each(SAMPLE_SET_NAMES)('%s: every other key, row and link only reads', async (set) => {
    const { server, store, container } = await show(set);
    const actions = store.getSnapshot().actions;
    const changing = ['play', 'stop', 'save', 'share', 'syncSaved'].map((name) =>
      vi.spyOn(actions, name as 'stop'),
    );
    container.addEventListener('click', (e) => e.preventDefault());
    const others = [...container.querySelectorAll('button, a, input, select, textarea, form')];
    for (const control of others) {
      if (control.hasAttribute('data-apply')) continue;
      expect(['BUTTON', 'A']).toContain(control.tagName);
      await tap(control);
    }
    expect(posts(server.calls)).toEqual([]);
    for (const spy of changing) expect(spy).not.toHaveBeenCalled();
    // The shell's toast is the page's one `status`; a second would be found instead of it.
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('asks the store for the status and the preset write, and nothing else', () => {
    const sources = import.meta.glob(['./*.{ts,tsx}', '!./*.test.tsx', '!./bench.tsx'], {
      query: '?raw',
      import: 'default',
      eager: true,
    }) as Record<string, string>;
    const code = Object.values(sources).join('\n');
    const used = new Set([...code.matchAll(/actions\.(\w+)/g)].map((m) => m[1]));
    expect([...used].sort()).toEqual(['applyPresets', 'loadStatus']);
    expect(code).not.toMatch(/fetch\(|createClient|XMLHttpRequest|sendBeacon|<form/);
  });
});

describe('reading', () => {
  it('asks again every 30 seconds while it is looked at, and stops when it is left', async () => {
    const { server, unmount } = await show();
    const first = reads(server.calls).length;
    await pass(STATUS_EVERY_MS);
    expect(reads(server.calls)).toHaveLength(first + 1);
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    await pass(STATUS_EVERY_MS);
    expect(reads(server.calls)).toHaveLength(first + 1);
    hidden.mockReturnValue(false);
    fireEvent(document, new Event('visibilitychange'));
    await pass();
    expect(reads(server.calls)).toHaveLength(first + 2);
    unmount();
    await pass(STATUS_EVERY_MS * 2);
    expect(reads(server.calls)).toHaveLength(first + 2);
  });

  it('says it is loading, then says so when nothing answers', async () => {
    let fail: (() => void) | undefined;
    await showStore(
      storeWith(sampleSet('house'), (path) =>
        path === '/api/status'
          ? new Promise((_, reject) => {
              fail = () => reject(new TypeError('gone'));
            })
          : null,
      ),
    );
    expect(screen.getByText('Loading')).toHaveAttribute('aria-live', 'polite');
    await act(async () => fail?.());
    await pass();
    expect(
      screen.getByText('Dashboard server not reachable. Is it still running on the Mac?'),
    ).toHaveAttribute('aria-live', 'polite');
  });

  it('keeps what it last read when a later ask fails, and says when that was', async () => {
    let down = false;
    await showStore(
      storeWith(sampleSet('house'), (path) =>
        down && path === '/api/status' ? Promise.reject(new TypeError('gone')) : null,
      ),
    );
    down = true;
    await pass(STATUS_EVERY_MS);
    expect(
      screen.getByText(/^Dashboard server not reachable\. This is what it said at/),
    ).toBeInTheDocument();
    // It is not being read every 30 s now, and the line above has the time.
    expect(screen.queryByText(/^As of/)).toBeNull();
    expect(panel('Station feeds')).toBeInTheDocument();
  });
});

describe('on the public site', () => {
  /** Words that mean the house, the Mac or what only a house has. */
  const HOUSE = /streamer|house|\bMac\b|dashboard|preset|YouTube|onair\.local|HTTPS|saved/i;

  it('shows the station feeds and the version, and nothing of the house', async () => {
    const { server, container } = await show('hosted');
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Station feeds',
      'Version',
    ]);
    expect(reads(server.calls)).toHaveLength(1);
    expect(within(panel('Station feeds')).getByText('17 of 17 answering')).toBeInTheDocument();
    expect(within(panel('Version')).getByText('v31')).toBeInTheDocument();
    expect(within(panel('Version')).queryByText(/Running since|updates/i)).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(container.textContent).not.toMatch(HOUSE);
  });

  it('keeps every station feed free of them when it is opened', async () => {
    const { container } = await show('hosted');
    for (const feed of within(panel('Station feeds')).getAllByRole('button')) {
      await tap(feed);
    }
    expect(container.textContent).toContain('Programme schedule:');
    expect(container.textContent).not.toMatch(HOUSE);
  });

  it('speaks of no dashboard when a station has named nothing', async () => {
    const set = sampleSet('hosted');
    const feed = set.status.feeds.find((f) => f.name === 'KEXP 90.3');
    if (feed) feed.heard = null;
    await show(set);
    await tap(row('KEXP'));
    expect(screen.getByText('Answering, but it has named nothing yet.')).toBeInTheDocument();
  });

  it('says it cannot reach On Air, not that the Mac is asleep', async () => {
    let down = true;
    await showStore(
      storeWith(sampleSet('hosted'), (path) =>
        down && path === '/api/status' ? Promise.reject(new TypeError('offline')) : null,
      ),
    );
    expect(
      screen.getByText('Could not reach On Air. Trying again in a moment.'),
    ).toBeInTheDocument();
    down = false;
    await pass(STATUS_EVERY_MS);
    expect(panel('Station feeds')).toBeInTheDocument();
    down = true;
    await pass(STATUS_EVERY_MS);
    expect(
      screen.getByText(/^Could not reach On Air\. This is what it said at/),
    ).toBeInTheDocument();
  });
});

describe('the rest of the screen', () => {
  it('shows the version, the updates and YouTube Music', async () => {
    await show('no-youtube');
    expect(within(panel('Version')).getByText('v31')).toBeInTheDocument();
    expect(
      within(panel('Version')).getByText('Released 21 Dec 2026 \u00b7 commit a1b2c3d'),
    ).toBeInTheDocument();
    expect(within(panel('Version')).getByText(/It has not looked yet\./)).toBeInTheDocument();
    const youtube = within(panel('YouTube Music'));
    expect(youtube.getByText('Not connected')).toBeInTheDocument();
    expect(
      youtube.getByText('3 saved songs, 3 waiting to reach the playlist.'),
    ).toBeInTheDocument();
    expect(youtube.getByRole('link', { name: /Connect YouTube Music/ })).toHaveAttribute(
      'href',
      '/youtube/setup',
    );
    expect(youtube.getByRole('link', { name: /Saved songs/ })).toHaveAttribute('href', '#/saved');
  });
});
