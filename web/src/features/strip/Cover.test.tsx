// The box in the strip and the cover taped up large (#239): when there is a cover, when the box turns
// and to what, and what takes the tape off. How it looks on its way needs a browser.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OnAirSample, type SampleSet, type SampleSetName, sampleSet } from '../../api';
import { readCss } from '../../theme/readCss';
import { stubMedia, unstubMedia } from '../../theme/testMedia';
import { coverOf, LATE_MS, TURN_MS } from './cover';
import Strip from './index';
import { GONE_MS } from './Tape';

const ONE = 'https://covers.example/one.jpg';
const TWO = 'https://covers.example/two.jpg';

type Change = (st: SampleSet['now']['stations'][number], set: SampleSet) => void;
/** The house playing The Current, with a song and its cover, changed as asked. */
function house(change?: Change, name: SampleSetName = 'house'): SampleSet {
  const set = sampleSet(name);
  const st = set.now.stations.find((s) => s.slot === 7);
  if (!st) throw new Error('no slot 7');
  Object.assign(st, { title: 'Slow Tide', artist: 'Paper Harbour', art: ONE });
  change?.(st, set);
  return set;
}
const strip = (set: SampleSet, saverKey = true) => (
  <OnAirSample set={set}>
    <Strip saverKey={saverKey} />
  </OnAirSample>
);
const second: Change = (st) => Object.assign(st, { title: 'Low Bridge', art: TWO });
const none: Change = (st) => {
  delete st.art;
};

let size = 500;
beforeEach(() => {
  vi.useFakeTimers();
  size = 500;
  HTMLImageElement.prototype.decode ??= () => Promise.resolve();
  vi.spyOn(HTMLImageElement.prototype, 'decode').mockResolvedValue(undefined);
  for (const side of ['naturalWidth', 'naturalHeight'] as const)
    vi.spyOn(HTMLImageElement.prototype, side, 'get').mockImplementation(() => size);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  unstubMedia();
});

const pass = (ms: number) => act(async () => vi.advanceTimersByTime(ms));
const art = (src: string) =>
  document.querySelector<HTMLImageElement>(`.strip-box img[data-cover][src="${src}"]`);
const load = (src: string) =>
  act(async () => {
    fireEvent.load(art(src) as HTMLImageElement);
  });
const turning = () => document.querySelector('.strip-turner[data-turning]') !== null;
/** What the box shows: the address of a cover, or "logo". */
const front = () =>
  document
    .querySelector('.strip-turner > [data-at="front"] img[data-cover]')
    ?.getAttribute('src') ?? 'logo';
const box = () => screen.getByRole('button', { name: /^Album cover/ });
const card = () => screen.queryByRole('button', { name: /^Take the cover down/ });
const taped = () => document.querySelector<HTMLElement>('.taped')?.dataset.phase ?? null;

/** The strip with its cover in front. */
async function covered(set = house()) {
  const view = render(strip(set));
  await load(ONE);
  await pass(TURN_MS);
  return { ...view, now: (next: SampleSet) => view.rerender(strip(next)) };
}
async function up() {
  const view = await covered();
  fireEvent.click(box());
  await pass(1000);
  expect(taped()).toBe('on');
  return view;
}

describe('a larger copy of the cover', () => {
  const BIG = 'https://covers.example/one-big.jpg';
  const larger = () => house((st) => Object.assign(st, { art_large: BIG }));

  it("is asked for, and the feed's own only when it is not there", async () => {
    render(strip(larger()));
    expect(art(BIG)).not.toBeNull();
    expect(art(ONE)).toBeNull();
    await act(async () => {
      fireEvent.error(art(BIG) as HTMLImageElement);
    });
    await load(ONE);
    await pass(TURN_MS);
    expect(front()).toBe(ONE);
  });
});

describe('when there is a cover', () => {
  const row = {
    ...house().now.stations.find((s) => s.slot === 7),
    playing: true,
    ready: false,
  } as unknown as NonNullable<Parameters<typeof coverOf>[0]>;

  it('has one for a song that plays, named after it', () => {
    expect(coverOf(row)).toMatchObject({ src: ONE, song: 'Slow Tide by Paper Harbour' });
  });

  it.each([
    ['nothing plays', null],
    ['no art', { ...row, art: undefined }],
    ['a programme', { ...row, kind: 'programme' }],
    ['a break', { ...row, note: 'Talk' }],
    ['no title', { ...row, title: undefined }],
    ['a station waiting for its first tap', { ...row, ready: true }],
    ['a station that does not play', { ...row, playing: false }],
    ['an address that is no web address', { ...row, art: 'javascript:alert(1)' }],
  ])('has none: %s', (_, st) => {
    expect(coverOf(st as typeof row | null)).toBeNull();
  });

  it("asks for the playing station's cover and no other, tells its host nothing, and comes last", () => {
    render(strip(sampleSet('house')));
    const asked = [...document.querySelectorAll('img[data-cover]')];
    expect(asked).toHaveLength(1);
    expect(asked[0]).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(asked[0]).toHaveAttribute('fetchpriority', 'low');
  });

  it("belongs to the deck: the map's strip keeps the logo", () => {
    render(strip(house(), false));
    expect(document.querySelector('img[data-cover]')).toBeNull();
    expect(screen.getByRole('link', { name: 'Open the screensaver' })).toBeInTheDocument();
  });
});

