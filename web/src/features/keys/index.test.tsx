import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createSampleStore,
  OnAirProvider,
  OnAirSample,
  type SampleSetName,
  type StationRow,
  sampleSet,
  useOnAir,
} from '../../api';
import { createSampleAudio } from '../../api/audio';
import { createClient } from '../../api/client';
import { createSampleServer } from '../../api/sample';
import { createStore } from '../../api/store';
import { readCss } from '../../theme/readCss';
import * as sounds from '../../theme/sounds';
import Keys, { last10Hash } from './index';
import { LONG_PRESS_MS, LONG_PRESS_SLOP, StationKey, TAP_MS } from './StationKey';
import { forgetKeySize, setKeySize } from './size';
import { MOVING_MS } from './tray';
import { ems, nameEms, shortName, showOn, songBox, spokenName } from './what';

const css = readCss();
const keysCss = css['features/keys/keys.css'] ?? '';
const shellCss = css['shell/shell.css'] ?? '';

function Toasts() {
  const { toast } = useOnAir();
  return <output data-testid="toast">{toast?.message ?? ''}</output>;
}

function sample(set: SampleSetName) {
  return render(
    <OnAirSample set={set}>
      <Keys />
    </OnAirSample>,
  );
}

function withStore(set: SampleSetName, switchMs?: number) {
  const s = createSampleStore({ set, switchMs });
  render(
    <OnAirProvider store={s.store}>
      <Keys />
      <Toasts />
    </OnAirProvider>,
  );
  return s;
}

const keys = () => screen.getAllByRole('button');

// The tray's foot slides with the strip (keys.css). A box that was there while the page was loading
// would slide on the first answer too, up to 83 px, on every visit.
describe('the tray on a first load', () => {
  const tray = () => document.querySelector('.keys-tray');

  it('is a new box for the first keys when the first ask failed', async () => {
    const server = createSampleServer({ set: 'stopped' });
    let down = true;
    const store = createStore({
      client: createClient({
        fetch: async (path, init) => {
          if (down) throw new TypeError('no network');
          return server.fetch(path, init);
        },
      }),
      audio: createSampleAudio(),
      storage: null,
      poll: false,
    });
    render(
      <OnAirProvider store={store}>
        <Keys />
      </OnAirProvider>,
    );
    await act(() => store.getSnapshot().actions.refresh());
    expect(store.getSnapshot()).toMatchObject({ ready: true, stations: [] });
    const empty = tray();
    down = false;
    await act(() => store.getSnapshot().actions.refresh());
    expect(keys().length).toBeGreaterThan(0);
    expect(tray()).not.toBe(empty);
  });

  it.each(['stopped', 'hosted', 'locked'] as const)(
    'is a new box for the first answer: %s',
    async (set) => {
      const { store } = createSampleStore({ set, ask: true });
      render(
        <OnAirProvider store={store}>
          <Keys />
        </OnAirProvider>,
      );
      const loading = tray();
      expect(loading?.querySelectorAll('.stkey')).toHaveLength(0);
      await waitFor(() => expect(keys().length).toBeGreaterThan(0));
      const known = tray();
      expect(known).not.toBe(loading);
      // and the same one from then on
      if (set === 'locked') await act(() => store.getSnapshot().actions.unlock('right'));
      await act(() => store.getSnapshot().actions.refresh());
      expect(tray()).toBe(known);
    },
  );
});
const keyOf = (slot: number) => {
  const el = document.querySelector<HTMLButtonElement>(`.stkey[data-station="${slot}"]`);
  if (!el) throw new Error(`no key for slot ${slot}`);
  return el;
};
const plays = (s: { server: { calls: string[] } }) =>
  s.server.calls.filter((c) => c.startsWith('POST /api/play/'));

afterEach(() => {
  vi.useRealTimers();
});

