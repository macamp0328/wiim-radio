// The sleeve behind the strip (#239): when there is one, what it may ask of the network, and how a
// touch, a key and a new song move it. Where it lies and what it covers needs a browser:
// npm run check:design.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OnAirSample, type SampleSet, type SampleSetName, sampleSet } from '../../api';
import { readCss } from '../../theme/readCss';
import { stubMedia, unstubMedia } from '../../theme/testMedia';
import Strip from './index';
import { DOWN_MS, Sleeve, sleeveOf } from './Sleeve';

const ART = 'https://covers.example/one.jpg';
const row = (() => {
  const { now } = sampleSet('house');
  const st = now.stations.find((s) => s.slot === 7);
  if (!st) throw new Error('no slot 7');
  return {
    ...st,
    title: 'Slow Tide',
    artist: 'Paper Harbour',
    art: ART,
    playing: true,
    ready: false,
  } as unknown as NonNullable<Parameters<typeof sleeveOf>[0]>;
})();

let size = 500;
beforeEach(() => {
  vi.useFakeTimers();
  size = 500;
  HTMLImageElement.prototype.decode ??= () => Promise.resolve();
  vi.spyOn(HTMLImageElement.prototype, 'decode').mockResolvedValue(undefined);
  for (const side of ['naturalWidth', 'naturalHeight'] as const)
    vi.spyOn(HTMLImageElement.prototype, side, 'get').mockImplementation(() => size);
  // What a finger pulls through: 300 px of sleeve (jsdom lays nothing out).
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(300);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  unstubMedia();
});

const img = (at = 0) => document.querySelectorAll<HTMLImageElement>('.sleeve img')[at];
const load = async (at = 0) => {
  await act(async () => {
    fireEvent.load(img(at) as HTMLImageElement);
  });
};
const button = () => screen.queryByRole('button', { name: /^Album sleeve/ });
const pass = (ms: number) => act(async () => vi.advanceTimersByTime(ms));
const out = () => button()?.getAttribute('aria-expanded') === 'true';
const shown = () => {
  const el = button();
  if (!el) throw new Error('no sleeve');
  return el;
};

async function standing(props: Partial<typeof row> = {}) {
  const view = render(<Sleeve row={{ ...row, ...props }} />);
  await load();
  return view;
}

describe('when there is a sleeve', () => {
  it('has one for a song that plays, named after it', () => {
    expect(sleeveOf(row)).toMatchObject({
      src: ART,
      name: 'Album sleeve: Slow Tide by Paper Harbour',
    });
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
    expect(sleeveOf(st as typeof row | null)).toBeNull();
  });
});

describe('in the strip', () => {
  const strip = (name: SampleSetName, change?: (set: SampleSet) => void, saverKey = true) => {
    const set = sampleSet(name);
    change?.(set);
    return render(
      <OnAirSample set={set}>
        <Strip saverKey={saverKey} />
      </OnAirSample>,
    );
  };

  it("asks for the playing station's sleeve and no other", () => {
    const set = sampleSet('house');
    expect(set.now.stations.filter((s) => s.art).length).toBeGreaterThan(1);
    strip('house');
    const asked = [...document.querySelectorAll('.sleeve img')].map((i) => i.getAttribute('src'));
    expect(asked).toEqual([set.now.stations.find((s) => s.slot === 7)?.art]);
  });

  it.each(['stopped', 'switching', 'no-speakers'] as const)('has none: %s', (name) => {
    strip(name);
    expect(document.querySelector('.sleeve')).toBeNull();
  });

  it('adds nothing to the page for a song without art', () => {
    const { container } = strip('house', (set) => {
      for (const s of set.now.stations) delete s.art;
    });
    expect(container.querySelector('.sleeve')).toBeNull();
    expect(container.querySelectorAll('section.strip')).toHaveLength(1);
  });

  it("belongs to the deck: the map's strip has none", () => {
    strip('house', undefined, false);
    expect(document.querySelector('.sleeve')).toBeNull();
  });
});

