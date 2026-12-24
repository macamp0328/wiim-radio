import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createClient,
  createSampleAudio,
  createSampleStore,
  createStore,
  OnAirProvider,
  type SampleSet,
  type SampleSetName,
  type SampleStoreOptions,
  sampleSet,
} from '../../api';
import MapScreen from './index';
import { A_FEW, christmas, FAR_OFF, listenerAt, listening, ON_A_PIN } from './samples';

/** 21 Dec 2026, 18:17 UTC. */
const NOW = Date.UTC(2026, 11, 21, 18, 17) / 1000;

function show(set: SampleSetName | SampleSet = 'house', options: SampleStoreOptions = {}) {
  const s = createSampleStore({ set, clock: () => NOW, ...options });
  const view = render(
    <OnAirProvider store={s.store}>
      <MapScreen />
    </OnAirProvider>,
  );
  return { ...s, ...view };
}

const chip = (name: RegExp | string) => screen.getByRole('button', { name });
const route = (c: HTMLElement) => c.querySelector('.map-route');
const rings = (c: HTMLElement) => c.querySelector('.map-rings');
const words = (c: HTMLElement) => c.querySelector('.map-words')?.textContent ?? '';

afterEach(() => {
  vi.useRealTimers();
});

describe('the signal map, playing', () => {
  it('pins every station and gives each a chip that says its name and city', () => {
    const { container } = show('padded');
    expect(container.querySelectorAll('.map-pin')).toHaveLength(18);
    expect(container.querySelectorAll('.map-chip')).toHaveLength(18);
    expect(chip('Tune KEXP 90.3, Seattle')).toHaveTextContent('EXP');
  });

  it('rings the playing city and routes it home, with no time for there', () => {
    const { container } = show();
    expect(rings(container)).toHaveAttribute('data-rings', '7');
    expect(rings(container)?.closest('[clip-path]')).not.toBeNull();
    expect(route(container)).toHaveAttribute('data-to', '7');
    expect(route(container)).toHaveAttribute('data-state', 'playing');
    expect(chip('Tune The Current, Minneapolis')).toHaveAttribute('aria-pressed', 'true');
    expect(words(container)).toBe('Minneapolis to your house, over the internet.');
    expect(container.querySelector('.map-label')).toHaveTextContent('Your house');
  });

  it('says the same in words: every station and its city', () => {
    show();
    const list = screen.getByRole('list', { name: 'Every station and its city' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(17);
    expect(within(list).getByText('KEXP 90.3, Seattle')).toBeInTheDocument();
  });

  it('reads the route out politely, and takes no status role', () => {
    const { container } = show();
    expect(container.querySelector('[aria-live="polite"]')).toHaveTextContent('Minneapolis');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('links to the screensaver and shows the strip under the map', () => {
    show();
    expect(screen.getByRole('link', { name: 'Screensaver' })).toHaveAttribute(
      'href',
      '#/screensaver',
    );
    expect(screen.getByRole('region', { name: 'Now playing' })).toBeInTheDocument();
  });

  it('tunes from a chip', async () => {
    const { server } = show();
    await act(async () => {
      fireEvent.click(chip('Tune KEXP 90.3, Seattle'));
    });
    expect(server.calls).toContain('POST /api/play/3');
    expect(chip('Tune KEXP 90.3, Seattle')).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('the signal map, stopped', () => {
  it('keeps the pins and moves nothing', () => {
    const { container } = show('stopped');
    expect(route(container)).toBeNull();
    expect(rings(container)).toBeNull();
    expect(words(container)).toBe('Nothing is playing. Tap a station to bring it in.');
    expect(container.querySelectorAll('.map-chip[aria-pressed="true"]')).toHaveLength(0);
    // The house and everyone's faint way there stay.
    expect(container.querySelector('.map-house')).not.toBeNull();
    expect(container.querySelectorAll('.map-faint')).toHaveLength(17);
  });
});

describe('the signal map, tuning', () => {
  it('draws the route to the station the house is switching to, with no rings yet', () => {
    const { container } = show('switching');
    expect(route(container)).toHaveAttribute('data-to', '11');
    expect(route(container)).toHaveAttribute('data-state', 'tuning');
    expect(rings(container)).toBeNull();
    expect(words(container)).toContain('Tuning in WYEP 91.3 from Pittsburgh.');
    expect(chip('Tune WYEP 91.3, Pittsburgh')).toHaveAttribute('data-state', 'tuning');
  });

  it("starts drawing on this page's own tap, and locks when the switch is done", async () => {
    vi.useFakeTimers();
    const { container } = show('house', { switchMs: 3000 });
    await act(async () => {
      fireEvent.click(chip('Tune KEXP 90.3, Seattle'));
    });
    expect(route(container)).toHaveAttribute('data-to', '3');
    expect(route(container)).toHaveAttribute('data-state', 'tuning');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    expect(route(container)).toHaveAttribute('data-state', 'playing');
    expect(rings(container)).toHaveAttribute('data-rings', '3');
  });

  it('says why a second tap waits, and washes nothing out', () => {
    const { container, store } = show('switching');
    expect(container.querySelector('.map-chip[aria-disabled]')).toBeNull();
    fireEvent.click(chip('Tune KEXP 90.3, Seattle'));
    expect(store.getSnapshot().toast?.message).toBe('Switching to WYEP 91.3');
  });

  it('does not draw again when a phone stream only stops to buffer', async () => {
    const { container, audio } = show('phone');
    expect(route(container)).toHaveAttribute('data-state', 'playing');
    await act(async () => {
      audio.emit('waiting');
    });
    expect(route(container)).toHaveAttribute('data-state', 'playing');
    expect(words(container)).toContain('Seattle to your phone, over the internet.');
    expect(container.querySelector('.map-label')).toHaveTextContent('Your phone');
  });

  it('draws while this phone opens a new stream', async () => {
    const audio = createSampleStore({ set: 'phone' }).audio;
    // A speaker that takes its time: nothing says "playing" until the test does.
    const slow = { ...audio, play: () => new Promise<void>(() => {}) };
    const { container } = show('phone', { audio: slow });
    await act(async () => {
      fireEvent.click(chip('Tune WYEP 91.3, Pittsburgh'));
    });
    expect(route(container)).toHaveAttribute('data-to', '11');
    expect(route(container)).toHaveAttribute('data-state', 'tuning');
  });
});

describe('the signal map and where the listener is', () => {
  it('draws a shorter stage when the house is on the country', () => {
    const viewBox = (c: HTMLElement) => c.querySelector('.map-drawing')?.getAttribute('viewBox');
    // The sample place is off the coast, so it has the room under the country.
    expect(viewBox(show('house').container)).toBe('0 0 344 262');
    cleanup();
    expect(viewBox(show(listenerAt(ON_A_PIN)).container)).toBe('0 0 344 222');
  });

  it('draws no house and no route, and claims none, when no place is known', () => {
    const { container } = show('no-place');
    expect(container.querySelector('.map-home')).toBeNull();
    expect(route(container)).toBeNull();
    expect(container.querySelector('.map-faint')).toBeNull();
    expect(rings(container)).not.toBeNull();
    expect(words(container)).toContain('The Current, from Minneapolis.');
    expect(words(container)).not.toMatch(/your house|internet/i);
    expect(container.querySelectorAll('.map-chip')).toHaveLength(17);
  });

  it("keeps the house and the route to be seen on a station's own pin", () => {
    const { container } = show(listenerAt(ON_A_PIN, 1));
    expect(container.querySelector('.map-home')).not.toBeNull();
    expect(container.querySelector('.map-home')).not.toHaveAttribute('data-off');
    expect(route(container)).toHaveAttribute('data-to', '1');
    expect(words(container)).toContain('Austin to your house, over the internet.');
  });

  it('puts a listener who is off the map at its edge, and says so', () => {
    const { container } = show(listenerAt(FAR_OFF));
    expect(container.querySelector('.map-home')).toHaveAttribute('data-off', 'true');
    expect(container.querySelector('.map-label')).toHaveTextContent('Farville');
    expect(words(container)).toContain('Your network puts you near Farville, off this map.');
    expect(route(container)).not.toBeNull();
    expect(container.querySelector('.map-island')).not.toBeNull();
  });
});

describe('a far-off city with a long name', () => {
  it('cuts it to fit under the island, and says it whole under the map', () => {
    const city = 'San Fernando del Valle de Catamarca';
    const { container } = show(listenerAt({ lat: -28.5, lon: -65.8, city }));
    expect(container.querySelector('.map-label')?.textContent).toBe('San Fernando…');
    expect(words(container)).toContain(`near ${city}, off this map.`);
  });
});

describe('the strings (#194)', () => {
  const strings = (c: HTMLElement) => [...c.querySelectorAll('.map-faint')];
  const paths = (c: HTMLElement) => strings(c).map((p) => p.getAttribute('d'));

  /** A screen for the drawing, and the frames it asks for, run by hand. */
  function stage(container: HTMLElement) {
    const svg = container.querySelector('.map-drawing') as SVGSVGElement;
    const [left, top, width, height] = (svg.getAttribute('viewBox') as string)
      .split(' ')
      .map(Number);
    svg.getBoundingClientRect = () => ({ left, top, width, height }) as DOMRect;
    return svg.parentElement as HTMLElement;
  }
  // jsdom has no PointerEvent: a mouse event of the same name carries the place.
  const at = (el: Element, type: string, x: number, y: number) =>
    fireEvent(el, new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }));

  it('ties one straight string to the roof from every pin, and none with no place', () => {
    const { container } = show();
    expect(strings(container)).toHaveLength(container.querySelectorAll('.map-pin').length);
    for (const d of paths(container)) expect(d).toMatch(/^M[\d. ]+L[\d. ]+$/);
    cleanup();
    expect(strings(show('no-place').container)).toHaveLength(0);
  });

  // The first measurement of the map's width lays it out again, after the strings were first drawn.
  it.each([390, 320])('ties every string to the roof on a first open %i px wide', (screen) => {
    const width = vi
      .spyOn(HTMLElement.prototype, 'clientWidth', 'get')
      .mockReturnValue(screen - 62);
    const height = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300);
    const set = sampleSet('stopped');
    set.now.listener = { lat: 30.3, lon: -97.7, city: 'Austin' };
    const { container } = show(set);
    const house = container.querySelector('.map-house')?.getAttribute('transform') as string;
    const [x = 0, y = 0] = (house.match(/-?[\d.]+/g) ?? []).map(Number);
    const round = (v: number) => Math.round(v * 10) / 10;
    // the house's drawing hangs 2 under its middle, and the roof's top 9 over that
    const roof = `${round(x)} ${round(y - 9)}`;
    for (const d of paths(container)) expect(d?.split('L')[1]).toBe(roof);
    width.mockRestore();
    height.mockRestore();
  });

  it('bends under a finger going across, and tunes nothing', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const { container, server } = show('stopped');
    const before = paths(container);
    const el = stage(container);
    at(el, 'pointerdown', 0, 160);
    at(el, 'pointermove', 344, 160);
    at(el, 'pointerup', 344, 160);
    act(() => {
      for (const frame of frames.splice(0)) frame(0);
    });
    expect(paths(container)).not.toEqual(before);
    expect(server.calls.filter((c) => c.startsWith('POST'))).toEqual([]);
    vi.unstubAllGlobals();
  });

  it('keeps still under reduce motion', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f));
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener() {},
      removeEventListener() {},
    }));
    const { container } = show();
    const before = paths(container);
    const el = stage(container);
    at(el, 'pointerdown', 0, 160);
    at(el, 'pointermove', 344, 160);
    expect(frames).toHaveLength(0);
    expect(paths(container)).toEqual(before);
    vi.unstubAllGlobals();
  });
});