describe('the tray', () => {
  it('has one key per station: 13 in the house, 18 padded', () => {
    const { unmount } = sample('house');
    expect(keys()).toHaveLength(17);
    unmount();
    sample('padded');
    expect(keys()).toHaveLength(18);
  });

  it('latches the playing station and nothing else', () => {
    sample('house');
    const down = keys().filter((k) => k.getAttribute('aria-pressed') === 'true');
    expect(down).toHaveLength(1);
    expect(down[0]).toHaveAttribute('data-playing', 'true');
    expect(down[0]).toHaveAttribute('data-latched', 'true');
  });

  it('latches nothing when stopped', () => {
    sample('stopped');
    expect(keys().filter((k) => k.getAttribute('aria-pressed') === 'true')).toHaveLength(0);
  });

  it('shows no preset numbers and marks no extra station differently', () => {
    sample('padded');
    expect(screen.queryByText(/^0?\d{1,2}$/, { selector: '.stkey-name' })).toBeNull();
    const first = keyOf(1).className;
    expect(keyOf(15).className).toBe(first);
  });

  it('draws no bubble for a made-up listener number, and does not speak it', () => {
    sample('house');
    expect(document.querySelector('.stkey-count')).toBeNull();
    for (const k of keys()) expect(k).not.toHaveAccessibleName(/listening/);
  });

  it('draws a number the server sent as a bare number, and speaks it', () => {
    const set = sampleSet('house');
    const st = set.now.stations[3];
    if (!st) throw new Error('no fourth station');
    st.listeners = 7;
    render(
      <OnAirProvider store={createSampleStore({ set }).store}>
        <Keys />
      </OnAirProvider>,
    );
    const bubbles = document.querySelectorAll('.stkey-count');
    expect(bubbles).toHaveLength(1);
    expect(bubbles[0]).toHaveTextContent(/^7$/);
    expect(keyOf(st.slot)).toHaveAccessibleName(/ 7 listening\.$/);
    // the others still have a made-up number: nothing drawn, nothing said
    expect(keyOf(1)).not.toHaveAccessibleName(/listening/);
  });

  it('is one scrolling list inside a labelled tray, with no genre chips', () => {
    sample('padded');
    expect(screen.getByRole('region', { name: 'Stations' })).toBeInTheDocument();
    expect(screen.queryByText(/jazz|news|filter/i, { selector: 'button' })).toBeNull();
  });
});

describe('tapping a key', () => {
  it('drops the key at once, and releases the last one when the switch lands', async () => {
    const s = withStore('house');
    const before = keys().find((k) => k.getAttribute('aria-pressed') === 'true');
    expect(before).toBeDefined();
    const target = keys().find((k) => k.getAttribute('aria-pressed') === 'false') as HTMLElement;
    fireEvent.click(target);
    await waitFor(() => expect(target).toHaveAttribute('aria-pressed', 'true'));
    await waitFor(() => expect(before).toHaveAttribute('aria-pressed', 'false'));
    expect(plays(s)).toHaveLength(1);
    expect(keys().filter((k) => k.getAttribute('aria-pressed') === 'true')).toHaveLength(1);
  });

  it('says so in the toast when a switch is underway, and starts no second one', async () => {
    const s = withStore('switching');
    const target = keyOf(1);
    fireEvent.click(target);
    await waitFor(() => expect(screen.getByTestId('toast')).toHaveTextContent(/Switching to WYEP/));
    expect(plays(s)).toHaveLength(0);
  });

  it('shows the key being tuned as held down, with an amber lamp and aria-busy', () => {
    sample('switching');
    const tuning = keyOf(11);
    expect(tuning).toHaveAttribute('data-tuning', 'true');
    expect(tuning).toHaveAttribute('aria-pressed', 'true');
    expect(tuning).toHaveAttribute('aria-busy', 'true');
    expect(tuning.querySelector('.stkey-lamp')).toHaveAttribute('data-lamp', 'tuning');
  });

  it('keeps keyboard focus on the same key through a redraw', async () => {
    withStore('house');
    const target = keyOf(3);
    target.focus();
    expect(target).toHaveFocus();
    fireEvent.click(target);
    await waitFor(() => expect(target).toHaveAttribute('aria-pressed', 'true'));
    expect(keyOf(3)).toBe(target);
    expect(target).toHaveFocus();
  });
});

describe('a key that cannot play', () => {
  it('is washed out and says why, without asking the server', async () => {
    const set = sampleSet('house');
    for (const d of set.now.devices ?? []) d.ok = false;
    const s = createSampleStore({ set });
    render(
      <OnAirProvider store={s.store}>
        <Keys />
        <Toasts />
      </OnAirProvider>,
    );
    const key = keyOf(3);
    expect(key).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(key);
    await waitFor(() =>
      expect(screen.getByTestId('toast')).toHaveTextContent(/speakers are off or not answering/),
    );
    expect(plays(s)).toHaveLength(0);
  });
});