describe('the picture', () => {
  it('tells its host nothing, comes last, and is out of sight until it is there', async () => {
    render(<Sleeve row={row} />);
    expect(img()).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(img()).toHaveAttribute('fetchpriority', 'low');
    expect(document.querySelector('[data-standing]')).toBeNull();
    expect(button()).toBeNull();
    await load();
    expect(document.querySelector('[data-standing]')).not.toBeNull();
    expect(button()).toBeInTheDocument();
  });

  it('leaves no trace of one that fails', async () => {
    render(<Sleeve row={row} />);
    await act(async () => {
      fireEvent.error(img() as HTMLImageElement);
    });
    await pass(5000);
    expect(document.querySelector('[data-standing]')).toBeNull();
    expect(button()).toBeNull();
  });

  it('does not blow a thumbnail up', async () => {
    size = 100;
    await standing();
    expect(button()).toBeNull();
  });

  it('takes no room in the page', () => {
    expect(readCss()['features/strip/sleeve.css']).toMatch(/\.sleeve \{[^}]*\n {2}height: 0;/);
  });

  it('goes down in the time the script waits', () => {
    const css = readCss()['features/strip/sleeve.css'] ?? '';
    expect(Number(css.match(/--sleeve-down: ([\d.]+)s/)?.[1]) * 1000).toBe(DOWN_MS);
  });
});

