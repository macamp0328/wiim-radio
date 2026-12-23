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
  it('is the Guide as a list, each station with what is on and next, and a way to the full one', async () => {
    render(panel());
    await settle();
    const list = guide() as HTMLElement;
    const rows = within(list).getAllByRole('listitem');
    expect(rows.length).toBeGreaterThan(1);
    // what is next has a line of its own
    const lines = [...list.querySelectorAll('.guide-list-shows')];
    expect(lines.some((line) => line.textContent?.startsWith('then '))).toBe(true);
    expect(within(list).getByRole('link', { name: 'Full guide' })).toHaveAttribute(
      'href',
      '#/guide',
    );
    expect(within(list).queryAllByRole('button')).toHaveLength(0);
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