describe('what a key says', () => {
  it('shows the song and artist of a station playing a song', () => {
    sample('house');
    const box = keyOf(1).querySelector('.stkey-song') as HTMLElement;
    expect(box.querySelector('.stkey-main')?.textContent).toBeTruthy();
    expect(box.querySelector('.stkey-sub')?.textContent).toBeTruthy();
  });

  it('shows the programme name, with the feed\u2019s own second line, never the word programme', () => {
    sample('house');
    const box = keyOf(15).querySelector('.stkey-song') as HTMLElement;
    expect(box).toHaveAttribute('data-kind', 'programme');
    expect(box.querySelector('.stkey-main')).toHaveTextContent('World Cafe with Raina Douris');
    expect(box.querySelector('.stkey-sub')).toHaveTextContent(/^World Cafe$/);
    expect(box).not.toHaveTextContent(/programme/i);
    // the spoken name still says it is a programme
    expect(keyOf(15)).toHaveAccessibleName(/programme World Cafe/);
  });

  it('leaves the second line blank for a programme whose feed has none', () => {
    sample('house');
    const box = keyOf(9).querySelector('.stkey-song') as HTMLElement;
    expect(box).toHaveAttribute('data-kind', 'programme');
    expect(box.querySelector('.stkey-main')).toHaveTextContent('Here & Now');
    expect(box.querySelector('.stkey-sub')).toBeNull();
    expect(box).not.toHaveTextContent(/programme/i);
  });

  it('uses the show for the second line when that differs from the name, and skips a repeat', () => {
    const row = (over: object) =>
      songBox({
        kind: 'programme',
        on_now: { start: 0, title: 'Morning Show' },
        stale: false,
        ...over,
      } as StationRow);
    expect(row({ show: 'Morning Show with Pat' }).sub).toBe('Morning Show with Pat');
    expect(row({ artist: 'Pat', show: 'Other' }).sub).toBe('Pat');
    expect(row({ artist: 'morning show', show: '' }).sub).toBe('');
  });

  it('says quietly that a late feed is late, and keeps its last song', () => {
    sample('stale');
    const box = keyOf(15).querySelector('.stkey-song') as HTMLElement;
    expect(box).toHaveAttribute('data-stale', 'true');
    expect(within(box).getByText('Feed is late')).toBeInTheDocument();
    expect(keyOf(15)).toHaveAccessibleName(/feed is late/i);
  });

  it('says a feed is unavailable inside the song box', () => {
    sample('down');
    const box = keyOf(12).querySelector('.stkey-song') as HTMLElement;
    expect(box).toHaveAttribute('data-kind', 'down');
    expect(within(box).getByText('Feed unavailable')).toBeInTheDocument();
  });

  it('says the programme where the songs cannot be had and the guide knows it (#539)', () => {
    sample('down');
    const box = keyOf(10).querySelector('.stkey-song') as HTMLElement;
    expect(box).toHaveAttribute('data-kind', 'programme');
    expect(within(box).queryByText('Feed unavailable')).toBeNull();
    expect(keyOf(10)).toHaveAccessibleName(/programme /);
  });

  it('gives every song box the same class whatever it holds', () => {
    sample('stale');
    const boxes = Array.from(document.querySelectorAll('.stkey-song'));
    expect(boxes).toHaveLength(17);
    for (const b of boxes) expect(b.className).toBe(boxes[0]?.className);
  });

  it('is one button with a full spoken name and says the second action exists', () => {
    sample('house');
    const playing = keys().find((k) => k.getAttribute('aria-pressed') === 'true') as HTMLElement;
    expect(playing).toHaveAccessibleName(/^.+, .+\. Playing: .+ by .+\./);
    const hint = playing.getAttribute('aria-describedby');
    expect(hint).toBeTruthy();
    expect(document.getElementById(hint as string)).toHaveTextContent(
      /hold.*Shift and Enter.*last 10/i,
    );
    expect(playing).toHaveAttribute('aria-keyshortcuts', 'Shift+Enter');
    expect(keys().find((k) => k.getAttribute('aria-pressed') === 'false')).toHaveAccessibleName(
      /On now:/,
    );
  });
});

