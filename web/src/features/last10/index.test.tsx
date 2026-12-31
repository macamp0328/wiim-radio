import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  createClient,
  createSampleAudio,
  createSampleStore,
  createStore,
  OnAirProvider,
  type SampleStore,
} from '../../api';
import { provideSample } from '../../bench/provide';
import bench, { Scene, shows } from './bench';
import Last10, { HINT } from './index';
import { marginTime } from './when';

/** The sheet on a sample store, once the history it asks for has come back. */
async function open(sample: Pick<SampleStore, 'store'>, slot?: string) {
  const view = render(
    <OnAirProvider store={sample.store}>
      <Last10 slot={slot} />
    </OnAirProvider>,
  );
  await settle();
  return view;
}

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 5))));

const rows = () => screen.queryAllByRole('listitem');
const heading = () => screen.getByRole('heading', { level: 2 }).textContent;
/** The sheet has ten ruled lines whatever is on it, so it never changes height. */
const lines = (view: { container: HTMLElement }) =>
  view.container.querySelectorAll('[data-ruled], .last10-try, .last10-row, .last10-blank').length;
const said = (view: { container: HTMLElement }) =>
  view.container.querySelector('[aria-live="polite"]')?.textContent;

describe('last10', () => {
  it('has Share and no Save on each song of the public site', async () => {
    const sample = createSampleStore({ set: 'hosted' });
    await open(sample, '7');
    expect(rows()).toHaveLength(10);
    for (const line of rows()) {
      expect(within(line).getAllByRole('button')).toHaveLength(1);
      expect(within(line).getByRole('button')).toHaveAccessibleName(/^Share /);
    }
    expect(document.body.textContent).not.toMatch(/save/i);
  });

  it('lists the playing station, newest first and marked now, and asks for its history', async () => {
    const sample = createSampleStore();
    await open(sample);
    const playing = sample.store.getSnapshot().playing;
    expect(playing?.slot).toBe(7);
    expect(heading()).toBe('The Current: the last 10');
    expect(rows()).toHaveLength(10);
    expect(document.querySelectorAll('.last10-blank')).toHaveLength(0);
    expect(rows()[0]).toHaveTextContent('now');
    expect(rows()[0]).toHaveTextContent(playing?.title ?? '');
    expect(rows()[1]).not.toHaveTextContent('now');
    expect(rows()[1]?.querySelector('time')).toHaveAttribute('datetime');
    expect(sample.server.calls).toContain('GET /api/history/7');
  });

  it('takes its station from the slot, and saves and shares for that station', async () => {
    const sample = createSampleStore();
    await open(sample, '11');
    expect(heading()).toBe('WYEP 91.3: the last 10');
    expect(sample.server.calls).toContain('GET /api/history/11');
    const row = within(rows()[2] as HTMLElement);
    const title = rows()[2]?.querySelector('.last10-title')?.textContent ?? '';
    await act(async () => {
      fireEvent.click(row.getByRole('button', { name: new RegExp(`^Save ${literal(title)}`) }));
    });
    await settle();
    const saved = sample.server.seed().saved.items.find((s) => s.title === title);
    expect(saved?.station).toBe('WYEP 91.3');
    expect(rows()[2]).toHaveTextContent('(saved)');
    expect(row.getByRole('button', { name: /^Saved: / })).toHaveAttribute('aria-pressed', 'true');
    await act(async () => {
      fireEvent.click(row.getByRole('button', { name: new RegExp(`^Share ${literal(title)}`) }));
    });
    await settle();
    expect(sample.server.calls).toContain('POST /api/share');
  });

  it('keeps the lines it has when the server answers again', async () => {
    const sample = createSampleStore();
    await open(sample);
    const second = rows()[1];
    await act(async () => void (await sample.store.getSnapshot().actions.refresh()));
    await settle();
    expect(rows()[1]).toBe(second);
  });

  it('says so when there is no slot and nothing is playing, and still gives the hint', async () => {
    const sample = createSampleStore({ set: 'stopped' });
    const view = await open(sample);
    expect(heading()).toBe('The last 10');
    expect(said(view)).toBe('Nothing is playing right now.');
    expect(lines(view)).toBe(10);
    expect(rows()).toHaveLength(0);
    expect(view.container.lastElementChild).toHaveTextContent(HINT);
    expect(sample.server.calls.filter((c) => c.includes('history'))).toHaveLength(0);
  });

  it('says so for a slot with no station', async () => {
    const view = await open(createSampleStore(), '99');
    expect(said(view)).toBe('There is no station on that key.');
    expect(lines(view)).toBe(10);
  });

  it('says so when the radio cannot be reached', async () => {
    const store = createStore({
      client: createClient({ fetch: () => Promise.reject(new TypeError('offline')) }),
      audio: createSampleAudio(),
      storage: null,
      poll: false,
    });
    const view = await open({ store });
    await act(async () => void (await store.getSnapshot().actions.refresh()));
    expect(said(view)).toBe('Could not reach the radio.');
    expect(lines(view)).toBe(10);
  });

  it('puts the heading first and the hint last, with the list', async () => {
    const view = await open(createSampleStore());
    expect(view.container.firstElementChild?.tagName).toBe('H2');
    expect(view.container.lastElementChild?.textContent).toBe(HINT);
    expect(HINT).toBe('Hold any station key to see its last 10.');
  });

  it('gives a show no keys, and never calls it a programme', async () => {
    const view = render(
      <Scene slot={9} past={shows}>
        <Last10 slot="9" />
      </Scene>,
    );
    await settle();
    expect(rows()).toHaveLength(5);
    expect(rows()[1]).toHaveTextContent('Fresh Air');
    // (The station's line to choose by is a button of the paper, not of a song.)
    for (const row of rows()) expect(within(row).queryAllByRole('button')).toHaveLength(0);
    expect(view.container.innerHTML.toLowerCase()).not.toMatch(/>[^<]*programme/);
  });

  it('says when nothing is logged yet', async () => {
    const view = render(
      <Scene slot={7} past={() => []}>
        <Last10 />
      </Scene>,
    );
    await settle();
    expect(said(view)).toBe('Nothing logged yet.');
    expect(lines(view)).toBe(10);
  });

  it('says it is looking until the list comes', async () => {
    const view = render(
      <Scene slot={7} past="never">
        <Last10 />
      </Scene>,
    );
    await settle();
    expect(said(view)).toBe('Looking...');
    expect(lines(view)).toBe(10);
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('offers to try again when the list will not load', async () => {
    const view = render(
      <Scene slot={7} past="fail">
        <Last10 />
      </Scene>,
    );
    await settle();
    expect(said(view)).toBe('Could not load the last 10.');
    expect(lines(view)).toBe(10);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    });
    await settle();
    expect(said(view)).toBe('Could not load the last 10.');
  });

  it.each([true, false])(
    'gives the keyboard to the heading when Try again goes (on it: %s)',
    async (on) => {
      const sample = createSampleStore();
      let broken = true;
      const client = createClient({
        fetch: (input, init) =>
          broken && String(input).includes('/api/history/')
            ? Promise.reject(new TypeError('offline'))
            : sample.server.fetch(input, init),
      });
      const seed = sample.server.seed();
      seed.history = {};
      const store = createStore({
        client,
        audio: createSampleAudio(),
        storage: null,
        poll: false,
        seed,
      });
      await open({ store }, '7');
      const again = screen.getByRole('button', { name: 'Try again' });
      if (on) act(() => again.focus());
      broken = false;
      await act(async () => again.click());
      await settle();
      expect(rows()).toHaveLength(10);
      expect(on ? screen.getByRole('heading', { level: 2 }) : document.body).toHaveFocus();
      store.destroy();
    },
  );

  it('keeps the old list when it cannot refresh, and says it may be old', async () => {
    const view = render(
      <Scene slot={7} past="fail" old>
        <Last10 />
      </Scene>,
    );
    await settle();
    expect(rows()).toHaveLength(10);
    expect(said(view)).toBe('Could not refresh, so this list may be old.');
  });

  it('covers the lines with its heading only once the sheet is scrolled', async () => {
    const sample = createSampleStore();
    const view = render(
      <OnAirProvider store={sample.store}>
        <div className="sheet-body">
          <Last10 />
        </div>
      </OnAirProvider>,
    );
    await settle();
    const body = view.container.querySelector('.sheet-body') as HTMLElement;
    const head = screen.getByRole('heading', { level: 2 });
    expect(head).not.toHaveAttribute('data-stuck');
    body.scrollTop = 40;
    fireEvent.scroll(body);
    expect(head).toHaveAttribute('data-stuck');
  });

  it('draws every state of its bench page', async () => {
    for (const state of bench.states) {
      const view = render(provideSample(state.render(), state.sample));
      await settle();
      // while the slip is in its key there is no sheet yet, only the paper that says what it is
      const inKey = view.container.querySelector('.last10-film:not(:has(.sheet)) .slip-head');
      if (inKey) expect(inKey, state.name).toHaveTextContent('Last 10');
      else if (view.container.querySelector('.last10-about'))
        expect(view.container.textContent, state.name).toContain('Back to the songs');
      else expect(view.container.textContent, state.name).toContain(HINT);
      view.unmount();
    }
  });
});

describe('the time in the margin', () => {
  const now = new Date(2026, 11, 21, 17, 0);
  const at = (d: Date) => marginTime(d.getTime() / 1000, now, 'en-US');

  it('is the time alone for today, without AM or PM', () => {
    expect(at(new Date(2026, 11, 21, 16, 31))).toEqual({ day: '', time: '4:31' });
  });

  it('names the day for this week, and the date before that', () => {
    expect(at(new Date(2026, 11, 19, 9, 5))).toEqual({ day: 'Sat', time: '9:05' });
    expect(at(new Date(2026, 11, 5, 0, 0))).toEqual({ day: 'Dec 5', time: '12:00' });
  });
});

function literal(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
