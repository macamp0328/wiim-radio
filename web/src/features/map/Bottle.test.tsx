import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSampleStore, OnAirProvider, type SampleSetName } from '../../api';
import { PUT_AWAY_MS } from './Bottle';
import MapScreen from './index';

function show(set: SampleSetName) {
  const s = createSampleStore({ set });
  const view = render(
    <OnAirProvider store={s.store}>
      <MapScreen />
    </OnAirProvider>,
  );
  return { ...s, ...view };
}

const bottle = () => screen.queryByRole('button', { name: 'A bottle in the water' });

afterEach(cleanup);

describe('the bottle off the map (#321)', () => {
  it("is on the Mac's page only", () => {
    show('house');
    expect(bottle()).not.toBeNull();
    cleanup();
    show('hosted');
    expect(bottle()).toBeNull();
  });

  it('opens two stories, turns from one to the other, and plays nothing', async () => {
    const s = show('house');
    fireEvent.click(bottle() as HTMLElement);
    expect(screen.getByRole('dialog', { name: 'About WFMU 91.1' })).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Turn it over: WWOZ 90.7' }));
    expect(screen.getByRole('dialog', { name: 'About WWOZ 90.7' })).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Put it back' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await act(async () => {});
    expect(s.server.calls.filter((c) => c.startsWith('POST'))).toEqual([]);
  });

  it('puts itself away when left alone, and not while it is being read', () => {
    vi.useFakeTimers();
    show('house');
    fireEvent.click(bottle() as HTMLElement);
    act(() => vi.advanceTimersByTime(PUT_AWAY_MS - 1000));
    fireEvent.scroll(screen.getByRole('dialog').firstElementChild as HTMLElement);
    act(() => vi.advanceTimersByTime(PUT_AWAY_MS - 1000));
    expect(screen.queryByRole('dialog')).not.toBeNull();
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByRole('dialog')).toBeNull();
    vi.useRealTimers();
  });

  it('closes on Escape', () => {
    show('house');
    fireEvent.click(bottle() as HTMLElement);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
