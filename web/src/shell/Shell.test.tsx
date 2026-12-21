import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SCREEN_NAMES } from './routes';
import { Shell } from './Shell';

function openAt(hash: string) {
  window.location.hash = hash;
  return render(<Shell />);
}

describe('shell', () => {
  it('shows the deck pieces and the light in the header at #/', () => {
    openAt('#/');
    for (const name of ['light', 'keys', 'strip', 'player', 'bottom-keys', 'tuning', 'wide']) {
      expect(document.querySelector(`[data-stub="${name}"]`), name).not.toBeNull();
    }
  });

  it('mounts the feature of every declared screen', () => {
    for (const name of SCREEN_NAMES) {
      const { unmount } = openAt(`#/${name}`);
      expect(document.querySelector(`[data-stub^="${name}"]`), name).not.toBeNull();
      unmount();
    }
  });

  it('hands the slot of #/last10/<slot> to Last 10', () => {
    openAt('#/last10/7');
    expect(document.querySelector('[data-stub="last10 (slot 7)"]')).not.toBeNull();
  });

  it('follows the address bar and Back button', () => {
    openAt('#/');
    act(() => {
      window.location.hash = '#/more';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(screen.getByRole('region', { name: 'More' })).toBeInTheDocument();
  });

  it('opens the bench', async () => {
    openAt('#/bench/all');
    expect(await screen.findByRole('heading', { name: /every piece/ })).toBeInTheDocument();
  });
});
