import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createClient,
  createSampleAudio,
  createSampleStore,
  createStore,
  OnAirProvider,
  type SampleSet,
  type SampleSetName,
  type Show,
  type StationRow,
} from '../../api';
import { Shell } from '../../shell/Shell';
import { REDUCED_MOTION_QUERY } from '../../theme';
import { stubMedia, unstubMedia } from '../../theme/testMedia';
import { A_FEW, christmas, FAR_OFF, listenerAt, listening, ON_A_PIN } from '../map/samples';
import Screensaver, { backLabel } from './index';
import { STEP_MS } from './Ticker';
import { DRIFT, DRIFT_MS, REST_MS } from './timers';
import { behind, titleSize } from './words';

const MINUTE = 60_000;
let visibility: DocumentVisibilityState = 'visible';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 21, 18, 17, 30));
  visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => visibility,
  });
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  vi.useRealTimers();
  unstubMedia();
  Reflect.deleteProperty(document, 'visibilityState');
  Reflect.deleteProperty(navigator, 'wakeLock');
});

function show(set: SampleSetName | SampleSet = 'house', ui = <Screensaver />) {
  const made = createSampleStore({ set });
  const view = render(<OnAirProvider store={made.store}>{ui}</OnAirProvider>);
  return { ...made, view };
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const saver = () => document.querySelector('.saver') as HTMLElement;
const one = (selector: string) => document.querySelector(selector);
const face = (name: RegExp) => within(saver()).getByRole('button', { name });
const sent = (calls: string[]) => calls.filter((c) => c.startsWith('POST'));

describe('screensaver, what it shows', () => {
  it('shows the song large with its station, who is behind it, and the sign lit', () => {
    show();
    expect(saver()).toHaveAttribute('data-state', 'playing');
    expect(one('.saver-title')).toHaveTextContent('1994 - Boom Bap feat. Rapsody');
    expect(one('.saver-hand')).toHaveTextContent('Wyclef Jean');
    expect(one('.saver-pill')).toHaveTextContent('The Current');
    expect(one('.saver-who')).toHaveTextContent('Zach McCormick is choosing the music');
    expect(one('.saver-show')).toHaveTextContent(/^.+ until .+$/);
    expect(one('.saver-next')).toHaveTextContent(/^Next, usually at .+: .+ with Jessica Paxton$/);
    // The route is on the map, not said again here.
    expect(one('.saver-words')).not.toHaveTextContent(/over the internet|there,/);
    expect(screen.getByText('On air: The Current')).toBeInTheDocument();
  });

  it('keeps the letters in the logo square until the logo has come, or when it fails', async () => {
    show();
    const square = one('.saver-logo') as HTMLElement;
    const logo = square.querySelector('img') as HTMLImageElement;
    expect(square).toHaveTextContent('TC');
    expect(logo).not.toBeVisible();
    await act(async () => void fireEvent.load(logo));
    expect(square).toHaveTextContent('');
    expect(logo).toBeVisible();
    fireEvent.error(logo);
    expect(square.querySelector('img')).toBeNull();
  });

  it('sets a longer title smaller', () => {
    expect(['Gypsy', 'x'.repeat(18), 'x'.repeat(41), 'x'.repeat(61)].map(titleSize)).toEqual([
      'short',
      'long',
      'longer',
      'longest',
    ]);
  });

  it("has a face for every station, with a ring out of the playing one's city", () => {
    const { store } = show('padded');
    const stations = store.getSnapshot().stations;
    expect(stations).toHaveLength(18);
    expect(saver().querySelectorAll('[data-face]')).toHaveLength(18);
    expect(one('.saver-rings')).toHaveAttribute('data-rings', '7');
    expect(face(/Tune The Current/)).toHaveAttribute('data-state', 'playing');
    expect(face(/Tune KEXP/)).toHaveAttribute('data-state', 'idle');
    expect(saver().querySelectorAll('.saver-rings ellipse')).toHaveLength(1);
    expect(saver().querySelectorAll('.saver-note')).toHaveLength(1);
  });

  it("draws the route from the playing face to the listener's glowing dot", () => {
    show();
    expect(one('.you')).toHaveAttribute('data-live', '7');
    expect(one('.saver-route')).toHaveAttribute('data-to', '7');
    expect(screen.queryByText('Your house')).toBeNull();
  });

  it('has no dot and no route with no place known for the listener', () => {
    show('no-place');
    expect(one('.you')).toBeNull();
    expect(one('.saver-route')).toBeNull();
    expect(one('.saver-rings')).toBeInTheDocument();
  });

  it('stands the faces on what they broadcast from, and only a few on pins at sea', () => {
    show();
    const kinds = [...saver().querySelectorAll('[data-tower]')].map((t) =>
      t.getAttribute('data-tower'),
    );
    // WXYC and WUNC share one mast.
    expect(kinds).toHaveLength(16);
    expect(kinds.filter((k) => k === 'pin')).toHaveLength(3);
    expect(new Set(kinds).size).toBeGreaterThan(5);
  });

  it('tunes the nearest face where two tap boxes overlap, and its own from the keyboard', async () => {
    const { server } = show('stopped');
    const stage = one('.saver-stage') as HTMLElement;
    stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: 344, height: 227 }) as DOMRect;
    const kcr = face(/Tune WKCR/).style;
    const on = (v: string, size: number) => (Number.parseFloat(v) / 100) * size;
    const at = { clientX: on(kcr.left, 344), clientY: on(kcr.top, 227) };
    await act(async () => {
      fireEvent.click(face(/Tune KEXP/), { ...at, detail: 1 });
    });
    expect(server.calls.filter((c) => c.startsWith('POST'))).toEqual(['POST /api/play/8']);
    cleanup();
    const again = show('stopped');
    await act(async () => {
      fireEvent.click(face(/Tune KEXP/), { detail: 0 });
    });
    expect(again.server.calls).toContain('POST /api/play/3');
  });

  it("copes with a listener on a station's own pin", () => {
    show(listenerAt(ON_A_PIN, 1));
    expect(one('.you')).toBeInTheDocument();
    expect(one('.saver-route')).toHaveAttribute('data-to', '1');
  });

  it("puts a listener off the map on an island with their city's name", () => {
    show(listenerAt(FAR_OFF));
    expect(one('.you')).toHaveAttribute('data-off', 'true');
    expect(screen.getByText('Farville')).toBeInTheDocument();
  });

  it('rests when stopped: the clock stays and the words say nothing is on', () => {
    show('stopped');
    expect(saver()).toHaveAttribute('data-state', 'stopped');
    expect(one('.saver-title')).toHaveTextContent('Nothing on air');
    expect(one('.saver-hint')).toHaveTextContent('Tap a face to bring a station in');
    // Only a name is in the pen (.saver-hand), and no artist is on here.
    expect(document.querySelector('.saver-hand')).toBeNull();
    expect(one('.saver-rings')).toBeNull();
    expect(one('.saver-route')).toBeNull();
    expect(one('.saver-pill')).toBeNull();
    expect(one('.saver-note')).toBeNull();
    expect(one('.saver-sun')).not.toHaveAttribute('data-live');
    expect(one('.saver-clock time')).toHaveTextContent('6:17 PM');
  });

  it('shows a switch underway as tuning, with no rings and no faded faces', () => {
    show('switching');
    expect(saver()).toHaveAttribute('data-state', 'tuning');
    expect(one('.saver-title')).toHaveTextContent('Tuning in');
    expect(one('.saver-pill')).toHaveTextContent('WYEP');
    expect(one('.saver-rings')).toBeNull();
    expect(face(/Tune WYEP/)).toHaveAttribute('data-state', 'tuning');
    expect(one('[data-face][aria-disabled]')).toBeNull();
  });

  it('lists what the other stations play in the ticker, not the one that is on', () => {
    show();
    const ticker = screen.getByRole('region', { name: 'What the other stations are playing' });
    const list = within(ticker).getByRole('list');
    expect(within(list).getByText('KEXP')).toBeInTheDocument();
    expect(within(list).queryByText('The Current')).toBeNull();
    // The second copy, for a crawl with no seam, is not read out.
    expect(ticker.querySelectorAll('ul')).toHaveLength(2);
  });

  it('under "reduce motion" has no rings or notes, and the ticker steps', async () => {
    stubMedia({ [REDUCED_MOTION_QUERY]: true });
    show();
    expect(one('.saver-rings')).toBeNull();
    expect(one('.saver-note')).toBeNull();
    expect(one('.saver-run')).toBeNull();
    const first = one('.saver-step')?.textContent;
    await wait(STEP_MS - 1);
    expect(one('.saver-step')?.textContent).toBe(first);
    await wait(1);
    expect(one('.saver-step')?.textContent).not.toBe(first);
  });

  it("tells the device's own time and date, and turns with the minute", async () => {
    show();
    expect(one('.saver-clock time')).toHaveTextContent('6:17 PM');
    expect(one('.saver-clock span')).toHaveTextContent('Mon, Dec 21');
    await wait(29_000);
    expect(one('.saver-clock time')).toHaveTextContent('6:17 PM');
    await wait(1100);
    expect(one('.saver-clock time')).toHaveTextContent('6:18 PM');
    await wait(10 * MINUTE);
    expect(one('.saver-clock time')).toHaveTextContent('6:28 PM');
  });

  it('hands the same steps to the corner Stop, held still or not', async () => {
    stubMedia({ [REDUCED_MOTION_QUERY]: true });
    show();
    const step = () => document.documentElement.style.getPropertyValue('--saver-drift');
    const home = step();
    await wait(DRIFT_MS);
    expect(step()).not.toBe(home);
    expect(step()).toBe((one('.saver-drift') as HTMLElement).style.translate);
  });

  it('drifts the whole picture a few pixels every two minutes, round a loop', async () => {
    show();
    const where = () => (one('.saver-drift') as HTMLElement).style.translate;
    const home = where();
    expect(DRIFT_MS).toBe(2 * MINUTE);
    await wait(DRIFT_MS - 1);
    expect(where()).toBe(home);
    await wait(1);
    const seen = [home, where()];
    for (let i = 2; i < DRIFT.length; i++) {
      await wait(DRIFT_MS);
      seen.push(where());
    }
    expect(new Set(seen).size).toBe(DRIFT.length);
    await wait(DRIFT_MS);
    expect(where()).toBe(home);
    for (const [x, y] of DRIFT) expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThanOrEqual(8);
    // Every step moves something.
    DRIFT.forEach(([x, y], i) => {
      const [nx, ny] = DRIFT[(i + 1) % DRIFT.length] ?? [x, y];
      expect(Math.hypot(nx - x, ny - y)).toBeGreaterThanOrEqual(4);
    });
  });
});

