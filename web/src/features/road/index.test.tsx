import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createSampleStore,
  type Look,
  OnAirProvider,
  type SampleSet,
  type SampleSetName,
  type SampleStoreOptions,
  type Station,
  sampleSet,
} from '../../api';
import { airOf } from '../screensaver/air';
import RoadTrip from './index';
import { type Bike, spotOf } from './places';

const roads = vi.hoisted(() => ({ theLand: vi.fn(), askRoads: vi.fn() }));
vi.mock('./packed', () => ({ askRoads: roads.askRoads }));
vi.mock('./roads', () => ({ theLand: roads.theLand, breathe: () => Promise.resolve() }));

/** 21 Dec 2026, 18:17 UTC. */
const NOW = Date.UTC(2026, 11, 21, 18, 17) / 1000;

async function show(
  set: SampleSetName | SampleSet = 'hosted',
  { from, ...options }: SampleStoreOptions & { from?: Bike } = {},
) {
  const s = createSampleStore({ set, clock: () => NOW, ...options });
  const view = render(
    <OnAirProvider store={s.store}>
      <RoadTrip from={from} />
    </OnAirProvider>,
  );
  return { ...s, ...view, map: await screen.findByRole('application') };
}
/** The Drop joined after the sample was recorded, and `air.ts` has no figure for its reach. */
function withTheDrop(): SampleSet {
  const set = sampleSet('hosted');
  const [like] = set.now.stations as [Station];
  const look = { ...(like.look as Look), lat: 39.74, lon: -104.99 };
  set.now.stations.push({ ...like, slot: 18, name: 'The Drop 104.7', city: 'Denver', look });
  return set;
}
const big = (c: HTMLElement) => c.querySelector('.road-tune') as HTMLElement;
const at = (lat: number, lon: number) => ({ from: { ...spotOf(lat, lon), turn: 0 } });
/** Nothing plays, and the listener is there. */
function livingAt(lat: number, lon: number): SampleSet {
  const set = sampleSet('stopped');
  set.now.listener = { lat, lon, city: 'Home' };
  return set;
}

