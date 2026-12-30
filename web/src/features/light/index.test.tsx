import { act, render, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { StationRow } from '../../api';
import { createSampleStore, OnAirProvider, OnAirSample } from '../../api';
import { stubMedia } from '../../theme/testMedia';
import { TUNE_MIN_MS } from '../tuning';
import Light from './index';
import { type LightInput, pulseOf, readLight } from './state';

const sign = () => {
  const el = document.querySelector('.light');
  if (!el) throw new Error('no sign drawn');
  return el as HTMLElement;
};
const heard = () => sign().querySelector('.visually-hidden')?.textContent;

/** A switch is shown for at least the tuning-in motion's shortest (#81). */
const LANDED = { timeout: TUNE_MIN_MS + 1000 };

function lightOn(set: Parameters<typeof OnAirSample>[0]['set'], props = {}) {
  return render(
    <OnAirSample set={set}>
      <Light {...props} />
    </OnAirSample>,
  );
}

describe('which state each sample set shows', () => {
  it('house: lit in The Current, with its own pulse', () => {
    lightOn('house');
    expect(sign()).toHaveAttribute('data-state', 'lit');
    expect(heard()).toBe('On air: The Current');
    const tube = sign().querySelector('.light-tube');
    expect(tube).toHaveAttribute('data-pulse', 'breathe');
    expect(sign().style.getPropertyValue('--light-period')).toBe('2.6s');
    expect(sign().style.getPropertyValue('--st-neon')).toContain('128');
  });

  it('phone: lit in KEXP, because this phone plays it', () => {
    lightOn('phone');
    expect(sign()).toHaveAttribute('data-state', 'lit');
    expect(heard()).toBe('On air: KEXP 90.3');
    expect(sign().querySelector('.light-tube')).toHaveAttribute('data-pulse', 'beat');
    expect(sign().style.getPropertyValue('--light-period')).toBe('1.4s');
  });

  it('stopped: dark, no pulse, no glow', () => {
    lightOn('stopped');
    expect(sign()).toHaveAttribute('data-state', 'dark');
    expect(heard()).toBe('Off air');
    expect(sign().querySelector('.light-tube')).not.toHaveAttribute('data-pulse');
    expect(sign().style.getPropertyValue('--st-glow')).toBe('transparent');
  });

  it('switching: warming, in the colour of the station being tuned', () => {
    lightOn('switching');
    expect(sign()).toHaveAttribute('data-state', 'warming');
    expect(heard()).toBe('Tuning in: WYEP 91.3');
    expect(sign().style.getPropertyValue('--st-neon')).toContain('225');
    expect(sign().querySelector('.light-tube')).not.toHaveAttribute('data-pulse');
  });

  it('a steady station is lit with no pulse', async () => {
    const s = createSampleStore({ set: 'house' });
    render(
      <OnAirProvider store={s.store}>
        <Light />
      </OnAirProvider>,
    );
    await act(() => s.store.getSnapshot().actions.play(9));
    await waitFor(() => expect(heard()).toBe('On air: WUNC 91.5'), LANDED);
    expect(sign()).toHaveAttribute('data-state', 'lit');
    expect(sign().querySelector('.light-tube')).not.toHaveAttribute('data-pulse');
  });
});

describe('the glow of the pulse', () => {
  it('lies beside the tube and never in it, with the same pulse', () => {
    // Inside it, both moving, the page works out its styles on every frame.
    lightOn('house');
    const glow = sign().querySelector('.light-tube + .light-glow');
    expect(glow).toHaveAttribute('data-pulse', 'breathe');
    expect(sign().querySelector('.light-tube')?.childElementCount).toBe(0);
  });

  it('has none when nothing plays', () => {
    lightOn('stopped');
    expect(sign().querySelector('.light-glow')).not.toHaveAttribute('data-pulse');
  });
});

describe('the warming prop', () => {
  it('true forces warming, false never warms', () => {
    const { unmount } = lightOn('house', { warming: true });
    expect(sign()).toHaveAttribute('data-state', 'warming');
    unmount();
    lightOn('switching', { warming: false });
    expect(sign()).toHaveAttribute('data-state', 'lit');
  });
});

describe('one switch after another', () => {
  it('has the glow of one tuning at a time, and none when it is over', async () => {
    const { store } = createSampleStore({ set: 'house' });
    const { container } = render(
      <OnAirProvider store={store}>
        <Light />
      </OnAirProvider>,
    );
    const glows = () => container.querySelectorAll('.tune-spill, .tune-rays').length;
    for (const slot of [3, 1, 3]) {
      await act(async () => void store.getSnapshot().actions.play(slot));
      expect(glows()).toBe(2);
      await waitFor(() => expect(glows()).toBe(0), { timeout: TUNE_MIN_MS + 2500 });
    }
  }, 15_000);
});

describe('what a screen reader hears', () => {
  it('is one polite live region, and the picture itself is hidden from it', () => {
    lightOn('house');
    expect(sign()).toHaveAttribute('aria-live', 'polite');
    expect(sign().querySelector('.light-sign')).toHaveAttribute('aria-hidden', 'true');
    expect(heard()).not.toContain('\u2014');
  });

  it('changes once per change, not on every poll', async () => {
    const s = createSampleStore({ set: 'house' });
    render(
      <OnAirProvider store={s.store}>
        <Light />
      </OnAirProvider>,
    );
    const words = sign().querySelector('.visually-hidden') as HTMLElement;
    const seen: string[] = [];
    const watch = new MutationObserver(() => seen.push(words.textContent ?? ''));
    watch.observe(words, { childList: true, characterData: true, subtree: true });

    for (let i = 0; i < 3; i++) await act(() => s.store.getSnapshot().actions.refresh());
    expect(watch.takeRecords()).toHaveLength(0);
    expect(seen).toEqual([]);

    await act(() => s.store.getSnapshot().actions.play(3));
    await waitFor(() => expect(words.textContent).toBe('On air: KEXP 90.3'), LANDED);
    await act(() => s.store.getSnapshot().actions.refresh());
    await act(() => s.store.getSnapshot().actions.refresh());
    watch.disconnect();
    // one change to the new station (the switch itself may add a "Tuning in" step first)
    expect(seen.at(-1)).toBe('On air: KEXP 90.3');
    expect(seen.filter((w) => w === 'On air: KEXP 90.3')).toHaveLength(1);
  });
});

describe('reduce motion', () => {
  it('holds the sign still when the device asks', () => {
    stubMedia({ '(prefers-reduced-motion: reduce)': true });
    lightOn('house');
    expect(sign()).toHaveAttribute('data-still', 'true');
    expect(sign()).toHaveAttribute('data-state', 'lit');
  });

  it('moves otherwise, and the still prop wins', () => {
    stubMedia({});
    const { unmount } = lightOn('house');
    expect(sign()).toHaveAttribute('data-still', 'false');
    unmount();
    lightOn('house', { still: true });
    expect(sign()).toHaveAttribute('data-still', 'true');
  });
});

describe('readLight and pulseOf, on hand-made answers', () => {
  const row = (extra: Partial<StationRow>) =>
    ({ slot: 5, name: 'X', playing: false, tuning: false, look: null, ...extra }) as StationRow;
  const base: LightInput = {
    phone: { slot: null, status: 'stopped' },
    stations: [],
    playing: null,
    switching: null,
    starting: false,
    place: 'house',
    cast: {
      there: false,
      phase: 'off',
      tv: null,
      status: null,
      name: null,
      note: null,
      volume: null,
    },
    leader: null,
  };

  it('the leader loading a stream is warming', () => {
    const r = readLight({
      ...base,
      starting: true,
      leader: { ip: '', name: 'b', ok: true, leader: true, slot: 5 },
      stations: [row({})],
    });
    expect(r.state).toBe('warming');
    expect(r.say).toBe('Tuning in: X');
  });

  it('a switch is not warming on This phone', () => {
    expect(readLight({ ...base, place: 'phone', switching: { slot: 15, name: 'X' } }).state).toBe(
      'dark',
    );
  });

  it('a stream paused on this phone is dark and says so, and only there', () => {
    const playing = row({ playing: true });
    const phone = { slot: 5, status: 'paused' } as const;
    const paused = readLight({ ...base, place: 'phone', phone, playing });
    expect(paused).toEqual({ state: 'dark', station: null, say: 'Paused: X' });
    // the house is what counts on the Mac's page, whatever this phone holds
    expect(readLight({ ...base, place: 'house', phone, playing }).say).toBe('On air: X');
    const resumed = { slot: 5, status: 'playing' } as const;
    expect(readLight({ ...base, place: 'phone', phone: resumed, playing }).state).toBe('lit');
  });

  it('a pulse with no period, or of an unknown kind, holds steady', () => {
    const look = (kind: string, period: number | null) =>
      row({
        look: { hue: 1, lightness: 0.7, pulse: { kind, period }, lat: 0, lon: 0, zone: 'UTC' },
      });
    expect(pulseOf(look('beat', null))).toBeNull();
    expect(pulseOf(look('beat', 0))).toBeNull();
    expect(pulseOf(look('wobble', 2))).toBeNull();
    expect(pulseOf(look('steady', null))).toBeNull();
    expect(pulseOf(look('swing', 1.7))).toEqual({ kind: 'swing', period: 1.7 });
    expect(pulseOf(null)).toBeNull();
  });
});
