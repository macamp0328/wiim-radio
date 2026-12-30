// Google's Cast button beside More, and how loud the TV is (#334, #395).
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type CastSampleOptions, createCastSample, OnAirProvider, OnAirSample } from '../../api';
import { CastButton } from './CastButton';
import { CastRow } from './CastRow';
import { SETTLE_MS } from './CastVolume';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  window.location.hash = '';
});

function show(options: CastSampleOptions, piece = <CastButton />) {
  const made = createCastSample(options);
  render(<OnAirProvider store={made.store}>{piece}</OnAirProvider>);
  return made;
}

describe('the Cast button', () => {
  const button = () => screen.getByRole('button');

  it('is not there on a page that cannot cast', () => {
    render(
      <OnAirSample set="hosted">
        <CastButton />
      </OnAirSample>,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('opens the list of TVs when there is no cast', () => {
    const { sender } = show({ phase: 'off' });
    expect(button()).toHaveAccessibleName(/^Cast to a TV/);
    act(() => fireEvent.click(button()));
    expect(sender.log).toContain('choose 1');
    expect(button()).toHaveAttribute('aria-disabled', 'true');
    expect(window.location.hash).toBe('');
  });

  it.each(['connecting', 'moving', 'on', 'reconnecting'] as const)(
    'leads to the row in More with one, and never ends it by itself: %s',
    (phase) => {
      const { store } = show({ phase });
      expect(button()).toHaveAttribute('aria-pressed', 'true');
      expect(button()).toHaveAccessibleName(/Den TV/);
      act(() => void vi.advanceTimersByTime(600));
      act(() => fireEvent.click(button()));
      expect(window.location.hash).toBe('#/more');
      expect(store.getSnapshot().cast.phase).toBe(phase);
    },
  );

  it("is Google's own drawing: filled with a TV, its waves moving on the way there", () => {
    const { container } = render(<div />);
    const looks = (['off', 'connecting', 'on'] as const).map((phase) => {
      show({ phase }, <CastButton small />);
      const icon = [...container.ownerDocument.querySelectorAll('.cast-icon')].at(-1);
      return [icon?.querySelectorAll('path').length, icon?.hasAttribute('data-waiting')];
    });
    expect(looks).toEqual([
      [4, false],
      [4, true],
      [5, false],
    ]);
  });
});

describe('how loud the TV is', () => {
  const fader = () => screen.getByRole('slider', { name: 'TV volume' });
  const slide = (to: number) =>
    act(() => fireEvent.change(fader(), { target: { value: String(to) } }));

  it('is there only while a TV plays, and only where a phone can change it', () => {
    show({ phase: 'off' }, <CastRow />);
    expect(screen.queryByRole('slider')).toBeNull();
    show({ phase: 'on', volume: null }, <CastRow />);
    expect(screen.queryByRole('slider')).toBeNull();
  });

  it('gives way to a line where only the TV’s own remote turns it', () => {
    const { sender } = show({ phase: 'on', volume: 0.3 }, <CastRow />);
    act(() => sender.emit({ type: 'volume', attempt: 1, level: 'fixed' }));
    expect(screen.queryByRole('slider')).toBeNull();
    expect(screen.getByText(/its own remote/)).toBeVisible();
  });

  it('starts where the TV is, says nothing by itself, and sends what is asked', () => {
    const { sender } = show({ phase: 'on', volume: 0.4 }, <CastRow />);
    expect(fader()).toHaveValue('40');
    expect(sender.log.some((l) => l.startsWith('turn'))).toBe(false);
    slide(65);
    expect(sender.log.at(-1)).toBe('turn 0.65');
    expect(fader()).toHaveAttribute('aria-valuetext', '65 percent');
  });

  it('follows whoever else turns it, but not while a finger is on it', () => {
    const { sender } = show({ phase: 'on', volume: 0.4 }, <CastRow />);
    const says = (level: number) => act(() => sender.emit({ type: 'volume', attempt: 1, level }));
    says(0.8);
    expect(fader()).toHaveValue('80');
    slide(30);
    says(0.8); // the TV, a moment late
    expect(fader()).toHaveValue('30');
    says(0.3);
    act(() => void vi.advanceTimersByTime(SETTLE_MS));
    says(0.5);
    expect(fader()).toHaveValue('50');
  });

  it('waits while the TV is looked for', () => {
    show({ phase: 'reconnecting', volume: 0.4 }, <CastRow />);
    expect(fader()).toBeDisabled();
    expect(fader()).toHaveValue('40');
  });
});
