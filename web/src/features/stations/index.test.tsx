import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createSampleStore,
  LOCAL_SLOT,
  OnAirProvider,
  type SampleSetName,
  type SampleStoreOptions,
  type StationRow,
  sampleSet,
} from '../../api';
import { Shell } from '../../shell/Shell';
import { CHOOSE } from '../../stories/lines';
import Stations from './index';
import { lineOf, wallOf } from './wall';
import { FAILED, FOLD, GROUPS, INSTEAD, introduction, LOCAL, SORT, TITLE } from './words';

const trouble = vi.hoisted(() => ({ station: '' }));
vi.mock('../../stories', async (real) => {
  const stories = await real<typeof import('../../stories')>();
  return {
    ...stories,
    loadStory: (name: string) =>
      name === trouble.station ? Promise.reject(new Error('away')) : stories.loadStory(name),
  };
});

beforeEach(() => {
  trouble.station = '';
});
afterEach(() => {
  window.history.replaceState(null, '', '/');
});

function show(
  set: SampleSetName = 'phone',
  options: SampleStoreOptions = {},
  props: Parameters<typeof Stations>[0] = {},
) {
  const s = createSampleStore({ set, ...options });
  const view = render(
    <OnAirProvider store={s.store}>
      <Stations {...props} />
    </OnAirProvider>,
  );
  return { ...s, ...view };
}

const lineup = sampleSet('hosted').now.stations.map((st) => st.name);
const names = () =>
  screen
    .getAllByRole('listitem')
    .filter((li) => li.classList.contains('stations-row'))
    .map((li) => within(li).getByRole('heading').textContent);
const nameKey = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });
const row = (name: string) => nameKey(name).closest('li') as HTMLElement;
const settle = () => act(async () => {});

