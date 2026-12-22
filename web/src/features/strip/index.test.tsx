import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createClient,
  createSampleAudio,
  createSampleServer,
  createSampleStore,
  createStore,
  OnAirProvider,
  OnAirSample,
  type SampleSetName,
  sampleSet,
} from '../../api';
import { TUNE_MIN_MS } from '../tuning';
import Strip from './index';
import { announcement, markOf, mmss, showLine } from './words';

function strip(set: SampleSetName, node: ReactNode = <Strip />) {
  return render(<OnAirSample set={set}>{node}</OnAirSample>);
}

const SONG = '1994 - Boom Bap';
const ARTIST = 'Wyclef Jean';
const region = () => screen.getByRole('region', { name: 'Now playing' });

describe('strip: playing', () => {
  it('says the station, the song, the artist and the quality', () => {
    strip('house');
    const r = region();
    expect(r).toHaveAttribute('data-state', 'playing');
    expect(r).toHaveTextContent('The Current');
    expect(r).toHaveTextContent('Minneapolis');
    expect(r).toHaveTextContent(SONG);
    expect(r).toHaveTextContent(ARTIST);
    expect(r).toHaveTextContent('128k AAC');
  });

  it('shows the listener count as a bare number, and where the sound goes', () => {
    strip('house');
    expect(screen.getByLabelText(/listening$/)).toHaveTextContent(/^\d+ in$/);
    expect(region()).not.toHaveTextContent('sample');
    expect(region()).toHaveTextContent(/house/i);
  });

  it('says This phone when the sound goes to the phone', () => {
    strip('phone');
    expect(region()).toHaveTextContent('KEXP');
    expect(region()).toHaveTextContent(/phone/i);
  });

  it('opens Last 10 from the whole strip', () => {
    strip('house');
    expect(screen.getByRole('link', { name: /Open its last 10/ })).toHaveAttribute(
      'href',
      '#/last10',
    );
  });
});