describe('the long press', () => {
  const press = (el: HTMLElement, x = 10, y = 10) =>
    fireEvent.pointerDown(el, {
      isPrimary: true,
      button: 0,
      pointerType: 'touch',
      clientX: x,
      clientY: y,
    });

  it('opens that station\u2019s Last 10 once, without tuning, and eats the tap that follows', () => {
    vi.useFakeTimers();
    const s = withStore('house');
    const key = keyOf(3);
    press(key);
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_MS - 1);
    });
    expect(window.location.hash).toBe('');
    act(() => {
      vi.advanceTimersByTime(2);
    });
    expect(window.location.hash).toBe(last10Hash(3));
    // the finger lifts: the browser sends the click, which must not tune
    fireEvent.pointerUp(key);
    fireEvent.click(key);
    // and a long hold does not fire twice
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(plays(s)).toHaveLength(0);
    // the next plain tap works again
    fireEvent.click(key);
    expect(plays(s)).toHaveLength(1);
  });

  it('does not fire the tap when released early, and the tap still tunes', () => {
    vi.useFakeTimers();
    const s = withStore('house');
    const key = keyOf(3);
    press(key);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    fireEvent.pointerUp(key);
    fireEvent.click(key);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(window.location.hash).toBe('');
    expect(plays(s)).toHaveLength(1);
  });

  it('cancels when the finger moves (the tray is scrolling)', () => {
    vi.useFakeTimers();
    withStore('house');
    const key = keyOf(3);
    press(key, 10, 10);
    fireEvent.pointerMove(key, { pointerType: 'touch', clientX: 10, clientY: 40 });
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_MS + 500);
    });
    expect(window.location.hash).toBe('');
  });

  it('does not open Last 10 if the key goes away mid-press', () => {
    vi.useFakeTimers();
    const { unmount } = sample('house');
    press(keyOf(3));
    unmount();
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_MS + 500);
    });
    expect(window.location.hash).toBe('');
  });

  it('cancels when the browser takes the touch for a scroll', () => {
    vi.useFakeTimers();
    withStore('house');
    const key = keyOf(3);
    press(key);
    fireEvent.pointerCancel(key);
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_MS + 500);
    });
    expect(window.location.hash).toBe('');
  });

  it('forgives a finger that wobbles a little', () => {
    vi.useFakeTimers();
    withStore('house');
    const key = keyOf(3);
    press(key, 10, 10);
    fireEvent.pointerMove(key, { pointerType: 'touch', clientX: 13, clientY: 12 });
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_MS + 10);
    });
    expect(window.location.hash).toBe(last10Hash(3));
  });

  /** A press of `ms`, by the events' own times, and the click the browser makes of it. */
  const pressFor = (key: HTMLElement, ms: number, pointerType = 'touch', slide = 0) => {
    const at = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', time: number, x = 10) => {
      const event = createEvent[type](key, {
        isPrimary: true,
        button: 0,
        pointerType,
        clientX: x,
        clientY: 10,
      });
      Object.defineProperty(event, 'timeStamp', { value: time });
      fireEvent(key, event);
    };
    at('pointerDown', 1000);
    if (slide) at('pointerMove', 1010, 10 + slide);
    at('pointerUp', 1000 + ms, 10 + slide);
    const kept = fireEvent.touchEnd(key);
    fireEvent.click(key);
    return kept;
  };

  it('clicks only for a tap: not for a hold, a slide, or Enter held down (#190)', () => {
    const heard = vi.spyOn(sounds, 'playSound');
    sample('house');
    pressFor(keyOf(3), 100);
    expect(heard.mock.calls).toEqual([['key']]);
    heard.mockClear();
    pressFor(keyOf(3), TAP_MS + 50);
    pressFor(keyOf(3), 100, 'touch', LONG_PRESS_SLOP + 1);
    expect(heard).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(keyOf(3), { key: 'Enter', repeat: true })).toBe(false);
    heard.mockRestore();
  });

  it('takes a press for a tap up to 300 ms, and for nothing at all after that', () => {
    const s = withStore('house');
    expect(pressFor(keyOf(3), TAP_MS + 1)).toBe(false); // and no click is made of it elsewhere
    expect(plays(s)).toHaveLength(0);
    expect(window.location.hash).toBe('');
    expect(pressFor(keyOf(3), TAP_MS)).toBe(true);
    expect(plays(s)).toHaveLength(1);
  });

  it('does not tune when a finger slid over the key; a mouse may wander on it', () => {
    const s = withStore('house');
    pressFor(keyOf(3), 100, 'touch', LONG_PRESS_SLOP + 1);
    expect(plays(s)).toHaveLength(0);
    pressFor(keyOf(3), 100, 'mouse', LONG_PRESS_SLOP + 1);
    expect(plays(s)).toHaveLength(1);
  });

  it('gives up when the tray scrolls under the finger', () => {
    vi.useFakeTimers();
    const s = withStore('house');
    const key = keyOf(3);
    press(key);
    fireEvent.scroll(document.querySelector('.keys-grid') as HTMLElement);
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_MS + 10);
    });
    fireEvent.pointerUp(key);
    fireEvent.click(key);
    expect(window.location.hash).toBe('');
    expect(plays(s)).toHaveLength(0);
  });

  it('buzzes once when the hold is done, for a finger only', () => {
    vi.useFakeTimers();
    const vibrate = vi.fn(() => true);
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { vibrate }));
    withStore('house');
    press(keyOf(3));
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_MS - 1);
    });
    expect(vibrate).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(vibrate).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('asks for the songs while the key is still held, and not for a tap', () => {
    vi.useFakeTimers();
    const s = withStore('house');
    const past = () => s.server.calls.filter((c) => c === 'GET /api/history/3');
    press(keyOf(3));
    act(() => {
      vi.advanceTimersByTime(TAP_MS - 1);
    });
    expect(past()).toHaveLength(0);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(past()).toHaveLength(1);
  });

  it('keeps the phone\u2019s own menu away from a touch hold, but not a mouse click', () => {
    withStore('house');
    const key = keyOf(3);
    press(key);
    expect(fireEvent.contextMenu(key)).toBe(false); // prevented
    fireEvent.pointerUp(key);
    fireEvent.pointerDown(key, { isPrimary: true, button: 0, pointerType: 'mouse' });
    expect(fireEvent.contextMenu(key)).toBe(true);
  });
});

