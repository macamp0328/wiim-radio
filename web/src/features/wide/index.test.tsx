import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSampleStore, OnAirProvider, OnAirSample, type SampleSetName } from '../../api';
import { Shell, WIDE_QUERY } from '../../shell/Shell';
import type { StackedScreen } from '../../shell/screens';
import { readCss } from '../../theme/readCss';
import { stubMedia, unstubMedia } from '../../theme/testMedia';
import Wide, { type WideProps } from './index';
import { JUST_PLAYED } from './JustPlayed';
import { VIEW_KEY } from './view';

const panel = (props: WideProps = {}, set: SampleSetName = 'house') => (
  <OnAirSample set={set}>
    <Wide {...props} />
  </OnAirSample>
);

const key = (name: 'MAP' | 'GUIDE') => screen.getByRole('button', { name });
const map = () => screen.queryByRole('region', { name: 'Signal map' });
const guide = () => screen.queryByRole('region', { name: 'Guide' });
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 5))));

beforeEach(() => localStorage.clear());
afterEach(() => unstubMedia());

describe('wide: the Map or Guide switch', () => {
  it('shows the map first, with no heading and no back crumb', () => {
    render(panel());
    expect(map()).toBeInTheDocument();
    expect(guide()).toBeNull();
    expect(key('MAP')).toHaveAttribute('aria-pressed', 'true');
    expect(key('GUIDE')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('link', { name: /^Back to/ })).toBeNull();
  });

  it('switches, and remembers the choice on the device', () => {
    const first = render(panel());
    fireEvent.click(key('GUIDE'));
    expect(guide()).toBeInTheDocument();
    expect(map()).toBeNull();
    expect(localStorage.getItem(VIEW_KEY)).toBe('guide');
    first.unmount();

    render(panel());
    expect(guide()).toBeInTheDocument();
    fireEvent.click(key('MAP'));
    expect(localStorage.getItem(VIEW_KEY)).toBe('map');
  });

  it('shows the map when what was stored makes no sense', () => {
    localStorage.setItem(VIEW_KEY, 'status');
    render(panel());
    expect(map()).toBeInTheDocument();
  });

  it('still works when the browser refuses storage', () => {
    const refuse = () => {
      throw new Error('storage is off');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
    render(panel());
    expect(map()).toBeInTheDocument();
    fireEvent.click(key('GUIDE'));
    expect(guide()).toBeInTheDocument();
  });
});

describe('wide: an address that names a view', () => {
  it('turns the panel to it, and that becomes the remembered choice', () => {
    const view = render(panel({ screen: 'guide' }));
    expect(guide()).toBeInTheDocument();
    expect(key('GUIDE')).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem(VIEW_KEY)).toBe('guide');
    // back on the deck's own address, the panel stays where it was
    view.rerender(panel({ screen: null }));
    expect(guide()).toBeInTheDocument();
    view.rerender(panel({ screen: 'map' }));
    expect(map()).toBeInTheDocument();
    expect(localStorage.getItem(VIEW_KEY)).toBe('map');
  });

  it('gives the address back when the other view is chosen', async () => {
    window.location.hash = '#/guide';
    const view = render(panel({ screen: 'guide' }));
    fireEvent.click(key('MAP'));
    await waitFor(() => expect(window.location.hash).toBe('#/'));
    view.rerender(panel({ screen: null }));
    expect(map()).toBeInTheDocument();
    expect(localStorage.getItem(VIEW_KEY)).toBe('map');
  });

  it('leaves the address alone when the view it names is chosen again', () => {
    window.location.hash = '#/map';
    render(panel({ screen: 'map' }));
    fireEvent.click(key('MAP'));
    expect(window.location.hash).toBe('#/map');
  });
});

describe('wide: a tucked-away screen', () => {
  const renderScreen = (name: StackedScreen) => <p>the {name} screen</p>;

  it.each(['more', 'status', 'saved', 'youtube'] as const)(
    'draws %s as the shell frames it, with no switch',
    (name) => {
      render(panel({ screen: name, renderScreen }));
      expect(screen.getByText(`the ${name} screen`)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'MAP' })).toBeNull();
      expect(localStorage.getItem(VIEW_KEY)).toBeNull();
    },
  );

  it('lifts the screensaver over the deck', () => {
    const view = render(panel({ screen: 'screensaver', renderScreen }));
    expect(view.container.querySelector('.wide-cover')).toHaveTextContent('the screensaver screen');
  });

  it('comes back to the remembered view afterwards', () => {
    localStorage.setItem(VIEW_KEY, 'guide');
    const view = render(panel({ screen: 'more', renderScreen }));
    view.rerender(panel({ screen: null, renderScreen }));
    expect(guide()).toBeInTheDocument();
  });
});