describe('a new song', () => {
  it('puts the old sleeve down before the next comes up, and only to its edge', async () => {
    const { rerender } = await standing();
    fireEvent.click(shown());
    expect(out()).toBe(true);
    rerender(<Sleeve row={{ ...row, title: 'Low Bridge', art: 'https://covers.example/2.jpg' }} />);
    await load(1);
    expect(document.querySelector('[data-standing]')).toBeNull();
    expect(out()).toBe(false);
    await pass(DOWN_MS);
    expect(document.querySelectorAll('.sleeve img')).toHaveLength(1);
    expect(document.querySelector('[data-standing] img')).toHaveAttribute(
      'src',
      'https://covers.example/2.jpg',
    );
    expect(button()).toHaveAccessibleName(/Low Bridge/);
    expect(out()).toBe(false);
  });

  it('comes back only to its edge when the same song drops away and returns', async () => {
    const { rerender } = await standing();
    fireEvent.click(shown());
    rerender(<Sleeve row={{ ...row, art: undefined }} />);
    rerender(<Sleeve row={row} />); // before it had gone
    expect(out()).toBe(false);
    fireEvent.click(shown());
    rerender(<Sleeve row={{ ...row, art: undefined }} />);
    await pass(DOWN_MS);
    rerender(<Sleeve row={row} />);
    await load();
    expect(button()).toBeInTheDocument();
    expect(out()).toBe(false);
    expect(document.querySelector('[data-guard]')).toBeNull();
  });

  it('goes down and stays down when the next has none', async () => {
    const { rerender, container } = await standing();
    rerender(<Sleeve row={{ ...row, title: 'Low Bridge', art: undefined }} />);
    await pass(DOWN_MS);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('a touch', () => {
  /** A finger on the edge, moved up by `far` px in `ms`, held `rest` ms and lifted. */
  const pull = (far: number, ms: number, rest = 200) => {
    const at = (
      type: 'pointerDown' | 'pointerMove' | 'pointerUp',
      y: number,
      timeStamp: number,
    ) => {
      const name = type.toLowerCase();
      const event = new MouseEvent(name, { bubbles: true, clientY: y, button: 0 });
      Object.defineProperties(event, {
        pointerId: { value: 1 },
        isPrimary: { value: true },
        timeStamp: { value: timeStamp },
      });
      fireEvent(shown(), event);
    };
    at('pointerDown', 600, 1000);
    const leaned = document.querySelector<HTMLElement>('.sleeve')?.style.getPropertyValue('--out');
    for (let i = 1; i <= 5; i++) at('pointerMove', 600 - (far * i) / 5, 1000 + (ms * i) / 5);
    const held = document.querySelector<HTMLElement>('.sleeve')?.style.getPropertyValue('--out');
    at('pointerUp', 600 - far, 1000 + ms + rest);
    return { leaned: Number(leaned), held: Number(held) };
  };

  it('pulls it out and puts it back with a tap', async () => {
    await standing();
    fireEvent.click(shown());
    expect(out()).toBe(true);
    fireEvent.click(shown());
    expect(out()).toBe(false);
  });

  it('gives under the finger, follows it, and falls back when let go early', async () => {
    await standing();
    const { leaned, held } = pull(60, 400);
    expect(leaned).toBeGreaterThan(0);
    expect(held).toBeCloseTo(66 / 300, 1);
    expect(out()).toBe(false);
    expect(document.querySelector<HTMLElement>('.sleeve')?.style.getPropertyValue('--out')).toBe(
      '',
    );
  });

  it('stays under the finger where the strip is drawn larger', async () => {
    await standing();
    const el = document.querySelector<HTMLElement>('.sleeve') as HTMLElement;
    const pulled = () => {
      fireEvent.pointerDown(shown(), { pointerId: 1, isPrimary: true, clientY: 400 });
      fireEvent.pointerMove(shown(), { pointerId: 1, isPrimary: true, clientY: 300 });
      const far = Number(el.style.getPropertyValue('--out'));
      fireEvent.pointerCancel(shown(), { pointerId: 1, isPrimary: true });
      return far;
    };
    const plain = pulled();
    el.style.setProperty('--up', '1.125');
    expect(plain).toBeGreaterThan(0);
    expect(pulled() * 1.125).toBeCloseTo(plain, 5);
  });

  it('comes out when pulled far enough, or thrown', async () => {
    await standing();
    pull(160, 400);
    expect(out()).toBe(true);
    await pass(10);
    pull(-100, 300);
    expect(out()).toBe(false);
    await pass(10);
    pull(50, 50, 10);
    expect(out()).toBe(true);
  });

  it('is put back by a touch anywhere, whose keys stay out of reach until it is over', async () => {
    await standing();
    fireEvent.click(shown());
    fireEvent.pointerDown(document.body);
    expect(out()).toBe(false);
    const sleeve = document.querySelector('.sleeve');
    expect(sleeve).toHaveAttribute('data-guard');
    fireEvent.pointerUp(document.body);
    expect(sleeve).toHaveAttribute('data-guard'); // the click has still to come
    await pass(100);
    expect(sleeve).not.toHaveAttribute('data-guard');
  });

  it('never puts the bottom keys or the header out of reach', () => {
    const css = readCss()['features/strip/sleeve.css'] ?? '';
    const guard = css.match(/\n([^}]*)\{\s*pointer-events: none;\s*\}/g)?.join('') ?? '';
    expect(guard).toContain('.shell-tray');
    expect(guard).not.toMatch(/shell-bottom|shell-header|strip-play|strip-key|strip-saver/);
  });

  it('does not follow a finger under reduce motion: a pull shows it at once', async () => {
    stubMedia({ '(prefers-reduced-motion: reduce)': true });
    await standing();
    expect(pull(160, 400)).toEqual({ leaned: 0, held: 0 });
    expect(out()).toBe(true);
  });
});

describe('the keyboard', () => {
  it('puts it back with Escape', async () => {
    await standing();
    fireEvent.click(shown());
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(out()).toBe(false);
  });

  it('puts it back when another screen opens', async () => {
    await standing();
    fireEvent.click(shown());
    fireEvent(window, new HashChangeEvent('hashchange'));
    expect(out()).toBe(false);
  });

  it('hands its focus to the strip when its sleeve goes', async () => {
    const at = (art?: string) => (
      <>
        <Sleeve row={{ ...row, art }} />
        <section>
          <a className="strip-open" href="#/last10">
            Last 10
          </a>
        </section>
      </>
    );
    const { rerender } = render(at(ART));
    await load();
    shown().focus();
    rerender(at());
    await pass(DOWN_MS);
    expect(screen.getByRole('link', { name: 'Last 10' })).toHaveFocus();
  });
});