describe('the box', () => {
  it('shows the logo until the cover can be painted, then turns once', async () => {
    const { rerender } = render(strip(house()));
    await pass(5000);
    expect(front()).toBe('logo');
    expect(turning()).toBe(false);
    expect(screen.getByRole('link', { name: 'Open the screensaver' })).toHaveAttribute(
      'href',
      '#/screensaver',
    );
    await load(ONE);
    expect(turning()).toBe(true);
    await pass(TURN_MS);
    expect(turning()).toBe(false);
    expect(front()).toBe(ONE);
    expect(box()).toHaveAccessibleName('Album cover: Slow Tide by Paper Harbour');
    // The same answer again is no change.
    rerender(strip(house()));
    expect(turning()).toBe(false);
    await pass(5000);
    expect(front()).toBe(ONE);
    expect(document.querySelectorAll('.strip-turner > *')).toHaveLength(1);
  });

  it.each(['fails', 'is a thumbnail'])('keeps the logo when the picture %s', async (how) => {
    render(strip(house()));
    if (how === 'fails') await act(async () => void fireEvent.error(art(ONE) as HTMLImageElement));
    else {
      size = 100;
      await load(ONE);
    }
    await pass(5000);
    expect(front()).toBe('logo');
    expect(turning()).toBe(false);
  });

  it('goes straight to the next cover when the song changes', async () => {
    const { now } = await covered();
    now(house(second));
    expect(turning()).toBe(false);
    expect(front()).toBe(ONE);
    await load(TWO);
    expect(turning()).toBe(true);
    await pass(TURN_MS);
    expect(front()).toBe(TWO);
  });

  it('does not leave the last cover beside a song whose own is slow', async () => {
    const { now } = await covered();
    now(house(second));
    await pass(LATE_MS);
    expect(turning()).toBe(true);
    await pass(TURN_MS);
    expect(front()).toBe('logo');
    await load(TWO);
    await pass(TURN_MS);
    expect(front()).toBe(TWO);
  });

  it('turns back to the logo when the song ends', async () => {
    const { now } = await covered();
    now(house(none));
    expect(turning()).toBe(true);
    await pass(TURN_MS);
    expect(front()).toBe('logo');
    expect(document.querySelector('img[data-cover]')).toBeNull();
  });

  it('ends on the newest, with no turns kept for what came and went meanwhile', async () => {
    const { now } = await covered();
    now(house(none)); // it turns
    await pass(100);
    now(house(second));
    await load(TWO);
    now(house(none));
    await pass(TURN_MS);
    expect(front()).toBe('logo');
    expect(turning()).toBe(false);
    await pass(5000);
    expect(turning()).toBe(false);
  });

  it('comes back to a cover that was gone for less than a turn', async () => {
    const { now } = await covered();
    now(house(none));
    await pass(100);
    now(house());
    await pass(TURN_MS);
    await pass(TURN_MS);
    expect(front()).toBe(ONE);
    expect(turning()).toBe(false);
  });

  it("turns to another station's logo, also when it has never turned before", async () => {
    const { rerender } = render(strip(house(none)));
    await pass(1000);
    const other = house(none);
    for (const d of other.now.devices ?? []) if (d.slot === 7) d.slot = 3;
    for (const st of other.now.stations) delete st.art;
    rerender(strip(other));
    expect(turning()).toBe(true);
    await pass(TURN_MS);
    expect(turning()).toBe(false);
    expect(document.querySelectorAll('.strip-turner > *')).toHaveLength(1);
  });

  it('keeps the keyboard on the square when it turns', async () => {
    const { now } = await covered();
    box().focus();
    now(house(none));
    expect(screen.getByRole('link', { name: 'Open the screensaver' })).toHaveFocus();
  });

  describe('a press while the side changes', () => {
    /** The click, and whether the browser may follow the link. */
    const press = (el: Element, how?: MouseEventInit) => fireEvent.click(el, how);
    const saver = () => screen.getByRole('link', { name: 'Open the screensaver' });

    it('does nothing on the way to the cover, and tapes it up after', async () => {
      render(strip(house()));
      await load(ONE);
      expect(box()).toHaveAccessibleName('Album cover: Slow Tide by Paper Harbour');
      press(box());
      await pass(0);
      expect(card()).toBeNull();
      await pass(TURN_MS);
      press(box());
      await pass(0);
      expect(card()).not.toBeNull();
    });

    it('does nothing on the way to the logo, and opens the screensaver after', async () => {
      const { now } = await covered();
      await pass(TURN_MS);
      now(house(none));
      expect(press(saver())).toBe(false);
      await pass(TURN_MS);
      expect(press(saver())).toBe(true);
    });

    it('goes by when the finger came down, not when it left', async () => {
      const { now } = await covered();
      now(house(second));
      await load(TWO);
      await pass(TURN_MS - 50);
      fireEvent.pointerDown(box());
      await pass(100);
      press(box(), { detail: 1 });
      await pass(0);
      expect(card()).toBeNull();
    });

    it('is the same under reduce motion, where the picture changes at once', async () => {
      stubMedia({ '(prefers-reduced-motion: reduce)': true });
      render(strip(house()));
      await load(ONE);
      expect(front()).toBe(ONE);
      press(box());
      await pass(0);
      expect(card()).toBeNull();
    });
  });

  it('does not turn under reduce motion: the picture is simply another', async () => {
    stubMedia({ '(prefers-reduced-motion: reduce)': true });
    render(strip(house()));
    await load(ONE);
    expect(turning()).toBe(false);
    expect(front()).toBe(ONE);
  });

  it('turns in the time the script waits', () => {
    const css = readCss()['features/strip/cover.css'] ?? '';
    expect(Number(css.match(/--box-turn: ([\d.]+)s/)?.[1]) * 1000).toBe(TURN_MS);
  });
});

