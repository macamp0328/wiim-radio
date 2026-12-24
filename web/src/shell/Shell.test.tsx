import { act, cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { OnAirSample, useOnAir } from '../api';
import { REDUCED_MOTION_QUERY } from '../theme';
import { stubMedia, unstubMedia } from '../theme/testMedia';
import { SCREEN_NAMES } from './routes';
import { NARROW_QUERY, Shell, WIDE_QUERY } from './Shell';

function openAt(hash: string) {
  window.location.hash = hash;
  return render(<Shell />);
}

const slot = (name: string) => document.querySelector(`[data-slot="${name}"]`);

afterEach(() => {
  unstubMedia();
  delete document.documentElement.dataset.motion;
});

describe('shell, on a phone', () => {
  it('puts every piece of the deck in its slot at #/', () => {
    openAt('#/');
    // Each container is read by its direct children's data-slot, never by [data-stub] or by a
    // feature's own markup, so a built piece passes exactly where its stub did.
    const slotsIn = (container: Element | null) =>
      [...(container?.querySelectorAll(':scope > [data-slot]') ?? [])].map((el) =>
        el.getAttribute('data-slot'),
      );
    // header: light on the left, then the More key, then the House or This phone switch
    expect(slotsIn(screen.getByRole('banner'))).toEqual(['light', 'more-key', 'player-switch']);
    // deck: tray of keys, strip, bottom keys
    expect(slotsIn(screen.getByRole('main', { name: 'Deck' }))).toEqual([
      'keys',
      'strip',
      'bottom-keys',
    ]);
    // a layer over the deck holds the player and the tuning-in show
    expect(slotsIn(slot('engine'))).toEqual(['player', 'tuning']);
  });

  it('does not mount the wide side panel', () => {
    openAt('#/');
    expect(slot('wide')).toBeNull();
  });

  it('stacks every declared screen over the deck, with a back crumb', () => {
    for (const name of SCREEN_NAMES.filter((n) => n !== 'last10')) {
      const { unmount } = openAt(`#/${name}`);
      const overlay = slot('screen');
      expect(overlay, name).not.toBeNull();
      // framed by the shell: a section named by the screen's heading, whatever the feature draws
      expect(overlay?.querySelector('section.screen'), name).not.toBeNull();
      // one way back and no more: the frame's link, or the key of a screen that draws itself
      const back = within(overlay as HTMLElement).getAllByText(/^Back to/);
      expect(back, name).toHaveLength(1);
      expect(back[0]?.closest('a, button'), name).toBeVisible();
      // the deck stays mounted underneath, out of reach while the screen covers it
      expect(document.querySelector('.shell-deck-col')).toHaveAttribute('inert');
      unmount();
    }
  });

  it('sends the sub-screens back to More, and the others to the deck', () => {
    openAt('#/status');
    expect(screen.getByRole('link', { name: 'Back to More' })).toHaveAttribute('href', '#/more');
    document.body.innerHTML = '';
    openAt('#/map');
    expect(screen.getByRole('link', { name: 'Back to the deck' })).toHaveAttribute('href', '#/');
  });

  it('slides Last 10 over the deck as a sheet, and hands it the slot of #/last10/<slot>', () => {
    openAt('#/last10/7');
    const sheet = screen.getByRole('dialog', { name: 'Last 10' });
    expect(sheet.querySelector('[data-slot="last10"]')).toHaveAttribute('data-of', '7');
    // the deck is still there, just not reachable
    expect(slot('keys')).not.toBeNull();
    expect(document.querySelector('.shell-deck-col')).toHaveAttribute('inert');
  });

  it('closes the sheet back to the deck', () => {
    openAt('#/last10');
    act(() => {
      screen.getByRole('button', { name: 'Close' }).click();
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(window.location.hash).toBe('#/');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('follows the address bar and Back button', () => {
    openAt('#/');
    expect(screen.queryByRole('region', { name: 'More' })).toBeNull();
    act(() => {
      window.location.hash = '#/more';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(screen.getByRole('region', { name: 'More' })).toBeInTheDocument();
  });

  it('opens the bench', async () => {
    // An id no piece has: the bench draws only its list, and saying the id back shows that the
    // shell handed it over. Drawing every piece is src/bench/Bench.test.tsx's job (#331).
    openAt('#/bench/nope');
    // The bench is loaded on demand; wait for what it says, with room for a busy machine.
    expect(await screen.findByRole('alert', {}, { timeout: 10_000 })).toHaveTextContent('nope');
  }, 15_000);
});

describe('shell, wide', () => {
  it('keeps the deck on the left and mounts the side panel', () => {
    stubMedia({ [WIDE_QUERY]: true });
    openAt('#/');
    expect(document.querySelector('.shell')).toHaveAttribute('data-wide', 'true');
    const side = screen.getByRole('complementary', { name: 'Side panel' });
    expect(side).toHaveAttribute('data-slot', 'wide');
    expect(slot('keys')).not.toBeNull();
    expect(document.querySelector('.shell-deck-col')).not.toHaveAttribute('inert');
  });

  it('moves no piece of the deck to another box, so none is mounted again', () => {
    const media = stubMedia({ [WIDE_QUERY]: false });
    openAt('#/');
    const pieces = () => ['keys', 'strip', 'bottom-keys', 'light', 'player'].map(slot);
    const narrow = pieces();
    act(() => media.set(WIDE_QUERY, true));
    expect(screen.getByRole('complementary', { name: 'Side panel' })).toBeInTheDocument();
    // the same elements: the wide layout is the stylesheet's work (shell.css)
    expect(pieces().every((el, i) => el === narrow[i])).toBe(true);
  });

  it('opens a screen in the side panel, not over the deck', () => {
    stubMedia({ [WIDE_QUERY]: true });
    openAt('#/map');
    expect(slot('screen')).toBeNull();
    const side = screen.getByRole('complementary', { name: 'Side panel' });
    expect(within(side).getByRole('region', { name: 'Signal map' })).toBeInTheDocument();
    expect(document.querySelector('.shell-deck-col')).not.toHaveAttribute('inert');
  });
});

describe('shell, wide, on a small phone on its side', () => {
  it('lets the map have the whole window, and More stays in the column', () => {
    stubMedia({ [WIDE_QUERY]: true, [NARROW_QUERY]: true });
    openAt('#/map');
    expect(slot('screen')).not.toBeNull();
    expect(document.querySelector('.shell-deck-col')).toHaveAttribute('inert');
    cleanup();
    openAt('#/more');
    expect(slot('screen')).toBeNull();
  });
});

describe('shell, wide, with a sheet open', () => {
  it('leaves the deck in reach: only the column under the paper is not', () => {
    stubMedia({ [WIDE_QUERY]: true });
    openAt('#/last10/7');
    expect(screen.getByRole('dialog', { name: 'Last 10' })).toBeInTheDocument();
    expect(document.querySelector('.shell-deck-col')).not.toHaveAttribute('inert');
    expect(document.querySelector('.shell-side')).toHaveAttribute('inert');
  });

  it('leaves the side panel reachable when there is no sheet', () => {
    stubMedia({ [WIDE_QUERY]: true });
    openAt('#/map');
    expect(document.querySelector('.shell-side')).not.toHaveAttribute('inert');
  });
});

describe('shell, reduce motion', () => {
  it('tells the page, so the CSS and the script agree', () => {
    const media = stubMedia({ [REDUCED_MOTION_QUERY]: true });
    openAt('#/');
    expect(document.documentElement.dataset.motion).toBe('reduce');
    act(() => media.set(REDUCED_MOTION_QUERY, false));
    expect(document.documentElement.dataset.motion).toBe('full');
  });
});

function RaiseToast({ message, kind }: { message: string; kind: 'ok' | 'warn' | 'error' }) {
  const { actions } = useOnAir();
  return (
    <button type="button" onClick={() => actions.toast(message, kind)}>
      raise
    </button>
  );
}

describe('shell, the one toast', () => {
  it("draws the data layer's toast with the theme's Toast, and has no second way", () => {
    window.location.hash = '#/';
    render(
      <OnAirSample set="house">
        <RaiseToast message="Link copied" kind="warn" />
        <Shell />
      </OnAirSample>,
    );
    const host = screen.getByRole('status');
    expect(host).toBeEmptyDOMElement();
    act(() => screen.getByRole('button', { name: 'raise' }).click());
    expect(within(host).getByText('Link copied')).toHaveAttribute('data-tone', 'warn');
    expect(host.querySelectorAll('.toast')).toHaveLength(1);
  });
});