describe('Shift+Enter', () => {
  it('opens Last 10 for the focused key and does not tune', () => {
    const s = withStore('house');
    const key = keyOf(7);
    key.focus();
    const free = fireEvent.keyDown(key, { key: 'Enter', shiftKey: true });
    expect(free).toBe(false); // default prevented: no click follows
    expect(window.location.hash).toBe(last10Hash(7));
    expect(plays(s)).toHaveLength(0);
  });

  it('leaves plain Enter to the button, which clicks and tunes', () => {
    const s = withStore('house');
    const key = keyOf(7);
    expect(fireEvent.keyDown(key, { key: 'Enter' })).toBe(true);
    fireEvent.click(key);
    expect(plays(s)).toHaveLength(1);
    expect(window.location.hash).toBe('');
  });
});

describe('the logo', () => {
  const row = (over: Partial<StationRow> = {}): StationRow => ({
    slot: 99,
    preset: false,
    name: 'The Current',
    city: 'Minneapolis',
    tag: '',
    quality: '',
    url: 'https://example.test/stream',
    logo: 'https://example.test/logo.png',
    look: {
      hue: 128,
      lightness: 0.8,
      pulse: { kind: 'breathe', period: 2.6 },
      lat: 0,
      lon: 0,
      zone: 'UTC',
    },
    stale: false,
    title: 'Right Back to It',
    artist: 'Waxahatchee',
    playing: false,
    tuning: false,
    catchingUp: false,
    canPlay: true,
    listeners: 0,
    listenersAreSample: true,
    songSaved: false,
    songSaving: false,
    ...over,
  });
  const draw = (st: StationRow) =>
    render(<StationKey station={st} onTune={() => {}} onLast10={() => {}} />);

  it('shows the drawn mark until the logo loads, then the logo', async () => {
    const { container } = draw(row());
    const img = container.querySelector('img') as HTMLImageElement;
    expect(img).toHaveAttribute('src', 'https://example.test/logo.png');
    expect(container.querySelector('[data-mark]')).toHaveTextContent('TC');
    await act(async () => void fireEvent.load(img));
    expect(container.querySelector('[data-mark]')).toBeNull();
    expect(container.querySelector('img')).toHaveAttribute('data-loaded', 'true');
  });

  it('keeps the drawn mark when the logo fails to load', () => {
    const { container } = draw(row());
    fireEvent.error(container.querySelector('img') as HTMLImageElement);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[data-mark]')).toHaveTextContent('TC');
  });

  it('tells the stylesheet how many letters the mark has, so three can be drawn smaller', () => {
    const { container } = draw(row({ name: 'KEXP 90.3', logo: '' }));
    expect(container.querySelector('[data-mark]')).toHaveAttribute('data-len', '3');
  });

  it('never loads a logo that is not a plain http or https address', () => {
    const { container } = draw(row({ logo: 'javascript:alert(1)' }));
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('[data-mark]')).toBeInTheDocument();
  });

  it('draws the mark when the station has no logo, and no bubble for no listeners', () => {
    const { container } = draw(row({ logo: '' }));
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.stkey-count')).toBeNull();
  });
});

describe('words', () => {
  it('prints the name without its frequency', () => {
    expect(shortName('KEXP 90.3')).toBe('KEXP');
    expect(shortName('104.5 Dave FM')).toBe('104.5 Dave FM');
  });

  it('has the same words for a station with nothing to say', () => {
    const base = { stale: false, playing: false, tuning: false, listeners: 0 } as StationRow;
    expect(songBox(base).kind).toBe('none');
    expect(spokenName({ ...base, name: 'X', city: 'Y' })).toContain('no song information');
  });
});