describe('the tape', () => {
  it('goes up with a tap, and comes down with a second', async () => {
    await up();
    expect(box()).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(card() as HTMLElement);
    expect(taped()).toBe('coming-off');
    await pass(GONE_MS);
    expect(card()).toBeNull();
    expect(box()).toHaveAttribute('aria-expanded', 'false');
    expect(document.querySelector('[data-empty]')).toBeNull();
  });

  it('leaves the box empty, and comes down from there too', async () => {
    await up();
    expect(document.querySelector('.strip-box')).toHaveAttribute('data-empty');
    fireEvent.click(box());
    expect(taped()).toBe('coming-off');
  });

  it.each([
    ['Escape', () => fireEvent.keyDown(document.body, { key: 'Escape' })],
    ['another screen', () => fireEvent(window, new HashChangeEvent('hashchange'))],
  ])('comes down with %s', async (_, how) => {
    await up();
    how();
    expect(taped()).toBe('coming-off');
  });

  it("comes down with the phone's own Back, and does not listen for it after", async () => {
    const made: { onclose: (() => void) | null; destroy: () => void }[] = [];
    vi.stubGlobal(
      'CloseWatcher',
      class {
        onclose: (() => void) | null = null;
        destroy = vi.fn();
        constructor() {
          made.push(this);
        }
      },
    );
    await up();
    expect(made).toHaveLength(1);
    act(() => made[0]?.onclose?.());
    expect(taped()).toBe('coming-off');
    expect(made[0]?.destroy).toHaveBeenCalled();
  });

  it('gives the keyboard back to the box', async () => {
    await up();
    card()?.focus();
    fireEvent.click(card() as HTMLElement);
    expect(box()).toHaveFocus();
  });

  it('stays up for the next song and shows its cover, without a turn of the box', async () => {
    const { now } = await up();
    now(house(second));
    await load(TWO);
    expect(taped()).toBe('on');
    expect(card()).toHaveAccessibleName('Take the cover down: Low Bridge by Paper Harbour');
    expect([...document.querySelectorAll('.taped img')].at(-1)).toHaveAttribute('src', TWO);
    expect(turning()).toBe(false);
    expect(front()).toBe(TWO);
  });

  it('comes down when there is no cover to show, and then the box turns', async () => {
    const { now } = await up();
    now(house(none));
    expect(taped()).toBe('coming-off');
    expect(turning()).toBe(false);
    await pass(GONE_MS);
    expect(card()).toBeNull();
    expect(turning()).toBe(true);
    await pass(TURN_MS);
    expect(front()).toBe('logo');
  });

  it('goes away with Stop', async () => {
    const { now } = await up();
    now(sampleSet('stopped'));
    await pass(GONE_MS);
    expect(document.querySelector('.taped')).toBeNull();
    expect(document.querySelector('.strip-box')).toBeNull();
  });

  it('is there and gone at once under reduce motion', async () => {
    stubMedia({ '(prefers-reduced-motion: reduce)': true });
    render(strip(house()));
    await load(ONE);
    await pass(TURN_MS);
    fireEvent.click(box());
    await pass(0);
    expect(document.querySelector('.taped')).toHaveAttribute('data-lifted');
    fireEvent.click(card() as HTMLElement);
    await pass(0);
    expect(card()).toBeNull();
  });
});