describe('the wall', () => {
  it('has every station on the deck, once, with its city and its line', () => {
    show();
    expect(names()).toHaveLength(lineup.length);
    for (const st of sampleSet('phone').now.stations) {
      expect(row(st.name)).toHaveTextContent(st.city);
      expect(row(st.name)).toHaveTextContent(lineOf(st.name) as string);
    }
  });

  const inOrder = () => names().map((n) => lineup.find((name) => n?.startsWith(name)));
  const sort = () => screen.getByRole('button', { name: SORT });

  it('opens in the deck’s own order, with no groups', () => {
    show();
    expect(inOrder()).toEqual(lineup);
    expect(sort()).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByText('Anything can happen')).toBeNull();
  });

  it('is sorted by mood with one tap, in the deck’s order inside each, and back with another', () => {
    show();
    fireEvent.click(sort());
    expect(sort()).toHaveAttribute('aria-pressed', 'true');
    const heads = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(heads).toEqual(GROUPS.map((group) => group.title));
    const deck = (names: readonly string[]) => lineup.filter((name) => names.includes(name));
    expect(inOrder()).toEqual(GROUPS.flatMap((group) => deck(group.stations)));
    expect(names()).toHaveLength(lineup.length);
    fireEvent.click(sort());
    expect(inOrder()).toEqual(lineup);
  });

  it('keeps a story out, and plays nothing, when it is sorted', async () => {
    const { store } = show('stopped');
    const before = store.getSnapshot();
    fireEvent.click(nameKey('KEXP 90.3'));
    await screen.findByRole('link', { name: 'Give to KEXP' });
    const kept = row('KEXP 90.3');
    fireEvent.click(sort());
    expect(row('KEXP 90.3')).toBe(kept);
    expect(nameKey('KEXP 90.3')).toHaveAttribute('aria-expanded', 'true');
    expect(store.getSnapshot().stations.filter((st) => st.playing || st.tuning)).toEqual(
      before.stations.filter((st) => st.playing || st.tuning),
    );
  });

  it('leaves nobody out: a station in no group, with no line, joins the last', () => {
    const stations = [
      { slot: 1, name: 'KEXP 90.3' },
      { slot: 2, name: 'WNEW 1.1' },
      { slot: LOCAL_SLOT, name: 'KCFR 90.1' },
    ] as StationRow[];
    expect(wallOf(stations, true).map((g) => [g.title, g.stations.map((s) => s.name)])).toEqual([
      ['New records', ['KEXP 90.3']],
      ['One of each', ['WNEW 1.1']],
    ]);
    expect(wallOf(stations, false)[0]?.stations).toHaveLength(2);

    const set = sampleSet('phone');
    const [st] = set.now.stations;
    if (!st) throw new Error('no stations');
    st.name = 'WNEW 1.1';
    show('phone', { set });
    expect(screen.getByRole('heading', { name: /^WNEW 1.1/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^WNEW 1.1/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Play WNEW 1.1' })).toBeInTheDocument();
  });

  it('puts no station in two groups, and offers no line for one that has no story', () => {
    const all = GROUPS.flatMap((group) => group.stations);
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual(Object.keys(CHOOSE).sort());
    for (const name of Object.keys(INSTEAD)) expect(CHOOSE).toHaveProperty([name]);
  });

  it('leaves the local station’s key to the deck, and says what it is only where it is', async () => {
    const set = sampleSet('hosted');
    set.now.state = 'CO';
    const { store } = show('hosted', { set, ask: true });
    await act(async () => store.getSnapshot().actions.refresh());
    expect(store.getSnapshot().stations.at(-1)?.slot).toBe(LOCAL_SLOT);
    expect(screen.queryByText(/KCFR/)).toBeNull();
    expect(screen.getByText(LOCAL)).toBeInTheDocument();
  });

  it('has no search, no filter and no logo', () => {
    const { container } = show();
    expect(container.querySelector('input, select, img')).toBeNull();
    expect(screen.queryByText(LOCAL)).toBeNull();
  });
});

describe('the introduction', () => {
  it('is under 120 words, and says of the lineup only what is so', () => {
    const whole = introduction(lineup, true).join(' ');
    expect(whole.split(/\s+/).length).toBeLessThan(120);
    expect(whole).toContain('One runs mainly on a student fee, and one only on adverts.');
    const without = (gone: string) =>
      introduction(
        lineup.filter((name) => name !== gone),
        true,
      ).join(' ');
    expect(without('WXYC 89.3')).not.toContain('student');
    expect(without('WXYC 89.3')).toContain('One runs only on adverts.');
    expect(without('104.5 Dave FM')).not.toContain('advert');
  });

  it('says nothing of browsers in the house, where the speakers play', () => {
    expect(introduction(lineup, false).join(' ')).not.toContain('browser');
  });
});

describe('the key on a row', () => {
  it('plays that station, and stays pushed in while it plays', async () => {
    const { store } = show('hosted');
    const key = screen.getByRole('button', { name: 'Play WWOZ 90.7' });
    expect(key).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(key);
    await waitFor(() => expect(store.getSnapshot().playing?.name).toBe('WWOZ 90.7'));
    expect(within(row('WWOZ 90.7')).getByRole('button', { pressed: true })).toBe(key);
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1);
  });

  it('says why when it cannot', () => {
    const { store, server } = show('no-speakers');
    const key = screen.getByRole('button', { name: 'Play WWOZ 90.7' });
    expect(key).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(key);
    expect(store.getSnapshot().toast?.message).toBe('The speakers are off or not answering');
    expect(server.calls.filter((c) => c.startsWith('POST'))).toEqual([]);
  });
});

describe('a story', () => {
  it('comes out from under the name, with the station’s site and giving page, and plays nothing', async () => {
    const { store } = show();
    const before = store.getSnapshot().playingSlot;
    fireEvent.click(nameKey('WFMU 91.1'));
    expect(nameKey('WFMU 91.1')).toHaveAttribute('aria-expanded', 'true');
    const give = await screen.findByRole('link', { name: 'Give to WFMU' });
    expect(give).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('link', { name: 'wfmu.org' })).toHaveAttribute(
      'href',
      'https://wfmu.org',
    );
    expect(screen.getByRole('heading', { name: 'Who pays', level: 4 })).toBeInTheDocument();
    expect(row('WFMU 91.1')).toHaveAttribute('data-open', 'true');
    expect(store.getSnapshot().playingSlot).toBe(before);
  });

  it('goes back from the name or from its foot, out of reach, and hands the focus to the name', async () => {
    show();
    fireEvent.click(nameKey('WFMU 91.1'));
    fireEvent.click(await screen.findByRole('button', { name: FOLD }));
    expect(nameKey('WFMU 91.1')).toHaveFocus();
    expect(nameKey('WFMU 91.1')).toHaveAttribute('aria-expanded', 'false');
    expect(row('WFMU 91.1').querySelector('.stations-fold')).toHaveAttribute('inert');
    fireEvent.click(nameKey('WFMU 91.1'));
    expect(row('WFMU 91.1').querySelector('.stations-fold')).not.toHaveAttribute('inert');
  });

  it('is fetched as the finger comes down, and shows nothing yet', async () => {
    show();
    fireEvent.pointerDown(nameKey('KEXP 90.3'));
    await waitFor(() => expect(row('KEXP 90.3').querySelector('.stations-fold')).not.toBeNull());
    expect(row('KEXP 90.3')).toHaveAttribute('data-open', 'false');
  });

  it('says so when it cannot be had, and is asked for again the next time', async () => {
    trouble.station = 'KEXP 90.3';
    show();
    fireEvent.click(nameKey('KEXP 90.3'));
    expect(await screen.findByText(FAILED)).toBeInTheDocument();
    fireEvent.click(nameKey('KEXP 90.3'));
    trouble.station = '';
    fireEvent.click(nameKey('KEXP 90.3'));
    expect(await screen.findByRole('link', { name: 'Give to KEXP' })).toBeInTheDocument();
  });
});

describe('with no answer', () => {
  it('has its introduction, and says it is looking', async () => {
    const set = sampleSet('hosted');
    set.now.stations = [];
    show('hosted', { set });
    await settle();
    expect(screen.getByText(/A computer did not pick these/)).toBeInTheDocument();
    expect(screen.getByText('Looking for the stations...')).toBeInTheDocument();
    // What depends on the lineup keeps its room, unsaid (stations.css hides it).
    expect(screen.getByText(/One runs mainly on a student fee/)).toHaveClass('is-unsaid');
  });
});

describe('in the page', () => {
  it('covers the deck, and Back leads to it', () => {
    window.location.hash = '#/stations';
    const { store } = createSampleStore({ set: 'phone' });
    render(
      <OnAirProvider store={store}>
        <Shell />
      </OnAirProvider>,
    );
    expect(screen.getByRole('region', { name: TITLE })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the deck' })).toHaveAttribute('href', '#/');
  });
});