describe('a long station name', () => {
  it('is measured by the longer of the two lines it is set in', () => {
    expect(nameEms('WXPN')).toBeCloseTo(2.9, 0);
    expect(nameEms('KCRW Eclectic24')).toBeCloseTo(ems('Eclectic24'));
    expect(nameEms('The Current')).toBeCloseTo(ems('Current'));
    expect(nameEms('104.5 Dave FM')).toBeCloseTo(ems('Dave FM'));
    expect(nameEms('Radio Génération')).toBeCloseTo(nameEms('Radio Generation'));
  });
});

describe('the tray and its keys (keys.css, shell.css)', () => {
  it('has a place for every row gap: the shell says how high the tray is', () => {
    // the rows are spaced by --tray-h, so it has to come from the shell, for every layout
    expect(shellCss.match(/--tray-h:/g)).toHaveLength(2);
    expect(keysCss).toContain('var(--tray-h)');
  });

  /**
   * px from the key's top edge, drawn: capitals to tails, at the size the display letters have now
   * (--size-readout, #242). The city, then the song box's lines. A capital's top is 0.24em under the
   * top of its line, and a tail ends at 0.96em; the city has no tail to speak of.
   */
  const S = Number(css['theme/tokens.css']?.match(/--size-readout: (\d+)px/)?.[1]);
  const drawn = (top: number, foot: number) => [top + 0.24 * S, top + foot * S] as const;
  const CITY = drawn(34, 0.9);
  const SHOW_H = 1 + 1.16 * S;
  const SHOW = drawn(35 + S + 0.08 * S, 0.92);
  const song = (top: number, lines: number) =>
    Array.from({ length: lines }, (_, n) => drawn(top + S * n, 0.96));
  /** A cut both between two lines and, 12 px lower, between two others has this much to spare. */
  const HAIR = 0.2;

  /** What a --cut-* comes to, in px: a sum of lengths, some of them times a number. */
  const px = (value: string) =>
    value
      .replaceAll('var(--show-h)', `${SHOW_H}`)
      .replaceAll('var(--s)', `${S}`)
      .replace(/calc|px|[()]/g, '')
      .split('+')
      .reduce((sum, part) => sum + part.split('*').reduce((all, n) => all * Number(n), 1), 0);
  /** Every cut a rule of the stylesheet names, or the ones it falls back on. */
  const cutsOf = (rule: RegExp, find: RegExp) =>
    [...(keysCss.match(rule)?.[0] ?? '').matchAll(find)].map((m) => px(m[1] as string));
  const SET = /--cut-\d: ([^;]+);/g;

  it.each([
    [
      'the phone key',
      /--room:[\s\S]*?--rows:/,
      /var\(--cut-\d, (calc\(.*?\)\)|[\d.]+px)\)/g,
      [CITY, ...song(38 + S, 3)],
      5,
    ],
    ['the taller phone key', /--cut-5: calc\(37\.2px[^;]+;/, SET, [CITY, ...song(38 + S, 4)], 1],
    ['the wide key', /--show-h:[\s\S]*?\}/, SET, [CITY, SHOW, ...song(36.6 + S + SHOW_H, 4)], 4],
  ])(
    'never cuts the row that peeks in through a line of text: %s',
    (_, rule, find, lines, least) => {
      const cuts = cutsOf(rule, find);
      expect(cuts.length).toBeGreaterThanOrEqual(least);
      for (const cut of cuts) {
        for (const at of [cut, cut - 12]) {
          // the playing key stands 12 px lower
          for (const [top = 0, foot = 0] of lines) {
            expect(
              at <= top + HAIR || at >= foot - HAIR,
              `${cut}: ${at} is in ${top} to ${foot}`,
            ).toBe(true);
          }
        }
      }
    },
  );
});

// #236. The browser check (check:hold) measures the keys; this holds the rule where CI sees it.
describe('the tray height the scroll-in effect goes by', () => {
  it('follows a scroll and a taller tray, never a shorter one by itself', () => {
    let height = 600;
    let resized = () => {};
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(tell: () => void) {
          resized = tell;
        }
        observe() {}
        disconnect() {}
      },
    );
    const size = vi
      .spyOn(Element.prototype, 'clientHeight', 'get')
      .mockImplementation(() => height);
    sample('house');
    const grid = document.querySelector<HTMLElement>('.keys-grid');
    const seen = () => grid?.style.getPropertyValue('--keys-seen');
    expect(seen()).toBe('600px');
    height = 500;
    resized();
    expect(seen()).toBe('600px');
    grid?.dispatchEvent(new Event('scroll'));
    expect(seen()).toBe('500px');
    height = 580;
    resized();
    expect(seen()).toBe('580px');
    size.mockRestore();
    vi.unstubAllGlobals();
    expect(keysCss).toContain('calc(100% - var(--keys-seen, 100%))');
  });
});

