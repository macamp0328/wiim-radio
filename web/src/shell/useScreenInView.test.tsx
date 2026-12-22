// A phone on its side scrolls as one page: a screen that opens in the side panel is brought up to
// the top. jsdom lays nothing out, so these ask what the page was told to scroll to.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OnAirSample } from '../api';
import { stubMedia, unstubMedia } from '../theme/testMedia';
import { Shell, WIDE_QUERY } from './Shell';
import { toNewAddress } from './testNav';

const into = vi.fn<(this: Element, where?: unknown) => void>();
let css: HTMLStyleElement;

beforeEach(() => {
  into.mockClear();
  Element.prototype.scrollIntoView = into as unknown as Element['scrollIntoView'];
  css = document.head.appendChild(document.createElement('style'));
  css.textContent = '.shell { overflow-y: auto }'; // only a phone on its side has this (shell.css)
  window.history.pushState(null, '', '#/');
});
afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  css.remove();
  unstubMedia();
});

const page = (wide = true) => {
  const media = stubMedia({ [WIDE_QUERY]: wide });
  const { container } = render(
    <OnAirSample set="house">
      <Shell />
    </OnAirSample>,
  );
  const shell = container.querySelector('.shell') as HTMLElement;
  return { media, shell };
};
/** What was scrolled to since last asked, by class name. */
const scrolledTo = () => {
  const seen = into.mock.contexts.map((el) => (el as Element).classList[0]);
  into.mockClear();
  return seen;
};
const press = (link: HTMLElement) =>
  toNewAddress(() => {
    link.focus();
    link.click();
  });
const more = () => screen.getByRole('link', { name: /^More/ });

describe('a phone on its side', () => {
  it('brings a screen to the top when it opens, and the deck when it closes', async () => {
    const { shell } = page();
    expect(scrolledTo()).toEqual([]);
    await press(more());
    expect(scrolledTo()).toEqual(['shell-side', 'screen']);
    shell.scrollTop = 300;
    await press(screen.getByRole('link', { name: 'Back to the deck' }));
    expect(shell.scrollTop).toBe(0);
  });

  it('does it for the screen the page starts on', () => {
    window.history.pushState(null, '', '#/status');
    page();
    expect(scrolledTo()[0]).toBe('shell-side');
  });

  it('does it when the phone is turned with a screen open', () => {
    window.history.pushState(null, '', '#/more');
    const { media } = page(false);
    expect(scrolledTo()).toEqual([]);
    act(() => media.set(WIDE_QUERY, true));
    expect(scrolledTo()[0]).toBe('shell-side');
  });

  it('goes back to the row that led on', async () => {
    page();
    await press(more());
    const more_ = within(screen.getByRole('region', { name: 'More' }));
    await press(more_.getByRole('link', { name: /status page/i }));
    into.mockClear();
    await press(screen.getByRole('link', { name: 'Back to More' }));
    expect(into.mock.contexts.at(-1)).toBe(
      within(screen.getByRole('region', { name: 'More' })).getByRole('link', {
        name: /status page/i,
      }),
    );
  });

  it('stays where it is when Last 10 opens and closes, and when the panel changes view', async () => {
    window.history.pushState(null, '', '#/map');
    const { shell } = page();
    scrolledTo();
    shell.scrollTop = 200;
    await toNewAddress(() => fireEvent.click(screen.getByRole('button', { name: 'GUIDE' })));
    expect(window.location.hash).toBe('#/');
    await press(screen.getByRole('link', { name: 'Last 10' }));
    await toNewAddress(() => fireEvent.click(screen.getByRole('button', { name: 'Close' })));
    expect(shell.scrollTop).toBe(200);
    expect(scrolledTo()).toEqual([]);
  });
});

it('scrolls nothing on a window that is wide and high', async () => {
  css.remove();
  page();
  await press(more());
  expect(scrolledTo()).toEqual([]);
});