describe('screensaver, tapping the ticker', () => {
  const ticker = () =>
    within(saver()).getByRole('region', { name: 'What the other stations are playing' });
  const entry = (name: RegExp) => within(ticker()).getByRole('button', { name });
  const tap = (on: Element, up: Element = on) => {
    fireEvent.pointerDown(on, { clientX: 10, clientY: 10 });
    fireEvent.pointerUp(up, { clientX: 10, clientY: 10 });
    fireEvent.click(up, { detail: 1 });
  };

  it('tunes to the station whose words are under the finger, and stays', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const { server } = show();
    tap(entry(/^Hear KEXP/));
    await wait(100);
    expect(sent(server.calls)).toEqual(['POST /api/play/3']);
    expect(back).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('');
  });

  it('gets what the finger went down on, even if other words have come under it', async () => {
    const { server } = show();
    tap(entry(/^Hear KEXP/), entry(/^Hear KUTX/));
    await wait(100);
    expect(sent(server.calls)).toEqual(['POST /api/play/3']);
  });

  /**
   * jsdom lays nothing out, so say where things are: the label up to 90 px, the words' window from
   * there to 390, and the stations side by side, 100 px each, the first `gone` of them scrolled off
   * to the left.
   */
  function layOut(gone: number) {
    const entries = [...ticker().querySelectorAll('[data-also]')];
    const box = (left: number, width: number) => new DOMRect(left, 0, width, 40);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this.classList.contains('saver-crawl')) return box(90, 300);
      const at = entries.indexOf(this);
      return at < 0 ? box(0, 0) : box(90 + (at - gone) * 100, 100);
    });
    return entries.map((each) => each.getAttribute('data-also'));
  }

  it('takes the first words that can be seen for a tap on the label, never ones gone by', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const { server } = show();
    // the third station's words start at the window's edge; the second's lie under the label
    const slots = layOut(2);
    tap(within(ticker()).getByText('Also on air'));
    await wait(100);
    expect(sent(server.calls)).toEqual([`POST /api/play/${slots[2]}`]);
    // and no tap on the bar closes anything
    expect(back).not.toHaveBeenCalled();
  });

  it('works the same when the ticker steps under "reduce motion"', async () => {
    stubMedia({ [REDUCED_MOTION_QUERY]: true });
    const { server } = show();
    const shown = entry(/^Hear /).getAttribute('data-also');
    tap(entry(/^Hear /));
    await wait(100);
    expect(sent(server.calls)).toEqual([`POST /api/play/${shown}`]);
  });

  it('keeps its words out of the Tab order, and leaves Enter on them to them', () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    page('#/map');
    go('#/screensaver');
    expect(entry(/^Hear KEXP/)).toHaveAttribute('tabindex', '-1');
    expect(fireEvent.keyDown(entry(/^Hear KEXP/), { key: 'Enter' })).toBe(true);
    expect(back).not.toHaveBeenCalled();
  });
});

