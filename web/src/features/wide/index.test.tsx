import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { OnAirSample, type SampleSetName } from '../../api';
import { Shell, WIDE_QUERY } from '../../shell/Shell';
import type { StackedScreen } from '../../shell/screens';
import { stubMedia, unstubMedia } from '../../theme/testMedia';
import Wide, { type WideProps } from './index';

const panel = (props: WideProps = {}, set: SampleSetName = 'house') => (
  <OnAirSample set={set}>
    <Wide {...props} />
  </OnAirSample>
);

const guide = () => screen.queryByRole('region', { name: 'Guide' });
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 5))));

afterEach(() => unstubMedia());

describe('wide: the column', () => {
  it('is three hours of the Guide for each station, and a way to the full one', async () => {
    render(panel());
    await settle();
    const list = guide() as HTMLElement;
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(17);
    expect(list.querySelectorAll('.guide-hour')).toHaveLength(3);
    for (const row of rows) expect(within(row).getAllByRole('button').length).toBeGreaterThan(0);
    expect(within(list).getAllByRole('button').length).toBeGreaterThan(17);
    expect(within(list).getByRole('link', { name: 'Full guide' })).toHaveAttribute(
      'href',
      '#/guide',
    );
  });

  it('has one Tab stop for the shows, and the arrows move between them', async () => {
    render(panel());
    await settle();
    const list = guide() as HTMLElement;
    const stops = within(list)
      .getAllByRole('button')
      .filter((b) => b.tabIndex === 0);
    expect(stops).toHaveLength(1);
    const first = stops[0] as HTMLElement;
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowDown' });
    expect(document.activeElement).not.toBe(first);
    expect(document.activeElement).toHaveClass('guide-show');
    expect(document.activeElement).toHaveAttribute('tabindex', '0');
  });

  it('says more about a show on a press, shuts it on another, and tunes nothing', async () => {
    render(panel());
    await settle();
    const list = guide() as HTMLElement;
    const block = within(list).getAllByRole('button')[0] as HTMLElement;
    expect(block).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(block);
    expect(block).toHaveAttribute('aria-expanded', 'true');
    const card = document.getElementById(block.getAttribute('aria-controls') ?? '');
    expect(card?.textContent).toMatch(/ to /);
    expect(list.querySelector('[aria-live="polite"]')?.textContent).toContain('KUTX: ');
    fireEvent.click(block);
    expect(block).toHaveAttribute('aria-expanded', 'false');
    expect(list.querySelector('.guide-list-card')).toBeNull();
    expect(list.querySelector('[aria-live="polite"]')?.textContent).toBe('');
  });

  it.each(['more', 'status', 'saved', 'map'] as const)(
    "draws %s as the shell frames it, in the list's place",
    (name) => {
      render(panel({ screen: name, renderScreen: (n: StackedScreen) => <p>the {n} screen</p> }));
      expect(screen.getByText(`the ${name} screen`)).toBeInTheDocument();
      expect(guide()).toBeNull();
    },
  );

  it('lifts the screensaver over the deck', () => {
    const view = render(
      panel({ screen: 'screensaver', renderScreen: (n: StackedScreen) => <p>the {n} screen</p> }),
    );
    expect(view.container.querySelector('.wide-cover')).toHaveTextContent('the screensaver screen');
  });
});

describe('wide: in the shell', () => {
  const open = (hash: string) => {
    stubMedia({ [WIDE_QUERY]: true });
    window.location.hash = hash;
    return render(<Shell />);
  };
  const side = () => screen.getByRole('complementary', { name: 'Side panel' });
  const go = (hash: string) =>
    act(() => {
      window.location.hash = hash;
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
  const deck = () => document.querySelector('.shell-deck-col');

  it('opens More and the map in the column, with the deck still in reach', () => {
    open('#/');
    go('#/more');
    expect(within(side()).getByRole('region', { name: 'More' })).toBeInTheDocument();
    expect(deck()).not.toHaveAttribute('inert');
    go('#/map');
    expect(within(side()).getByRole('region', { name: 'Signal map' })).toBeInTheDocument();
  });

  it('keeps the map quiet for a screen reader, where the deck already says the change', () => {
    open('#/map');
    expect(side().querySelector('.map-words p[aria-live]')).toHaveAttribute('aria-live', 'off');
  });

  it('covers the whole window with the full Guide, not the column', () => {
    open('#/');
    go('#/guide');
    expect(document.querySelector('[data-slot="screen"] .guide-grid')).not.toBeNull();
    expect(side().querySelector('.guide-grid')).toBeNull();
    expect(deck()).toHaveAttribute('inert');
  });

  it('puts the deck out of reach under the screensaver, which covers the whole window', () => {
    open('#/');
    go('#/screensaver');
    expect(deck()).toHaveAttribute('inert');
  });

  it('lays Last 10 in the column, and its key takes it away again', async () => {
    open('#/');
    const key = () => screen.getByRole('link', { name: 'Last 10' });
    expect(key()).toHaveAttribute('aria-expanded', 'false');
    go('#/last10');
    expect(screen.getByRole('dialog', { name: 'Last 10' })).toHaveAttribute('aria-modal', 'false');
    expect(deck()).not.toHaveAttribute('inert');
    expect(side()).toHaveAttribute('inert');
    expect(key()).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(key());
    await waitFor(() => expect(window.location.hash).toBe('#/'));
  });
});
