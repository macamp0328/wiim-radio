// What a keyboard, a screen reader and the Back button meet when screens open and close (#84).
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OnAirSample } from '../api';
import { stubMedia, unstubMedia } from '../theme/testMedia';
import { Shell, WIDE_QUERY } from './Shell';
import { toNewAddress } from './testNav';

beforeEach(() => {
  window.history.pushState(null, '', '#/');
});
afterEach(() => {
  unstubMedia();
  vi.restoreAllMocks();
});

const page = () =>
  render(
    <OnAirSample set="house">
      <Shell />
    </OnAirSample>,
  );

/** Follow a link by the keyboard: it has focus when it is pressed. */
async function follow(link: HTMLElement) {
  act(() => link.focus());
  await toNewAddress(() => link.click());
}

const pressEsc = (from: Element = document.activeElement ?? document.body) =>
  fireEvent.keyDown(from, { key: 'Escape' });

const pressEscape = () => toNewAddress(() => pressEsc());

const region = (name: string) => screen.getByRole('region', { name });
const moreKey = () => screen.getByRole('link', { name: /^More/ });
const last10Key = () => screen.getByRole('link', { name: 'Last 10' });

describe('a screen and the keyboard', () => {
  it('takes focus when it opens, and gives it back to what opened it on Escape', async () => {
    page();
    await follow(moreKey());
    expect(region('More')).toHaveFocus();
    await pressEscape();
    expect(window.location.hash).toBe('#/');
    expect(screen.queryByRole('region', { name: 'More' })).toBeNull();
    expect(moreKey()).toHaveFocus();
  });

  it('goes back up a step at a time, onto the row that led on', async () => {
    page();
    await follow(moreKey());
    await follow(within(region('More')).getByRole('link', { name: /status page/i }));
    expect(region('Status')).toHaveFocus();
    await pressEscape();
    expect(window.location.hash).toBe('#/more');
    expect(within(region('More')).getByRole('link', { name: /status page/i })).toHaveFocus();
  });

  it('lands on the deck key that began it, from a screen two steps in', async () => {
    page();
    await follow(moreKey());
    await follow(within(region('More')).getByRole('link', { name: /^Signal map/ }));
    await pressEscape();
    expect(window.location.hash).toBe('#/');
    expect(moreKey()).toHaveFocus();
  });

  it('lands on the deck key for the first step when the page started part of the way in', async () => {
    window.history.pushState(null, '', '#/more');
    page();
    await follow(within(region('More')).getByRole('link', { name: /^Signal map/ }));
    await pressEscape();
    expect(window.location.hash).toBe('#/');
    expect(moreKey()).toHaveFocus();
  });

  it('leaves Escape to a field being filled in', async () => {
    window.history.pushState(null, '', '#/saved');
    page();
    const field = document.createElement('input');
    region('Saved songs').append(field);
    const back = vi.spyOn(window.history, 'back');
    pressEsc(field);
    // the page started here, so closing would have changed the address at once
    expect(window.location.hash).toBe('#/saved');
    expect(back).not.toHaveBeenCalled();
  });
});

describe('closing and the Back button', () => {
  it('goes a step back when the screen was opened from there, so Back cannot reopen it', async () => {
    const back = vi.spyOn(window.history, 'back');
    page();
    await follow(last10Key());
    await follow(screen.getByRole('button', { name: 'Close' }));
    expect(back).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(last10Key()).toHaveFocus();
  });

  it('does the same for the back key of a screen', async () => {
    const back = vi.spyOn(window.history, 'back');
    page();
    await follow(moreKey());
    await follow(screen.getByRole('link', { name: 'Back to the deck' }));
    expect(back).toHaveBeenCalledTimes(1);
    expect(window.location.hash).toBe('#/');
  });

  it('takes the place of the screen in history when the page started on it', async () => {
    window.history.pushState(null, '', '#/more');
    const back = vi.spyOn(window.history, 'back');
    page();
    const entries = window.history.length;
    await follow(screen.getByRole('link', { name: 'Back to the deck' }));
    expect(back).not.toHaveBeenCalled();
    expect(window.history.length).toBe(entries);
    expect(window.location.hash).toBe('#/');
    expect(screen.queryByRole('region', { name: 'More' })).toBeNull();
  });
});

