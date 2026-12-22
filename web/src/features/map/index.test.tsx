import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createSampleStore,
  OnAirProvider,
  type SampleSet,
  type SampleSetName,
  type SampleStoreOptions,
  sampleSet,
} from '../../api';
import { JUST_PLAYED } from '../wide/JustPlayed';
import MapScreen from './index';
import { FAR_OFF, listenerAt, ON_A_PIN } from './samples';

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

beforeEach(() => {
  // "Behind you" depends on where this machine is: hold it at UTC.
  vi.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(0);
});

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

  it('rings the playing city, routes it home and tells the time there', () => {
    const { container } = show();
    expect(rings(container)).toHaveAttribute('data-rings', '4');
    expect(rings(container)?.closest('[clip-path]')).not.toBeNull();
    expect(route(container)).toHaveAttribute('data-to', '4');
    expect(route(container)).toHaveAttribute('data-state', 'playing');
    expect(chip('Tune The Current, Minneapolis')).toHaveAttribute('aria-pressed', 'true');
    expect(words(container)).toBe(
      'Minneapolis to your house, over the internet.' +
        "It's 12:17 in the afternoon there, 6 hours behind you.",
    );
    expect(container.querySelector('.map-label')).toHaveTextContent('Your house');
  });

  it('lights the time zone of the playing station', () => {
    show();
    const pills = within(screen.getByRole('list', { name: 'Time zones' })).getAllByRole('listitem');
    expect(pills.map((p) => p.textContent)).toEqual([
      'PT 10:17',
      'MT 11:17',
      'CT 12:17',
      'ET 1:17',
    ]);
    expect(pills.filter((p) => p.getAttribute('aria-current'))).toEqual([pills[2]]);
  });

  it('says the same in words: every station, its city and the time there', () => {
    show();
    const list = screen.getByRole('list', { name: 'Every station, its city and the time there' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(13);
    expect(within(list).getByText('KEXP 90.3, Seattle, 10:17 AM')).toBeInTheDocument();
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
    expect(server.calls).toContain('POST /api/play/2');
    expect(chip('Tune KEXP 90.3, Seattle')).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('the signal map, stopped', () => {
  it('keeps the pins and times and moves nothing', () => {
    const { container } = show('stopped');
    expect(route(container)).toBeNull();
    expect(rings(container)).toBeNull();
    expect(words(container)).toBe('Nothing is playing. Tap a station to bring it in.');
    expect(container.querySelectorAll('.map-chip[aria-pressed="true"]')).toHaveLength(0);
    expect(container.querySelector('[aria-current]')).toBeNull();
    // The house and everyone's faint way there stay.
    expect(container.querySelector('.map-house')).not.toBeNull();
    expect(container.querySelectorAll('.map-faint')).toHaveLength(13);
  });
});

describe('the signal map, tuning', () => {
  it('draws the route to the station the house is switching to, with no rings yet', () => {
    const { container } = show('switching');
    expect(route(container)).toHaveAttribute('data-to', '7');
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
    expect(route(container)).toHaveAttribute('data-to', '2');
    expect(route(container)).toHaveAttribute('data-state', 'tuning');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    expect(route(container)).toHaveAttribute('data-state', 'playing');
    expect(rings(container)).toHaveAttribute('data-rings', '2');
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
    expect(route(container)).toHaveAttribute('data-to', '7');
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
    expect(container.querySelectorAll('.map-chip')).toHaveLength(13);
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
    expect(container.querySelector('.map-label')).toHaveTextContent('Far off');
    expect(words(container)).toContain('Your network puts you near Farville, off this map.');
    expect(route(container)).not.toBeNull();
  });
});

describe('the signal map and what just played', () => {
  const paper = () => screen.queryByRole('region', { name: 'Just played' });

  it('lists the last songs of the station that is on, under the strip', async () => {
    const { container } = show();
    await act(async () => {});
    const list = paper() as HTMLElement;
    expect(within(list).getByRole('heading')).toHaveTextContent('The Current: just played');
    expect(within(list).getAllByRole('listitem')).toHaveLength(JUST_PLAYED);
    // beside the map, not in it (map.css says why)
    expect(container.querySelector('.map')?.nextElementSibling).toContainElement(list);
  });

  it('has no list when nothing plays', async () => {
    show('stopped');
    await act(async () => {});
    expect(paper()).toBeNull();
  });

  it('leaves the list to the side panel of a wide window', async () => {
    const { store, server } = createSampleStore({ set: 'house', clock: () => NOW });
    render(
      <OnAirProvider store={store}>
        <MapScreen quiet />
      </OnAirProvider>,
    );
    await act(async () => {});
    expect(paper()).toBeNull();
    expect(server.calls.filter((c) => c.includes('/api/history/'))).toHaveLength(0);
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
    expect(server.calls).not.toContain('POST /api/play/2');
    expect(store.getSnapshot().toast?.message).toBe('The speakers are off or not answering');
  });

  it('leaves a station with no place off the drawing but in the words', () => {
    const set = sampleSet('house');
    const kexp = set.now.stations.find((s) => s.slot === 2);
    if (kexp) kexp.look = null;
    const { container } = show(set);
    expect(container.querySelectorAll('.map-chip')).toHaveLength(12);
    expect(screen.getByText('KEXP 90.3, Seattle')).toBeInTheDocument();
  });

  it('says it is loading before the first answer', () => {
    const { container } = show('house', { ask: true, latencyMs: 60_000 });
    expect(words(container)).toBe('Loading the map...');
  });
});
