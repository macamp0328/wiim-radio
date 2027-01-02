import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OnAirSample } from '../api';
import { stubMedia, unstubMedia } from '../theme/testMedia';
import { Shell, WIDE_QUERY } from './Shell';
import { toNewAddress } from './testNav';

beforeEach(() => {
  window.history.pushState(null, '', '#/');
});
afterEach(unstubMedia);

const page = () =>
  render(
    <OnAirSample set="house">
      <Shell />
    </OnAirSample>,
  );

const corner = () => document.querySelectorAll<HTMLElement>('.corner-stop .bk-stop');
const go = (hash: string) =>
  toNewAddress(() => {
    window.location.hash = hash;
  });

// A screen to a test: each draws the whole page, and several in one go over 5 seconds on a busy Mac.
describe('Stop over what covers the deck (#237)', () => {
  it('is not on the deck itself', () => {
    page();
    expect(corner()).toHaveLength(0);
  });

  it.each([
    '#/more',
    '#/changes',
    '#/status',
    '#/saved',
    '#/stations',
    '#/map',
    '#/guide',
    '#/last10',
    '#/screensaver',
  ])('is on %s on a phone, once, and leaves you there', async (hash) => {
    page();
    await go(hash);
    expect(corner()).toHaveLength(1);
    // The screensaver is pressed from a keyboard, below.
    if (hash === '#/screensaver') return;
    await act(async () => corner()[0]?.click());
    expect(window.location.hash).toBe(hash);
  });

  it.each([
    ['#/more', 0],
    ['#/changes', 0],
    ['#/status', 0],
    ['#/saved', 0],
    ['#/stations', 0],
    ['#/map', 0],
    ['#/last10', 0],
    ['#/guide', 1],
    ['#/screensaver', 1],
  ])('beside a wide window, %s has %i: the deck in view is not doubled', async (hash, count) => {
    stubMedia({ [WIDE_QUERY]: true });
    page();
    await go(hash);
    expect(corner()).toHaveLength(count);
  });

  it('is reached and pressed from a keyboard on the screensaver, which stays', async () => {
    page();
    await go('#/screensaver');
    const stop = corner()[0] as HTMLElement;
    for (let i = 0; i < 40 && document.activeElement !== stop; i++) {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Tab' });
    }
    expect(stop).toHaveFocus();
    for (const key of ['Enter', ' ']) {
      // Left alone: the button's own press does the stopping.
      expect(fireEvent.keyDown(stop, { key }), key).toBe(true);
    }
    expect(window.location.hash).toBe('#/screensaver');
  });
});