describe('strip: progress by the server clock', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('measures from the song start on the server clock and moves as time passes', () => {
    // The server's clock is an hour ahead of this phone's: the bar still follows the server.
    const phoneNow = () => Date.now() / 1000;
    vi.setSystemTime(1_800_000_000_000);
    const server = createSampleServer({ set: 'house', clock: phoneNow });
    const seed = server.seed();
    seed.now.now = phoneNow() + 3600;
    seed.now.updated = seed.now.now;
    const st = seed.now.stations.find((s) => s.slot === 4);
    if (!st) throw new Error('no slot 4');
    st.started = seed.now.now - 60;
    st.duration = 240;
    const store = createStore({
      client: createClient({ fetch: server.fetch }),
      audio: createSampleAudio(),
      storage: null,
      poll: false,
      clock: phoneNow,
      initial: { mode: 'house', phone: { slot: null, status: 'stopped' } },
      seed,
    });
    render(
      <OnAirProvider store={store}>
        <Strip />
      </OnAirProvider>,
    );
    const bar = () => screen.getByRole('progressbar', { name: 'Song progress' });
    expect(bar()).toHaveAttribute('aria-valuemax', '240');
    expect(Number(bar().getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(59);
    expect(Number(bar().getAttribute('aria-valuenow'))).toBeLessThanOrEqual(61);
    expect(region()).toHaveTextContent(/1:0\d \/ 4:00/);
    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(Number(bar().getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(89);
    expect(region()).toHaveTextContent(/1:[3]\d \/ 4:00/);
    store.destroy();
  });
});

describe('strip: no timing', () => {
  it('has no bar for a station with no timing, and no empty one either', () => {
    const set = sampleSet('house');
    const st = set.now.stations.find((s) => s.slot === 4);
    if (st) {
      delete st.started;
      delete st.duration;
    }
    render(
      <OnAirSample set={set}>
        <Strip />
      </OnAirSample>,
    );
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(region().querySelector('.strip-bar')).toBeNull();
    expect(region()).toHaveTextContent(SONG);
  });

  it('has no bar for a programme, and says its name once on the song line', () => {
    const set = sampleSet('house');
    for (const d of set.now.devices ?? []) if (d.leader) d.slot = 5;
    render(
      <OnAirSample set={set}>
        <Strip />
      </OnAirSample>,
    );
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(region()).toHaveAttribute('data-state', 'playing');
    expect(region()).toHaveTextContent('WXPN');
  });

  it('draws no bar when the playing row is stale', () => {
    const set = sampleSet('stale');
    const st = set.now.stations.find((s) => s.slot === 4);
    if (st) st.stale = true;
    render(
      <OnAirSample set={set}>
        <Strip />
      </OnAirSample>,
    );
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(region()).toHaveTextContent('Feed is late');
  });
});

describe('strip: stopped', () => {
  it('folds to one line and says nothing is playing', () => {
    strip('stopped');
    const r = region();
    expect(r).toHaveAttribute('data-state', 'stopped');
    expect(r).toHaveTextContent('Nothing playing');
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(r).not.toHaveTextContent('Minneapolis');
  });

  it('opens again when something plays, and folds when it stops', async () => {
    const { store } = createSampleStore({ set: 'stopped' });
    render(
      <OnAirProvider store={store}>
        <Strip />
      </OnAirProvider>,
    );
    expect(region()).toHaveAttribute('data-state', 'stopped');
    await act(async () => {
      await store.getSnapshot().actions.play(4);
    });
    // The tuning-in motion (#81) holds a switch for at least its shortest.
    await waitFor(() => expect(region()).toHaveAttribute('data-state', 'playing'), {
      timeout: TUNE_MIN_MS + 1000,
    });
    expect(region()).toHaveTextContent('The Current');
    await act(async () => {
      await store.getSnapshot().actions.stop();
    });
    expect(region()).toHaveAttribute('data-state', 'stopped');
    expect(region()).toHaveTextContent('Last: The Current');
    store.destroy();
  });
});

describe('strip: tuning', () => {
  it('shows the station being tuned to and offers the sweep slot', () => {
    strip('switching', <Strip sweep={<b>SWEEP</b>} />);
    const r = region();
    expect(r).toHaveAttribute('data-state', 'tuning');
    expect(r).toHaveTextContent('WYEP');
    expect(r).toHaveTextContent('Tuning in');
    expect(r.querySelector('[data-slot="strip-sweep"]')).toHaveTextContent('SWEEP');
  });

  it('keeps the sweep slot empty when not tuning', () => {
    strip('house', <Strip sweep={<b>SWEEP</b>} />);
    expect(region().querySelector('[data-slot="strip-sweep"]')).toBeEmptyDOMElement();
  });
});

describe('strip: announced once per song', () => {
  it('keeps the same words for a whole song, and changes them for the next', () => {
    const st = { name: 'The Current', title: 'Song A', artist: 'Band', kind: undefined };
    expect(announcement('playing', st)).toBe(announcement('playing', { ...st }));
    expect(announcement('playing', st)).not.toBe(
      announcement('playing', { ...st, title: 'Song B' }),
    );
    expect(announcement('playing', st)).toBe('Now playing Song A by Band on The Current');
  });

  it('leaves tuning and stopping to the ON AIR light, so neither is read twice', () => {
    const st = { name: 'The Current', title: 'Song A', artist: 'Band', kind: undefined };
    expect(announcement('tuning', st)).toBe('');
    expect(announcement('stopped', null)).toBe('');
  });

  it('is a polite status, and does not change as the progress ticks', () => {
    vi.useFakeTimers();
    try {
      strip('house');
      const live = region().querySelector('[aria-live="polite"]');
      if (!live) throw new Error('no live region');
      expect(live).toHaveAttribute('aria-live', 'polite');
      const first = live.textContent;
      expect(first).toContain(SONG);
      act(() => {
        vi.advanceTimersByTime(20_000);
      });
      expect(live.textContent).toBe(first);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('strip: logo', () => {
  it('keeps the drawn mark until the picture has loaded, and after it fails', () => {
    strip('house');
    const logo = region().querySelector('.strip-logo');
    const img = logo?.querySelector('img');
    if (!logo || !img) throw new Error('no logo');
    expect(logo).toHaveTextContent('TC');
    fireEvent.load(img);
    expect(logo).not.toHaveTextContent('TC');
    expect(img).toHaveAttribute('data-loaded', 'true');
  });

  it('falls back to the mark when the picture will not load', () => {
    strip('house');
    const logo = region().querySelector('.strip-logo');
    const img = logo?.querySelector('img');
    if (!logo || !img) throw new Error('no logo');
    fireEvent.error(img);
    expect(logo.querySelector('img')).toBeNull();
    expect(logo).toHaveTextContent('TC');
  });
});

describe('strip: words', () => {
  it('formats times', () => {
    expect(mmss(0)).toBe('0:00');
    expect(mmss(127.9)).toBe('2:07');
    expect(mmss(-4)).toBe('0:00');
  });

  it('makes a mark for a station with no logo', () => {
    expect(markOf('The Current')).toBe('TC');
    expect(markOf('KUTX')).toBe('KU');
    expect(markOf('WYEP 91.3')).toBe('WY');
    expect(markOf('104.5 Dave FM')).toBe('DF');
  });

  it('writes the foot line from the show and what follows', () => {
    const st = sampleSet('house').now.stations.find((s) => s.slot === 4);
    if (!st) throw new Error('no slot 4');
    expect(showLine({ ...st, on_now: undefined, up_next: undefined, show: undefined })).toBe('');
    expect(
      showLine({
        ...st,
        on_now: { start: 0, end: 4_000_000_000, title: 'Radio Heartland' },
        up_next: { start: 4_000_000_000, title: 'The Local Show' },
      }),
    ).toMatch(/^Radio Heartland\. Until .*, then The Local Show$/);
  });
});