describe('the signal map and the way into Last 10', () => {
  const last10 = () => screen.queryByRole('link', { name: 'Last 10' });

  it('has one key to it under the strip, and no list of its own', async () => {
    const { server } = show();
    await act(async () => {});
    expect(last10()).toHaveAttribute('href', '#/last10');
    expect(screen.queryByRole('region', { name: 'Just played' })).toBeNull();
    expect(server.calls.filter((c) => c.includes('/api/history/'))).toHaveLength(0);
  });

  it("opens the station's being tuned to while the house switches", () => {
    show('switching');
    expect(last10()).toHaveAttribute('href', '#/last10/11');
  });

  it('keeps the key when nothing plays, as the deck does', () => {
    show('stopped');
    expect(last10()).toHaveAttribute('href', '#/last10');
  });

  it('leaves it to the deck in a wide window', () => {
    const { store } = createSampleStore({ set: 'house', clock: () => NOW });
    render(
      <OnAirProvider store={store}>
        <MapScreen quiet />
      </OnAirProvider>,
    );
    expect(last10()).toBeNull();
  });
});

describe('the signal map when something is missing', () => {
  it('washes chips out when the speakers are not answering, and says why on a tap', () => {
    const set = sampleSet('stopped');
    const leader = set.now.devices?.find((d) => d.leader);
    if (leader) leader.ok = false;
    const { server, store } = show(set);
    expect(chip('Tune KEXP 90.3, Seattle')).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(chip('Tune KEXP 90.3, Seattle'));
    expect(server.calls).not.toContain('POST /api/play/3');
    expect(store.getSnapshot().toast?.message).toBe('The speakers are off or not answering');
  });

  it('leaves a station with no place off the drawing but in the words', () => {
    const set = sampleSet('house');
    const kexp = set.now.stations.find((s) => s.slot === 3);
    if (kexp) kexp.look = null;
    const { container } = show(set);
    expect(container.querySelectorAll('.map-chip')).toHaveLength(16);
    expect(screen.getByText('KEXP 90.3, Seattle')).toBeInTheDocument();
  });

  it('says it is loading before the first answer', () => {
    const { container } = show('house', { ask: true, latencyMs: 60_000 });
    expect(words(container)).toBe('Loading the map...');
  });
});