describe('screensaver, who is behind the song', () => {
  const NOW = new Date(2026, 11, 21, 18, 0).getTime() / 1000;
  const at = (hour: number) => new Date(2026, 11, 21, hour, 0).getTime() / 1000;
  const row = (more: Partial<StationRow>) =>
    ({ name: 'KEXP 90.3', title: 'Aquemini', artist: 'OutKast', ...more }) as StationRow;
  const on = (show: Partial<Show>): Show => ({
    start: at(17),
    end: at(19),
    title: 'The Midday Show',
    ...show,
  });

  it('says who is choosing, the show, and what comes next', () => {
    const said = behind(
      row({
        on_now: on({ host: 'Cheryl Waters', picks: true }),
        up_next: { start: at(19), title: 'The Afternoon Show', host: 'Larry Mizell, Jr.' },
      }),
      NOW,
      'en-US',
    );
    expect(said).toEqual({
      who: 'Cheryl Waters is choosing the music',
      show: 'The Midday Show until 7 PM',
      next: 'Next at 7 PM: The Afternoon Show with Larry Mizell, Jr.',
    });
  });

  it('counts two names as two people, and "Jr." as one', () => {
    const who = (host: string) => behind(row({ on_now: on({ host, picks: true }) }), NOW).who;
    expect(who('Raina Douris, Stephen Kallao')).toMatch(/ are choosing the music$/);
    expect(who('Larry Mizell, Jr.')).toMatch(/ is choosing the music$/);
  });

  it.each([
    [
      'a host the record cannot vouch for, or an older server',
      { host: 'Mike Vasilikos' },
      'with Mike Vasilikos ',
    ],
    ['a host that is not a person, which the server leaves out', {}, ''],
  ])('claims nothing for %s', (_, show, said) => {
    const got = behind(row({ on_now: on(show) }), NOW, 'en-US');
    expect(got.who).toBe('');
    expect(got.show).toBe(`The Midday Show ${said}until 7 PM`);
  });

  it('says "usually" where the schedule is a guess', () => {
    const said = behind(
      row({
        on_now: on({ host: 'DJ Riz', usual: true }),
        up_next: { start: at(19), title: 'Drive Time', usual: true },
      }),
      NOW,
      'en-US',
    );
    expect(said.who).toBe('');
    expect(said.show).toBe('The Midday Show with DJ Riz usually until 7 PM');
    expect(said.next).toBe('Next, usually at 7 PM: Drive Time');
  });

  it('names nobody where no person is given, and adds no end it does not know', () => {
    const said = behind(row({ on_now: on({ title: 'Laurie Gallardo', open: true }) }), NOW);
    expect(said).toEqual({ who: '', show: 'Laurie Gallardo', next: '' });
  });

  it('claims no choosing over talk, and says the host with the show', () => {
    const said = behind(
      row({
        kind: 'programme',
        title: 'Here and Now',
        artist: '',
        on_now: on({ title: 'Midday News', host: 'Robin Young' }),
      }),
      NOW,
      'en-US',
    );
    expect(said.who).toBe('');
    expect(said.show).toBe('Midday News with Robin Young until 7 PM');
  });

  it('does not repeat a programme that already is the title', () => {
    const said = behind(
      row({ kind: 'programme', title: 'Fresh Air', on_now: on({ title: 'Fresh Air' }) }),
      NOW,
    );
    expect(said.show).toBe('');
  });

  it("falls back on the feed's own show name, and says nothing of an all-day station", () => {
    expect(behind(row({ show: 'Dinner Jazz' }), NOW).show).toBe('Dinner Jazz');
    expect(behind(row({ on_now: on({ always: true }), show: 'x' }), NOW)).toEqual({
      who: '',
      show: '',
      next: '',
    });
    expect(behind(row({}), NOW)).toEqual({ who: '', show: '', next: '' });
  });

  it('drops a next show whose time has passed', () => {
    expect(behind(row({ up_next: { start: at(17), title: 'Old' } }), NOW).next).toBe('');
  });
});