beforeEach(() => {
  roads.askRoads.mockResolvedValue('');
  roads.theLand.mockReturnValue(new Promise(() => {}));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the road trip', () => {
  it('opens in Chapel Hill, with its three stations on the keys', async () => {
    const { container } = await show('hosted');
    expect(big(container)).toHaveTextContent('Tune WXYC');
    expect(big(container)).toHaveTextContent('Chapel Hill');
    expect(screen.getByRole('button', { name: /^Tune WUNC/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Tune WNCU/ })).toBeInTheDocument();
  });

  it('opens at the station that plays, with its key held down', async () => {
    const { container } = await show('house');
    expect(big(container)).toHaveTextContent(/^The Current/);
    expect(big(container)).toHaveAttribute('aria-pressed', 'true');
  });

  it('starts whole when it comes before its stations do', async () => {
    // The screen itself is here already: the test before this one asked for it.
    const box = { width: 390, height: 500, left: 0, top: 0, right: 390, bottom: 500, x: 0, y: 0 };
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(box as DOMRect);
    const { container, map } = await show('house', { ask: true, latencyMs: 100 });
    expect(big(container)).toHaveTextContent(/^The Current/);
    expect((map as HTMLCanvasElement).width).toBe(390);
    fireEvent.keyDown(map, { key: 'ArrowRight' });
    expect(fireEvent.keyDown(map, { key: 'Escape' })).toBe(false);
  });

  it('opens at home when nothing plays', async () => {
    const { container } = await show(livingAt(47.6, -122.3));
    expect(big(container)).toHaveTextContent('Tune KEXP');
  });

  it('opens there again, not where the bike was left', async () => {
    const first = await show(livingAt(47.6, -122.3));
    fireEvent.click(screen.getByRole('button', { name: /^Tune KEXP/ }));
    fireEvent.keyDown(first.map, { key: 'ArrowRight' });
    await waitFor(() => expect(big(first.container)).toHaveTextContent('Ride to KEXP'), {
      timeout: 4000,
    });
    first.unmount();
    const { container } = await show(livingAt(47.6, -122.3));
    expect(big(container)).toHaveTextContent('Tune KEXP');
  });

  it('goes home when home comes late, but not once somebody has touched anything', async () => {
    const late = async (before: (map: HTMLElement) => void) => {
      const set = livingAt(47.6, -122.3);
      const home = set.now.listener;
      set.now.listener = null;
      const s = await show(set);
      expect(big(s.container)).toHaveTextContent('Tune WXYC');
      before(s.map);
      s.server.state.now.listener = home;
      await act(() => s.store.getSnapshot().actions.refresh());
      expect(s.store.getSnapshot().listener).toEqual(home);
      // The card is written with the next picture.
      await act(() => new Promise((done) => setTimeout(done, 100)));
      const said = big(s.container).textContent;
      s.unmount();
      return said;
    };
    expect(await late(() => {})).toContain('Tune KEXP');
    expect(
      await late((map) => {
        fireEvent.pointerDown(map, { pointerId: 1, clientX: 100, clientY: 100 });
        fireEvent.pointerUp(map, { pointerId: 1, clientX: 100, clientY: 100 });
      }),
    ).not.toContain('KEXP');
  });

  it('stays where it is when a station is tuned', async () => {
    const { container, store } = await show(livingAt(47.6, -122.3));
    const far = store.getSnapshot().stations.find((st) => st.name.startsWith('WXPN'));
    await act(() => store.getSnapshot().actions.play(far?.slot ?? 0));
    await waitFor(() => expect(store.getSnapshot().playing?.name).toMatch(/^WXPN/));
    expect(big(container)).toHaveTextContent('Tune KEXP');
  });

  it('has a key with its face for a station whose reach nobody has looked up', async () => {
    const { container } = await show(withTheDrop(), at(39.8, -104.95));
    expect(airOf('The Drop 104.7').km).toBeUndefined();
    expect(big(container)).toHaveTextContent('Tune The Drop');
    expect(big(container)).toHaveTextContent('Denver');
    expect(big(container).querySelector('.saver-face svg')).toBeInTheDocument();
  });

  it('names every station of the page to a screen reader', async () => {
    const { store } = await show('hosted');
    const list = screen.getByRole('list', { name: 'Every station on the map' });
    const placed = store.getSnapshot().stations.filter((s) => s.look?.lat !== undefined);
    expect(list.children).toHaveLength(placed.length);
  });

  it('tunes by the key', async () => {
    const { server } = await show('house', at(35.86, -78.98));
    fireEvent.click(screen.getByRole('button', { name: /^Tune WUNC/ }));
    await waitFor(() =>
      expect(server.calls.filter((call) => call.startsWith('POST /api/play/'))).toHaveLength(1),
    );
    const key = screen.getByRole('button', { name: /^Tune WUNC/ });
    await waitFor(() => expect(key).toHaveAttribute('aria-pressed', 'true'), { timeout: 4000 });
  });

  it('changes nothing that plays by a touch or a ride', async () => {
    const { map, store } = await show('house');
    const playing = store.getSnapshot().playing?.name;
    expect(playing).toBeTruthy();
    fireEvent.pointerDown(map, { pointerId: 1, clientX: 195, clientY: 250 });
    fireEvent.pointerMove(map, { pointerId: 1, clientX: 260, clientY: 200 });
    fireEvent.pointerUp(map, { pointerId: 1, clientX: 260, clientY: 200 });
    fireEvent.keyDown(map, { key: 'ArrowLeft' });
    fireEvent.keyUp(map, { key: 'ArrowLeft' });
    await new Promise((done) => setTimeout(done, 300));
    expect(store.getSnapshot().playing?.name).toBe(playing);
  });

  it('leads on where nobody is in reach, and Enter means the same as the big key', async () => {
    const { container, map, store } = await show('hosted', at(47.6, -121.4));
    expect(big(container)).toHaveTextContent('Ride to KEXP');
    expect(screen.getByText('Nobody in reach here')).toBeInTheDocument();
    fireEvent.keyDown(map, { key: 'Enter' });
    await waitFor(() => expect(big(container)).toHaveTextContent('Tune KEXP'), { timeout: 4000 });
    expect(store.getSnapshot().playing).toBeNull();
    fireEvent.keyDown(map, { key: 'Enter' });
    await waitFor(() => expect(store.getSnapshot().playing?.name).toMatch(/^KEXP/));
  });

  it('takes Escape for itself only while it is down on the road', async () => {
    const { map } = await show('hosted');
    expect(fireEvent.keyDown(map, { key: 'Escape' })).toBe(true);
    fireEvent.keyDown(map, { key: 'ArrowRight' });
    fireEvent.keyUp(map, { key: 'ArrowRight' });
    expect(fireEvent.keyDown(map, { key: 'Escape' })).toBe(false);
    expect(fireEvent.keyDown(map, { key: 'Escape' })).toBe(true);
  });

  it('can be ridden before its roads come, says when they are late, and asks again', async () => {
    await show('hosted');
    expect(screen.queryByText(/The roads/)).toBeNull();
    await waitFor(() => expect(screen.getByText('The roads are on their way.')).toBeVisible(), {
      timeout: 3000,
    });
  });

  it('says that they did not come, and asks again', async () => {
    roads.theLand.mockRejectedValueOnce(new Error('offline'));
    await show('hosted');
    const again = await screen.findByRole('button', { name: 'Try again' });
    const by = (x: number, y: number) => ({ x, y });
    roads.theLand.mockResolvedValueOnce({ by });
    await act(async () => {
      fireEvent.click(again);
    });
    await waitFor(() => expect(screen.queryByText(/The roads/)).toBeNull());
  });
});