describe('how many lines the first text of a song box has', () => {
  /** The lines the stylesheet gives it, beyond --song-lines, in a box with these parts. */
  const extra = (over: Partial<StationRow>) => {
    const set = sampleSet('house');
    const st = set.now.stations[0] as (typeof set.now.stations)[number];
    Object.assign(
      st,
      { on_now: undefined, title: undefined, artist: undefined, show: undefined },
      over,
    );
    const { container } = render(
      <OnAirSample set={set}>
        <Keys />
      </OnAirSample>,
    );
    const main = container.querySelector(`[data-station="${st.slot}"] .stkey-main`) as Element;
    const rules = [
      ...keysCss.matchAll(/^(\.stkey-main[^,{\n]*) \{[^}]*?-webkit-line-clamp: ([^;]+);/gm),
    ];
    expect(rules).toHaveLength(3);
    const last = rules.filter(([, selector = '']) => main.matches(selector)).at(-1)?.[2] ?? '';
    return Number(/([+-] 1)\)$/.exec(last)?.[1]?.replace(' ', '') ?? 0);
  };

  it('is one more where nothing comes under it', () => {
    expect(extra({ note: 'Nothing reported right now' })).toBe(1);
    expect(extra({ title: 'A song with no artist' })).toBe(1);
    expect(extra({ kind: 'programme', on_now: { start: 0, title: 'Here & Now' } })).toBe(1);
  });

  it('leaves a line for each thing that does', () => {
    expect(extra({ title: 'A song', artist: 'Its artist' })).toBe(0);
    expect(extra({ title: 'A late song with no artist', stale: true })).toBe(0);
    expect(extra({ title: 'A late song', artist: 'Its artist', stale: true })).toBe(-1);
  });
});

describe('the show line of a tall key', () => {
  const row = (slot: number) =>
    sampleSet('house').now.stations.find((s) => s.slot === slot) as StationRow;

  it('says the show without its host', () => {
    expect(showOn(row(3))).toBe('The Midday Show');
    expect(
      showOn({ ...row(3), on_now: { start: 0, title: 'El Sonido with Albina Cabrera' } }),
    ).toBe('El Sonido');
  });

  it('is empty where the song box says it, or there is no show', () => {
    expect(songBox(row(9)).main).toBe('Here & Now');
    expect(showOn(row(9))).toBe('');
    expect(showOn({ ...row(3), on_now: { start: 0, title: 'KEXP', always: true } })).toBe('');
    expect(showOn({ ...row(3), on_now: undefined, show: undefined })).toBe('');
    expect(showOn({ ...row(3), on_now: undefined, show: 'Late Shift' })).toBe('Late Shift');
  });
});

describe('the colour of what a key plays', () => {
  it('is cream for a programme and green for a song', () => {
    const { container } = sample('house');
    const tones = (slot: number) =>
      [...container.querySelectorAll(`[data-station="${slot}"] .readout`)].map((r) =>
        r.getAttribute('data-tone'),
      );
    expect(tones(15)).toEqual(['cream', 'sand']);
    expect(tones(3)).toEqual(['green', 'teal']);
  });
});

describe('the Christmas tree sticker (#34)', () => {
  const badge = {
    id: 'christmas',
    name: 'Christmas music',
    reason: '7 of the last 10 songs were Christmas music',
  };
  const row = () => sampleSet('house').now.stations[0] as StationRow;

  it('is drawn only on the station that has the badge, hidden from the screen reader', () => {
    const set = sampleSet('house');
    const first = set.now.stations[0];
    for (const st of set.now.stations) delete st.badges;
    if (first) first.badges = [badge];
    render(
      <OnAirSample set={set}>
        <Keys />
      </OnAirSample>,
    );
    const trees = document.querySelectorAll('.stkey-tree');
    expect(trees).toHaveLength(1);
    expect(trees[0]).toHaveAttribute('aria-hidden', 'true');
    expect(trees[0]?.closest('.stkey')).toHaveAttribute('data-station', String(first?.slot));
  });

  it('is said in the name of the key, tuning in or not', () => {
    expect(spokenName({ ...row(), badges: [badge] })).toContain(' Christmas music.');
    expect(spokenName({ ...row(), badges: [badge], tuning: true })).toContain(' Christmas music.');
    expect(spokenName({ ...row(), badges: [] })).not.toContain('Christmas music.');
    expect(spokenName(row())).not.toContain('Christmas music.');
  });

  it('takes no tap and does not move', () => {
    const rule = keysCss.match(/\.stkey-tree \{[^}]*\}/)?.[0] ?? '';
    expect(rule).toContain('pointer-events: none');
    expect(rule).not.toMatch(/animation|transition/);
  });
});