describe('wide: just played, under the map', () => {
  it('lists the last songs of the station that is on, leaving out the one on now', async () => {
    const sample = createSampleStore();
    render(
      <OnAirProvider store={sample.store}>
        <Wide />
      </OnAirProvider>,
    );
    await settle();
    const playing = sample.store.getSnapshot().playing;
    // one paper: the map beside it does not draw its own
    const paper = screen.getByRole('region', { name: 'Just played' });
    expect(within(paper).getByRole('heading')).toHaveTextContent(`${playing?.name}: just played`);
    const rows = within(paper).getAllByRole('listitem');
    expect(rows).toHaveLength(JUST_PLAYED);
    for (const row of rows) {
      expect(row).not.toHaveTextContent(playing?.title ?? '');
      expect(within(row).getByRole('button', { name: /^Save/ })).toBeInTheDocument();
      expect(within(row).getByRole('button', { name: /^Share/ })).toBeInTheDocument();
    }
    expect(sample.server.calls).toContain(`GET /api/history/${playing?.slot}`);
  });

  it('is not drawn when nothing plays, or beside the guide', async () => {
    const stopped = render(panel({}, 'stopped'));
    await settle();
    expect(screen.queryByRole('region', { name: 'Just played' })).toBeNull();
    stopped.unmount();

    render(panel({ screen: 'guide' }));
    await settle();
    expect(screen.queryByRole('region', { name: 'Just played' })).toBeNull();
  });
});

describe('wide: the bench preview', () => {
  it('draws the asked view and leaves the device alone', () => {
    render(panel({ preview: 'guide' }));
    expect(guide()).toBeInTheDocument();
    fireEvent.click(key('MAP'));
    expect(map()).toBeInTheDocument();
    expect(localStorage.getItem(VIEW_KEY)).toBeNull();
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

  it('turns to the guide and the map when their links are followed, deck still in reach', () => {
    open('#/');
    go('#/guide');
    expect(within(side()).getByRole('region', { name: 'Guide' })).toBeInTheDocument();
    go('#/more');
    expect(within(side()).getByRole('region', { name: 'More' })).toBeInTheDocument();
    expect(within(side()).getByRole('link', { name: 'Back to the deck' })).toBeInTheDocument();
    expect(document.querySelector('.shell-deck-col')).not.toHaveAttribute('inert');
    go('#/map');
    expect(within(side()).getByRole('region', { name: 'Signal map' })).toBeInTheDocument();
  });

  it('keeps the map quiet for a screen reader, where the deck already says the change', () => {
    open('#/map');
    expect(side().querySelector('.map-words p[aria-live]')).toHaveAttribute('aria-live', 'off');
  });

  it('puts the deck out of reach under the screensaver, which covers the whole window', () => {
    open('#/');
    go('#/screensaver');
    expect(document.querySelector('.shell-deck-col')).toHaveAttribute('inert');
  });

  it('is out of reach under the Last 10 sheet, switch and all', () => {
    open('#/last10');
    expect(screen.getByRole('dialog', { name: 'Last 10' })).toBeInTheDocument();
    expect(side()).toHaveAttribute('inert');
    expect(within(side()).getByRole('button', { name: 'MAP' }).closest('[inert]')).toBe(side());
  });
});

describe('wide: the focus ring on the switch', () => {
  // jsdom has no layout. In Chrome the side panel leaves 3 px above the switch's keys and 4 px at
  // their sides, so a ring that stands off from the key is cut.
  it('hugs the key, so the side panel does not cut it', () => {
    const css = readCss()['features/wide/wide.css'] ?? '';
    const ring = css.match(/\n\.wide-key:focus-visible \{([^}]*)\}/)?.[1] ?? '';
    expect(ring).toMatch(/outline:\s*3px/);
    expect(ring).toMatch(/outline-offset:\s*0;/);
  });
});