describe('screensaver, tapping a face', () => {
  it('tunes to that station and stays', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const { server } = show();
    fireEvent.pointerDown(face(/Tune KEXP/), { clientX: 10, clientY: 10 });
    fireEvent.pointerUp(face(/Tune KEXP/), { clientX: 10, clientY: 10 });
    fireEvent.click(face(/Tune KEXP/));
    await wait(100);
    expect(sent(server.calls)).toEqual(['POST /api/play/3']);
    expect(back).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('');
  });

  it('brings a station in from stopped', async () => {
    const { server } = show('stopped');
    fireEvent.click(face(/Tune KUTX/));
    await wait(100);
    expect(sent(server.calls)).toEqual(['POST /api/play/1']);
  });

  it('waits its turn during another switch, and says so', () => {
    const { server, store } = show('switching');
    fireEvent.click(face(/Tune KEXP/));
    expect(sent(server.calls)).toEqual([]);
    expect(store.getSnapshot().toast?.message).toMatch(/^Switching to WYEP/);
  });
});

/** The page itself: the deck underneath, the screensaver over it. */
function page(hash: string) {
  const made = createSampleStore({ set: 'house' });
  window.location.hash = hash;
  render(
    <OnAirProvider store={made.store}>
      <Shell />
    </OnAirProvider>,
  );
  return made;
}