describe('Last 10 over the screen it was opened from', () => {
  const sheet = () => screen.queryByRole('dialog', { name: 'Last 10' });
  const stripLink = () => within(region('Signal map')).getByRole('link', { name: 'Last 10' });

  async function fromTheMap() {
    page();
    await follow(moreKey());
    await follow(within(region('More')).getByRole('link', { name: /^Signal map/ }));
    await follow(stripLink());
  }

  it('lies on the map, and the X goes a step back to it', async () => {
    await fromTheMap();
    expect(sheet()).toBeInTheDocument();
    // The map is still there under the sheet, and out of reach.
    const map = document.querySelector('.shell .screen[aria-label="Signal map"]');
    expect(map?.closest('[inert]')).not.toBeNull();
    const back = vi.spyOn(window.history, 'back');
    await follow(screen.getByRole('button', { name: 'Close' }));
    expect(back).toHaveBeenCalledTimes(1);
    expect(window.location.hash).toBe('#/map');
    expect(sheet()).toBeNull();
    expect(map?.closest('[inert]')).toBeNull();
    expect(stripLink()).toHaveFocus();
  });

  it('is left by the Back button onto the map', async () => {
    await fromTheMap();
    await toNewAddress(() => window.history.back());
    expect(window.location.hash).toBe('#/map');
    expect(sheet()).toBeNull();
    expect(region('Signal map')).toBeInTheDocument();
  });

  it('still lies on the map after a reload, and closes to it', async () => {
    window.history.pushState(null, '', '#/map');
    window.history.pushState({ onairFrom: '#/map' }, '', '#/last10');
    page();
    expect(sheet()).toBeInTheDocument();
    expect(document.querySelector('.shell .screen[aria-label="Signal map"]')).not.toBeNull();
    await follow(screen.getByRole('button', { name: 'Close' }));
    expect(window.location.hash).toBe('#/map');
    expect(sheet()).toBeNull();
  });

  it('lies on the deck when it was opened by its address', () => {
    window.history.pushState(null, '', '#/last10');
    page();
    expect(sheet()).toBeInTheDocument();
    expect(document.querySelector('.shell .screen')).toBeNull();
  });
});

describe('a wide window', () => {
  it('puts focus on the screen that opens in the column', async () => {
    stubMedia({ [WIDE_QUERY]: true });
    page();
    await follow(moreKey());
    await follow(within(region('More')).getByRole('link', { name: /^Signal map/ }));
    expect(region('Signal map')).toHaveFocus();
  });

  it('closes More with the key that opened it, and Back cannot reopen it', async () => {
    stubMedia({ [WIDE_QUERY]: true });
    const back = vi.spyOn(window.history, 'back');
    page();
    expect(moreKey()).toHaveAttribute('aria-expanded', 'false');
    await follow(moreKey());
    expect(moreKey()).toHaveAttribute('aria-expanded', 'true');
    expect(moreKey()).toHaveAttribute('data-latched', 'true');
    expect(within(region('More')).getByRole('link', { name: 'Back to the deck' })).toBeVisible();

    await follow(moreKey());
    expect(back).toHaveBeenCalledTimes(1);
    expect(window.location.hash).toBe('#/');
    expect(screen.queryByRole('region', { name: 'More' })).toBeNull();
    expect(moreKey()).toHaveAttribute('aria-expanded', 'false');
    expect(moreKey()).toHaveFocus();

    await follow(moreKey());
    expect(region('More')).toHaveFocus();
  });

  it('takes one step back when the key is pressed twice in a hurry', async () => {
    stubMedia({ [WIDE_QUERY]: true });
    const back = vi.spyOn(window.history, 'back');
    page();
    await follow(moreKey());
    await toNewAddress(() => {
      moreKey().click();
      moreKey().click();
    });
    expect(back).toHaveBeenCalledTimes(1);
    expect(window.location.hash).toBe('#/');
  });

  it('goes from a screen under More back to More, and then closes it', async () => {
    stubMedia({ [WIDE_QUERY]: true });
    page();
    await follow(moreKey());
    await follow(within(region('More')).getByRole('link', { name: /^Signal map/ }));
    expect(moreKey()).toHaveAttribute('aria-expanded', 'false');
    await follow(moreKey());
    expect(region('More')).toBeInTheDocument();
    await follow(moreKey());
    expect(window.location.hash).toBe('#/');
  });
});

describe('a list up beside the deck', () => {
  const holdKey = () => screen.getByRole('button', { name: /^KEXP 90\.3/ });
  const enterList = (key: HTMLElement) =>
    toNewAddress(() => fireEvent.keyDown(key, { key: 'Enter', shiftKey: true }));

  it('gives its place in history to another station, so Back cannot reopen it', async () => {
    stubMedia({ [WIDE_QUERY]: true });
    page();
    await follow(last10Key());
    const length = window.history.length;
    await enterList(holdKey());
    expect(window.location.hash).toMatch(/^#\/last10\/\d+$/);
    expect(window.history.length).toBe(length);
    await follow(screen.getByRole('button', { name: 'Close' }));
    expect(window.location.hash).toBe('#/');
  });

  it('gives its place to More, whose back key then leaves no list behind', async () => {
    stubMedia({ [WIDE_QUERY]: true });
    page();
    await follow(last10Key());
    const length = window.history.length;
    await follow(moreKey());
    expect(window.history.length).toBe(length);
    await follow(within(region('More')).getByRole('link', { name: /Back/ }));
    expect(window.location.hash).toBe('#/');
  });

  it('steps back to the screen the list was opened from, and leaves no second copy', async () => {
    stubMedia({ [WIDE_QUERY]: true });
    const back = vi.spyOn(window.history, 'back');
    page();
    await follow(moreKey());
    await follow(last10Key());
    await follow(moreKey());
    expect(window.location.hash).toBe('#/more');
    expect(back).toHaveBeenCalledTimes(1);
    await follow(within(region('More')).getByRole('link', { name: /Back/ }));
    expect(window.location.hash).toBe('#/');
  });
});
