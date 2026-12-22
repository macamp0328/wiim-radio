// Focus the page moves after a tap draws no ring; after a key press it does. jsdom draws nothing,
// so these look for the mark that base.css reads, and check the rules themselves in the CSS.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { OnAirSample } from '../api';
import { Shell } from '../shell/Shell';
import { readCss } from './readCss';

beforeEach(() => {
  window.history.pushState(null, '', '#/');
});
// A real tap leaves no key behind for the next test.
afterEach(() => window.history.pushState(null, '', '#/'));

const page = () =>
  render(
    <OnAirSample set="house">
      <Shell />
    </OnAirSample>,
  );

/** A new address takes the page a few turns of the clock, one after another. One long wait can end
    before them when the machine stalls; short ones in a row cannot. */
const settle = () =>
  act(async () => {
    for (let i = 0; i < 6; i++) await new Promise<void>((r) => setTimeout(r, 4));
  });
const link = (name: RegExp | string) => screen.getByRole('link', { name });
const quiet = () => document.activeElement?.hasAttribute('data-quiet');

/** A finger on a link: Safari gives a tapped link no focus, so none is given here. */
async function tap(element: HTMLElement) {
  fireEvent.pointerDown(element);
  act(() => element.click());
  await settle();
}

/** Enter on a link that has the focus. */
async function press(element: HTMLElement) {
  act(() => element.focus());
  fireEvent.keyDown(element, { key: 'Enter' });
  act(() => element.click());
  await settle();
}

describe('the ring on focus the page moved', () => {
  it('is not drawn on the key focus is handed back to after a tap', async () => {
    page();
    await tap(link(/^More/));
    await tap(link('Back to the deck'));

    expect(document.activeElement).toBe(link(/^More/));
    expect(quiet()).toBe(true);
  });

  it('is drawn on it after a key press', async () => {
    page();
    await press(link(/^More/));
    await press(link('Back to the deck'));

    expect(document.activeElement).toBe(link(/^More/));
    expect(quiet()).toBe(false);
  });

  it('comes back when a key is pressed, though not for a shortcut', async () => {
    page();
    await tap(link(/^More/));
    await tap(link('Back to the deck'));
    fireEvent.keyDown(document.activeElement as Element, { key: 'Meta', metaKey: true });
    fireEvent.keyDown(document.activeElement as Element, { key: 'c', metaKey: true });
    expect(quiet()).toBe(true);

    fireEvent.keyDown(document.activeElement as Element, { key: 'Tab' });
    expect(quiet()).toBe(false);
  });

  it('is drawn on a screensaver face reached by Tab after a touch', () => {
    window.history.pushState(null, '', '#/screensaver');
    page();
    fireEvent.pointerDown(window);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Tab' });

    expect(document.activeElement).toHaveAttribute('data-face');
    expect(quiet()).toBe(false);
  });

  it('leaves a field its ring', () => {
    page();
    const field = document.body.appendChild(document.createElement('input'));
    fireEvent.pointerDown(field);
    act(() => field.focus());

    expect(quiet()).toBe(false);
    field.remove();
  });
});

describe('the rules', () => {
  const css = readCss();
  const noRing = (file: string, selectors: string) =>
    expect(css[file]).toContain(`\n${selectors} {\n  outline: none;\n}`);

  it('draw no ring on marked focus, over any piece’s own ring', () => {
    noRing('theme/base.css', ':root [data-quiet]:focus-visible');
  });

  it('never ring a sheet, a screen or the screensaver: only what is inside them', () => {
    noRing('theme/parts.css', '.screen:focus-visible,\n.sheet:focus-visible');
    noRing('features/screensaver/screensaver.css', '.saver:focus-visible');
  });
});