/** Follow a link or the address bar. */
function go(hash: string) {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

describe('screensaver, coming back', () => {
  it('goes back to the map when opened from its key, on a touch that does nothing else', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const { server } = page('#/map');
    go('#/screensaver');
    expect(within(saver()).getByRole('button', { name: 'Back to the map' })).toBeInTheDocument();
    fireEvent.click(one('.saver-title') as Element);
    fireEvent.click(one('.saver-title') as Element);
    expect(back).toHaveBeenCalledTimes(1);
    expect(sent(server.calls)).toEqual([]);
    expect(window.location.hash).toBe('#/screensaver');
  });

  it('comes on by itself over the deck and goes back to it', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    page('#/');
    await wait(5 * MINUTE);
    go('#/screensaver');
    expect(within(saver()).getByRole('button', { name: 'Back to the deck' })).toBeInTheDocument();
    fireEvent.click(within(saver()).getByRole('button', { name: 'Back to the deck' }));
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('goes to the map when the page started on the screensaver', () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    page('#/screensaver');
    fireEvent.click(saver());
    expect(window.location.hash).toBe('#/map');
    expect(back).not.toHaveBeenCalled();
  });

  it('takes the keys, so none reaches what is underneath', () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    page('#/map');
    go('#/screensaver');
    expect(saver()).toHaveFocus();
    const heard = vi.fn();
    document.addEventListener('keydown', heard);
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    act(() => {
      saver().dispatchEvent(enter);
    });
    expect(enter.defaultPrevented).toBe(true);
    expect(heard).not.toHaveBeenCalled();
    expect(back).toHaveBeenCalledTimes(1);
    document.removeEventListener('keydown', heard);
  });

  it('moves between the faces, the back key and Stop with Tab and the arrows, and stays', () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    page('#/map');
    go('#/screensaver');
    const faces = [...saver().querySelectorAll<HTMLElement>('[data-face]')];
    const press = (key: string, init: KeyboardEventInit = {}) =>
      fireEvent.keyDown(document.activeElement ?? saver(), { key, ...init });
    press('Shift');
    press('Tab');
    expect(faces[0]).toHaveFocus();
    press('ArrowRight');
    expect(faces[1]).toHaveFocus();
    press('Tab', { shiftKey: true });
    expect(faces[0]).toHaveFocus();
    press('ArrowUp'); // round the end: Stop (#237), then the back key before it
    expect(document.querySelector('.corner-stop .bk-stop')).toHaveFocus();
    press('ArrowUp');
    expect(within(saver()).getByRole('button', { name: /^Back/ })).toHaveFocus();
    expect(back).not.toHaveBeenCalled();
    press('x');
    expect(back).toHaveBeenCalledTimes(1);
  });

  it.each(['Enter', ' '])('leaves %j on a face to the face, which tunes it', (key) => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    page('#/map');
    go('#/screensaver');
    const face = saver().querySelector<HTMLElement>('[data-face]');
    if (!face) throw new Error('no face');
    face.focus();
    // Not prevented, so the browser turns it into the button's click.
    expect(fireEvent.keyDown(face, { key })).toBe(true);
    expect(back).not.toHaveBeenCalled();
  });

  it("leaves the browser's own shortcuts alone", () => {
    vi.spyOn(window.history, 'back').mockImplementation(() => {});
    show();
    const reload = new KeyboardEvent('keydown', { key: 'r', metaKey: true, cancelable: true });
    window.dispatchEvent(reload);
    expect(reload.defaultPrevented).toBe(false);
  });

  it.each([
    ['a swipe', { clientX: 200, clientY: 40 }, 0],
    ['a long press', { clientX: 10, clientY: 10 }, 900],
  ])('goes back on %s, which makes no click', async (_what, up, held) => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    page('#/map');
    go('#/screensaver');
    fireEvent.pointerDown(saver(), { clientX: 10, clientY: 10 });
    await wait(held);
    fireEvent.pointerUp(saver(), up);
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('waits for the click of a plain tap, so nothing of it lands underneath', () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    page('#/map');
    go('#/screensaver');
    fireEvent.pointerDown(saver(), { clientX: 10, clientY: 10 });
    fireEvent.pointerUp(saver(), { clientX: 12, clientY: 11 });
    expect(back).not.toHaveBeenCalled();
    fireEvent.click(saver());
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('takes nothing over on the bench', () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    const request = vi.fn();
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
    show('house', <Screensaver preview />);
    fireEvent.click(saver());
    const key = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    window.dispatchEvent(key);
    expect(key.defaultPrevented).toBe(false);
    expect(back).not.toHaveBeenCalled();
    expect(window.location.hash).toBe('');
    expect(request).not.toHaveBeenCalled();
    expect(saver()).not.toHaveFocus();
    // The bench must still scroll: only the real one takes the page's scrollbar away.
    expect(saver()).not.toHaveAttribute('data-covering');
  });

  it('says it covers the window, so the page under it keeps no scrollbar', () => {
    show('house', <Screensaver />);
    expect(saver()).toHaveAttribute('data-covering', 'true');
  });

  it('names the back key after where it goes', () => {
    expect(backLabel(null)).toBe('Back to the map');
    expect(backLabel('#/map')).toBe('Back to the map');
    expect(backLabel('#/')).toBe('Back to the deck');
    expect(backLabel('#/more')).toBe('Back to More');
    expect(backLabel('#/guide')).toBe('Back');
  });
});

