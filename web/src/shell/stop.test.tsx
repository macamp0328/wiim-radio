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

describe('Stop over what covers the deck (#237)', () => {
  it('is on every screen and the list on a phone, once, and leaves you there', async () => {
    page();
    expect(corner()).toHaveLength(0);
    for (const hash of ['#/more', '#/status', '#/saved', '#/map', '#/guide', '#/last10']) {
      await go(hash);
      expect(corner(), hash).toHaveLength(1);
      await act(async () => corner()[0]?.click());
      expect(window.location.hash).toBe(hash);
    }
    await go('#/screensaver');
    expect(corner()).toHaveLength(1);
  });

  it('is not doubled where the deck stays in view beside a wide window', async () => {
    stubMedia({ [WIDE_QUERY]: true });
    page();
    for (const hash of ['#/more', '#/status', '#/saved', '#/map', '#/last10']) {
      await go(hash);
      expect(corner(), hash).toHaveLength(0);
    }
    for (const hash of ['#/guide', '#/screensaver']) {
      await go(hash);
      expect(corner(), hash).toHaveLength(1);
    }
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