describe('the signal map, with no server', () => {
  afterEach(() => void vi.unstubAllEnvs());

  it.each([
    ['1', 'Could not reach On Air.'],
    ['', 'Dashboard server not reachable'],
  ])('says it in the words of its site (hosted build "%s")', async (hosted, said) => {
    vi.stubEnv('VITE_ONAIR_HOSTED', hosted);
    const store = createStore({
      client: createClient({ fetch: () => Promise.reject(new TypeError('offline')) }),
      audio: createSampleAudio(),
      storage: null,
      poll: false,
    });
    render(
      <OnAirProvider store={store}>
        <MapScreen />
      </OnAirProvider>,
    );
    await act(() => store.getSnapshot().actions.refresh());
    expect(document.body).toHaveTextContent(said);
    store.destroy();
  });
});

describe('Santa hats (#279)', () => {
  const hats = (c: HTMLElement) => [...c.querySelectorAll('.map-chip .santa-hat')];

  it('puts one on the chip of each station that wears the tree, and says so', () => {
    const { container } = show(christmas(A_FEW));
    expect(hats(container).map((h) => h.closest('[data-chip]')?.getAttribute('data-chip'))).toEqual(
      expect.arrayContaining(A_FEW.map(String)),
    );
    expect(hats(container)).toHaveLength(A_FEW.length);
    expect(chip('Tune KEXP 90.3, Seattle. Christmas music')).toBeInTheDocument();
    expect(chip('Tune KUTX 98.9, Austin')).toBeInTheDocument();
  });

  it('has none without the tree', () => {
    expect(hats(show(christmas([])).container)).toHaveLength(0);
  });

  it('swings the bobble on the station that plays only', () => {
    const { container } = show(christmas());
    const swinging = hats(container).filter((h) => h.hasAttribute('data-swing'));
    expect(swinging.map((h) => h.closest('[data-chip]')?.getAttribute('data-chip'))).toEqual(['7']);
  });
});