/** A Screen Wake Lock that says what was asked of it. */
function fakeWakeLock(refuse = false) {
  const locks: { released: boolean; release: ReturnType<typeof vi.fn> }[] = [];
  const request = vi.fn(async (_type: string) => {
    if (refuse) throw new DOMException('no', 'NotAllowedError');
    const lock = {
      released: false,
      release: vi.fn(async () => {
        lock.released = true;
      }),
    };
    locks.push(lock);
    return lock;
  });
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
  return { locks, request };
}

const seen = (state: DocumentVisibilityState) =>
  act(async () => {
    visibility = state;
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
  });

describe('screensaver, the screen stays awake', () => {
  const held = (locks: { released: boolean }[]) => locks.filter((l) => !l.released).length;

  it.each(['house', 'phone'] as const)(
    'lets the screen sleep ten minutes after it stops, and wakes it with the sound: %s',
    async (set) => {
      const { locks, request } = fakeWakeLock();
      const { store } = show(set);
      await wait(0);
      const slot = store.getSnapshot().playingSlot;
      expect(slot).not.toBeNull();
      // While it plays, for as long as it plays.
      await wait(3 * REST_MS);
      expect(held(locks)).toBe(1);
      await act(async () => store.getSnapshot().actions.stop());
      await wait(REST_MS - MINUTE);
      expect(held(locks)).toBe(1);
      await wait(2 * MINUTE);
      expect(held(locks)).toBe(0);
      await seen('visible'); // coming back to the page does not wake it
      expect(request).toHaveBeenCalledTimes(1);
      await act(async () => store.getSnapshot().actions.play(slot as number));
      await wait(MINUTE);
      expect(request).toHaveBeenCalledTimes(2);
      expect(held(locks)).toBe(1);
    },
  );

  it('counts the ten minutes afresh after each stop', async () => {
    const { locks } = fakeWakeLock();
    const { store } = show('phone');
    await wait(0);
    const slot = store.getSnapshot().playingSlot as number;
    await act(async () => store.getSnapshot().actions.stop());
    await wait(REST_MS - MINUTE);
    await act(async () => store.getSnapshot().actions.play(slot));
    await wait(MINUTE);
    await act(async () => store.getSnapshot().actions.stop());
    await wait(REST_MS - MINUTE);
    expect(held(locks)).toBe(1);
    await wait(2 * MINUTE);
    expect(held(locks)).toBe(0);
  });

  it('takes a pause from outside, a call say, for nothing playing', async () => {
    const { locks } = fakeWakeLock();
    const { audio } = show('phone');
    await wait(0);
    await act(async () => audio.emit('paused'));
    await wait(REST_MS + MINUTE);
    expect(held(locks)).toBe(0);
  });

  it('gives a screen opened with nothing on the same ten minutes', async () => {
    const { locks } = fakeWakeLock();
    show('stopped');
    await wait(0);
    expect(held(locks)).toBe(1);
    await wait(REST_MS + MINUTE);
    expect(held(locks)).toBe(0);
  });

  it('asks while it shows and lets go when it closes', async () => {
    const { locks, request } = fakeWakeLock();
    const { view } = show();
    await wait(0);
    expect(request).toHaveBeenCalledExactlyOnceWith('screen');
    view.unmount();
    expect(locks[0]?.release).toHaveBeenCalled();
    await seen('visible');
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('asks again when the page comes back, the browser having let go', async () => {
    const { locks, request } = fakeWakeLock();
    show();
    await wait(0);
    await seen('visible'); // still held: nothing to ask
    expect(request).toHaveBeenCalledTimes(1);
    if (locks[0]) locks[0].released = true;
    await seen('hidden');
    expect(request).toHaveBeenCalledTimes(1);
    await seen('visible');
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('lets go of a lock that only arrives after it closed', async () => {
    const { locks } = fakeWakeLock();
    const { view } = show();
    view.unmount();
    await wait(0);
    expect(locks[0]?.release).toHaveBeenCalled();
  });

  it('carries on quietly when the browser says no', async () => {
    const { request } = fakeWakeLock(true);
    const { store } = show();
    await wait(0);
    expect(request).toHaveBeenCalled();
    expect(store.getSnapshot().toast).toBeNull();
    expect(saver()).toBeInTheDocument();
  });

  it('carries on quietly where the browser has no such thing', async () => {
    const { store, view } = show();
    await seen('visible');
    expect(store.getSnapshot().toast).toBeNull();
    view.unmount();
  });
});

describe('screensaver, with no server', () => {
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
        <Screensaver />
      </OnAirProvider>,
    );
    await act(() => store.getSnapshot().actions.refresh());
    expect(document.body).toHaveTextContent(said);
    store.destroy();
  });
});

describe('screensaver, Santa hats (#279)', () => {
  const hats = () => [...saver().querySelectorAll('[data-face] .santa-hat')];
  const onFace = (hat: Element) => hat.closest('[data-face]')?.getAttribute('data-face');

  it('puts one on the face of each station that wears the tree, and says so', () => {
    show(christmas(A_FEW));
    expect(hats().map(onFace).sort()).toEqual(A_FEW.map(String).sort());
    expect(face(/Tune KEXP 90.3, Seattle\. Christmas music/)).toBeInTheDocument();
  });

  it("swings the singing face's bobble, and holds it still when asked", () => {
    const { view } = show(christmas());
    expect(
      hats()
        .filter((h) => h.hasAttribute('data-swing'))
        .map(onFace),
    ).toEqual(['7']);
    view.unmount();
    show(christmas(), <Screensaver still />);
    expect(hats().filter((h) => h.hasAttribute('data-swing'))).toHaveLength(0);
  });
});

describe('screensaver, listener numbers (#278)', () => {
  const counts = () => [...saver().querySelectorAll('.saver-count')].map((n) => n.textContent);

  it('writes a small number by each face somebody hears, and says it beside the hat', () => {
    show(listening(christmas([3]), { 3: 128 }));
    expect(counts()).toEqual(['128']);
    expect(face(/Seattle\. Christmas music\. 128 listening/)).toBeInTheDocument();
  });

  it('draws none where the server sends no count', () => {
    show();
    expect(counts()).toHaveLength(0);
  });
});
