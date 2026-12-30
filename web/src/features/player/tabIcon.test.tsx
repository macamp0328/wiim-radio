import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StationRow } from '../../api';
import { drawKey, heardHue, keyColours } from './tabIcon';
import { type Heard, useTabTitle } from './tabTitle';

/** A canvas that writes down the colours it was filled with, and hands them back as its picture. */
function fakeCanvas() {
  let fills: string[] = [];
  const pen = {
    fillStyle: '',
    beginPath() {},
    roundRect() {},
    arc() {},
    stroke() {},
    fill() {
      fills.push(this.fillStyle);
    },
  };
  vi.stubGlobal('CanvasRenderingContext2D', class {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
    fills = [];
    return pen as unknown as CanvasRenderingContext2D;
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(
    () => `data:image/png,${fills.join('|')}`,
  );
}

const TODAY = [
  '<link rel="icon" type="image/svg+xml" href="/favicon.svg">',
  '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">',
  '<link rel="manifest" href="/manifest.webmanifest">',
].join('');

const hrefs = () =>
  [...document.head.querySelectorAll('link')].map((l) => l.getAttribute('href') ?? '');

const row = (slot: number, hue: number | null) =>
  ({
    slot,
    name: `Station ${slot}`,
    look: hue === null ? null : { hue, lightness: 0.75 },
  }) as StationRow;
const stations = [row(1, 28), row(2, 250), row(3, null)];

function Tab({ onAir }: { onAir: Heard }) {
  useTabTitle(onAir);
  return null;
}

const phone = (slot: number | null, status: Heard['phone']['status']): Heard => ({
  place: 'phone',
  cast: {
    there: false,
    phase: 'off',
    tv: null,
    status: null,
    name: null,
    note: null,
    volume: null,
  },
  playing: null,
  stations,
  phone: { slot, status },
  connection: 'ok',
});
const house = (playing: StationRow | null): Heard => ({
  ...phone(null, 'stopped'),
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
  playing,
});

/** The icon that stands for this hue (undefined: silence). */
const key = (hue: number | null | undefined) => {
  const { side, face, lamp } = keyColours(hue);
  return `data:image/png,${side}|${face}|${lamp}`;
};
const wearing = (hue: number | null | undefined) => [key(hue), key(hue), '/manifest.webmanifest'];

beforeEach(() => {
  document.head.innerHTML = TODAY;
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.head.innerHTML = '';
});

describe("the tab's icon", () => {
  it("is the station's colour with the lamp lit, and cream with it dark when stopped", () => {
    expect(keyColours(250)).toEqual({
      face: 'oklch(0.83 0.14 250)',
      side: 'oklch(0.56 0.15 250)',
      lamp: '#ff3b1f',
    });
    expect(keyColours(undefined)).toEqual({ face: '#fff8e6', side: '#b9a77f', lamp: '#6a5560' });
    // a station with no look still lights the lamp
    expect(keyColours(heardHue(row(3, null)))).toEqual({
      face: '#fff8e6',
      side: '#b9a77f',
      lamp: '#ff3b1f',
    });
  });

  it('follows this phone through a change of station and Stop', () => {
    fakeCanvas();
    const { rerender } = render(<Tab onAir={phone(1, 'playing')} />);
    expect(hrefs()).toEqual(wearing(28));
    rerender(<Tab onAir={phone(2, 'loading')} />);
    expect(hrefs()).toEqual(wearing(250));
    rerender(<Tab onAir={phone(null, 'stopped')} />);
    expect(hrefs()).toEqual(wearing(undefined));
    rerender(<Tab onAir={phone(1, 'paused')} />);
    expect(hrefs()).toEqual(wearing(undefined));
  });

  it('follows the house', () => {
    fakeCanvas();
    const { rerender } = render(<Tab onAir={house(row(2, 250))} />);
    expect(hrefs()).toEqual(wearing(250));
    rerender(<Tab onAir={house(row(1, 28))} />);
    expect(hrefs()).toEqual(wearing(28));
    rerender(<Tab onAir={house(null)} />);
    expect(hrefs()).toEqual(wearing(undefined));
  });

  it("puts today's back when the page lets go", () => {
    fakeCanvas();
    const { unmount } = render(<Tab onAir={phone(1, 'playing')} />);
    unmount();
    expect(document.head.innerHTML).toContain('type="image/svg+xml" href="/favicon.svg"');
    expect(hrefs()).toEqual(['/favicon.svg', '/favicon-32.png', '/manifest.webmanifest']);
  });

  it("stays today's where it cannot be drawn", () => {
    // no canvas at all, as here
    expect(drawKey(28)).toBeNull();
    fakeCanvas();
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(() => {
      throw new Error('refused');
    });
    render(<Tab onAir={phone(1, 'playing')} />);
    expect(hrefs()).toEqual(['/favicon.svg', '/favicon-32.png', '/manifest.webmanifest']);
  });
});