describe('faces (#365)', () => {
  const chips = (c: HTMLElement) => [...c.querySelectorAll('.map-chip')];
  const singing = (c: HTMLElement) =>
    chips(c)
      .filter((chip) => chip.querySelector('[data-sing]'))
      .map((chip) => chip.getAttribute('data-chip'));

  it('draws each station as its screensaver face, its letters under it', () => {
    const { container } = show(sampleSet('house'));
    for (const chip of chips(container)) {
      expect(chip.querySelector('.saver-face [data-head]')).not.toBeNull();
      expect(chip.querySelector('.map-chip-tag')?.textContent).not.toBe('');
    }
  });

  it('has only the face on air sing', () => {
    expect(singing(show(sampleSet('house')).container)).toEqual(['7']);
  });
});

describe('listener numbers (#278)', () => {
  const counts = (c: HTMLElement) =>
    [...c.querySelectorAll('.map-count')].map((n) => [
      n.closest('[data-chip]')?.getAttribute('data-chip'),
      n.textContent,
    ]);

  it('writes a small number by each station somebody hears, and says it', () => {
    const { container } = show(listening(sampleSet('house'), { 3: 128, 7: 1, 6: 0 }));
    expect(counts(container)).toEqual(
      expect.arrayContaining([
        ['3', '128'],
        ['7', '1'],
      ]),
    );
    expect(counts(container)).toHaveLength(2);
    expect(chip('Tune KEXP 90.3, Seattle. 128 listening')).toBeInTheDocument();
  });

  it('draws none where the server sends no count, as on the Mac', () => {
    expect(counts(show().container)).toHaveLength(0);
  });
});
