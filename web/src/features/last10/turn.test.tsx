// The whole page turn (#471). jsdom has no films: a pretend one says what was asked for. How it looks
// on each frame is check:motion's.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSampleStore, OnAirProvider } from '../../api';
import { Sheet } from '../../theme';
import Last10 from './index';
import { Last10Sheet } from './Last10Sheet';
import { HALF_MS } from './turn';

interface Film {
  of: Element;
  frames: Keyframe[];
  currentTime: number;
  cancelled: boolean;
  finish: () => void;
  finished: Promise<unknown>;
  cancel: () => void;
}
let films: Film[] = [];

beforeEach(() => {
  films = [];
  Element.prototype.animate = function (this: Element, frames: unknown) {
    let finish = () => {};
    let fail = (_: Error) => {};
    const finished = new Promise((done, no) => {
      finish = () => done(null);
      fail = no;
    });
    finished.catch(() => {});
    const film: Film = {
      of: this,
      frames: frames as Keyframe[],
      currentTime: 0,
      cancelled: false,
      finish,
      finished,
      cancel: () => {
        film.cancelled = true;
        fail(new Error('cancelled'));
      },
    };
    films.push(film);
    return film as unknown as Animation;
  };
});

afterEach(() => {
  cleanup();
  delete (Element.prototype as { animate?: unknown }).animate;
  vi.unstubAllGlobals();
});

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

async function open() {
  const sample = createSampleStore({ set: 'house' });
  render(
    <OnAirProvider store={sample.store}>
      <Sheet label="Last 10" onClose={() => {}}>
        <Last10 slot="2" />
      </Sheet>
    </OnAirProvider>,
  );
  await settle();
  films = [];
}

const sheet = () => document.querySelector('.sheet:not(.last10-leaf)') as HTMLElement;
const pictures = () => [...document.querySelectorAll('.last10-leaf')];
const headOf = (el: Element | undefined) => el?.querySelector('.last10-head')?.textContent;
const toStory = () => fireEvent.click(screen.getByRole('button', { name: /More about/ }));
const toSongs = () => fireEvent.click(screen.getByRole('button', { name: 'Back to the songs' }));
/** Where a film has its element halfway, and which way it leans there. */
const halfway = (film: Film | undefined) =>
  film?.frames.filter((f) => f.offset === 0.5).map((f) => f.transform);

describe('the page turn (#471)', () => {
  it('lays the old side over the new one and turns it away, then turns the new one in', async () => {
    await open();
    toStory();
    const [picture] = pictures();
    expect(pictures()).toHaveLength(1);
    expect(headOf(picture)).toBe('WFMU 91.1: the last 10');
    expect(headOf(sheet())).toBe('About WFMU 91.1');
    const [away, back] = films;
    expect([away?.of, back?.of]).toEqual([picture, sheet()]);
    expect(halfway(away)?.[0]).toContain('rotateY(85deg)');
    expect(halfway(back)?.[1]).toContain('rotateY(-85deg)');
    // The new side is not seen until the old one has gone, and then it is.
    expect(back?.frames.filter((f) => f.offset === 0.5).map((f) => f.opacity)).toEqual([0, 1]);
    // The picture is nothing to a screen reader or the keyboard: the focus is on the new side.
    expect(picture).toHaveAttribute('aria-hidden', 'true');
    expect(picture).not.toHaveAttribute('role');
    for (const el of picture?.querySelectorAll('button, a') ?? []) {
      expect(el).toHaveAttribute('tabindex', '-1');
      expect(el).not.toHaveAttribute('href');
    }
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(1);
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }));
  });

  it('turns back the other way', async () => {
    await open();
    toStory();
    films[1]?.finish();
    await settle();
    expect(pictures()).toHaveLength(0);
    films = [];
    toSongs();
    expect(headOf(pictures()[0])).toBe('About WFMU 91.1');
    expect(halfway(films[0])?.[0]).toContain('rotateY(-85deg)');
    expect(halfway(films[1])?.[1]).toContain('rotateY(85deg)');
  });

  it.each([40, 250])('turned back %i ms in, goes on from where it is', async (in_) => {
    await open();
    toStory();
    for (const film of films) film.currentTime = in_;
    const [away, back] = films;
    films = [];
    toSongs();
    expect([away?.cancelled, back?.cancelled]).toEqual([true, true]);
    expect(pictures()).toHaveLength(1);
    expect(films.map((f) => f.currentTime)).toEqual([2 * HALF_MS - in_, 2 * HALF_MS - in_]);
  });

  it('is still under "reduce motion"', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduce'),
      addEventListener() {},
      removeEventListener() {},
    }));
    await open();
    toStory();
    expect(films).toHaveLength(0);
    expect(pictures()).toHaveLength(0);
  });

  it('is over at once when the sheet is closed in the middle of it', async () => {
    const sample = createSampleStore({ set: 'house' });
    const at = (open_: boolean) => (
      <OnAirProvider store={sample.store}>
        <Last10Sheet at={open_ ? { slot: '2' } : null} onClose={() => {}}>
          {(slot) => <Last10 slot={slot} />}
        </Last10Sheet>
      </OnAirProvider>
    );
    const view = render(at(true));
    await settle();
    toStory();
    expect(pictures()).toHaveLength(1);
    view.rerender(at(false));
    expect(pictures()).toHaveLength(0);
  });
});