describe('keys: a station waiting for its first tap (#297)', () => {
  it('is down, with a dark lamp and no word that it plays', () => {
    const set = sampleSet('phone');
    set.phone = { slot: set.phone.slot, status: 'paused', ready: true };
    const { container } = render(
      <OnAirSample set={set}>
        <Keys />
      </OnAirSample>,
    );
    const key = container.querySelector(`[data-station="${set.phone.slot}"]`) as HTMLElement;
    expect(key).toHaveAttribute('data-latched', 'true');
    expect(key).toHaveAttribute('data-playing', 'false');
    expect(key.querySelector('.stkey-lamp')).toHaveAttribute('data-lamp', 'off');
    expect(key.getAttribute('aria-label')).not.toContain('Playing');
  });
});

// #506: the browser scrolls the small tray itself, and a finger put down to stop it rests on a key.
describe('a press on a tray that is still scrolling', () => {
  afterEach(() => {
    vi.useRealTimers();
    window.location.hash = '';
    localStorage.clear();
    forgetKeySize();
  });

  /** The tray scrolls at 1000, by the events' own clock; a finger comes down at `down` and stays. */
  const comesDown = (down: number, held: number, by = 'touch') => {
    vi.useFakeTimers();
    const s = withStore('house');
    const key = keyOf(3);
    const grid = document.querySelector<HTMLElement>('.keys-grid') as HTMLElement;
    const at = (event: Event, t: number) => {
      Object.defineProperty(event, 'timeStamp', { value: t });
      return event;
    };
    fireEvent(grid, at(createEvent.scroll(grid), 1000));
    const finger = (type: 'pointerDown' | 'pointerUp', t: number) => {
      const event = createEvent[type](key, {
        isPrimary: true,
        button: 0,
        pointerType: by,
        pointerId: 1,
        clientX: 200, // not on the dial's scale, at its left
        clientY: 10,
      });
      fireEvent(key, at(event, t));
    };
    const before = s.server.calls.length;
    // The paper of Last 10 (last10/slip.ts) hangs on the page, so earlier tests leave theirs.
    const layers = () => document.querySelectorAll('.slip-layer').length;
    const had = layers();
    finger('pointerDown', down);
    const paper = layers() > had;
    act(() => void vi.advanceTimersByTime(held));
    finger('pointerUp', down + held);
    const kept = fireEvent.touchEnd(key);
    if (by === 'mouse' || kept) fireEvent.click(key);
    return { s, key, paper, calls: () => s.server.calls.slice(before) };
  };

  // The fling's last scroll can bear a later time than the finger that stopped it.
  it.each([990, 1000 + MOVING_MS - 1])('is no hold, however long it stays: down at %i', (down) => {
    const { s, paper, calls } = comesDown(down, LONG_PRESS_MS * 4);
    expect(paper).toBe(false);
    expect(window.location.hash).toBe('');
    expect(plays(s)).toHaveLength(0);
    expect(calls().filter((c) => c.includes('history'))).toEqual([]);
  });

  it('is no tap either, and the next key press by Enter is nobody\u2019s finger', () => {
    const { s, key } = comesDown(1010, 100);
    expect(plays(s)).toHaveLength(0);
    fireEvent.keyDown(key, { key: 'Enter' });
    fireEvent.click(key);
    expect(plays(s)).toHaveLength(1);
  });

  it('is a hold as ever once the tray stands still', () => {
    const { s } = comesDown(1000 + MOVING_MS, LONG_PRESS_MS + 10);
    expect(window.location.hash).toBe(last10Hash(3));
    expect(plays(s)).toHaveLength(0);
  });

  it('is a tap as ever once the tray stands still', () => {
    const { s } = comesDown(1000 + MOVING_MS, 100);
    expect(plays(s)).toHaveLength(1);
  });

  it('is a mouse\u2019s click as ever just after a wheel: it stops nothing', () => {
    const { s } = comesDown(1010, 100, 'mouse');
    expect(plays(s)).toHaveLength(1);
  });

  it('leaves the dial to its own rule: the page turns it', () => {
    setKeySize('big');
    const { s } = comesDown(1010, 100);
    expect(plays(s)).toHaveLength(1);
  });
});
