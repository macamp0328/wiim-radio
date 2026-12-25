import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type CastSampleOptions, createCastSample, OnAirProvider, OnAirSample } from '../../api';
import Auth from '../auth';
import Strip from '../strip';
import { CastRow } from './CastRow';
import More from './index';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function show(options: CastSampleOptions, piece = <CastRow />) {
  const made = createCastSample(options);
  render(<OnAirProvider store={made.store}>{piece}</OnAirProvider>);
  return made;
}
const key = () => screen.getByRole('button', { name: 'Cast to a TV' });
const tap = () => act(() => fireEvent.click(key()));

describe('the row in More', () => {
  it('is not there on a page that cannot cast', () => {
    render(
      <OnAirSample set="hosted">
        <More />
      </OnAirSample>,
    );
    expect(screen.queryByRole('button', { name: 'Cast to a TV' })).toBeNull();
  });

  it('is up with no cast, and stays down from the tap until the TV is let go', () => {
    show({ phase: 'off' });
    expect(key()).toHaveAttribute('aria-pressed', 'false');
    expect(key()).toHaveAccessibleDescription(/is the remote$/);
    tap();
    expect(key()).toHaveAttribute('aria-pressed', 'true');
    expect(key()).toHaveAttribute('aria-disabled', 'true');
    expect(key()).toBeEnabled(); // it keeps the focus
    expect(key()).toHaveAccessibleDescription('Choose a TV');
  });

  it.each(['connecting', 'moving', 'on', 'reconnecting'] as const)(
    'one tap ends it: %s',
    (phase) => {
      const { store } = show({ phase, tv: 'The big television in the living room' });
      expect(key()).toHaveAttribute('aria-pressed', 'true');
      expect(key()).not.toHaveAttribute('aria-disabled');
      // Cut to the eye, whole to the ear.
      expect(key()).toHaveAccessibleDescription(/The big television in the living room/);
      act(() => void vi.advanceTimersByTime(600));
      tap();
      expect(store.getSnapshot().cast.phase).toBe('off');
      expect(key()).toHaveAttribute('aria-pressed', 'false');
    },
  );

  it('a double tap is one, and so is a key held down', () => {
    const { store } = show({ phase: 'off' });
    tap();
    tap();
    expect(store.getSnapshot().cast.phase).toBe('opening');
    expect(fireEvent.keyDown(key(), { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(key(), { key: 'Enter' })).toBe(true);
  });
});

describe('the strip', () => {
  const where = () => screen.getByRole('link', { name: /Den TV$/ });

  it('says where the sound is in every state, and leads to the row', () => {
    const { say } = show({ phase: 'on' }, <Strip />);
    for (const status of ['playing', 'tuning', 'lost', 'paused', 'failed', 'silent'] as const) {
      act(() => say(status));
      expect(where()).toHaveTextContent('On Den TV');
      expect(where()).toHaveAttribute('href', '#/more');
    }
  });

  it('names the station that did not play', () => {
    const { say } = show({ phase: 'on' }, <Strip />);
    act(() => say('failed'));
    expect(screen.getByText('KEXP 90.3 did not play')).toBeInTheDocument();
    act(() => say('silent'));
    expect(screen.getByText('Nothing playing')).toBeInTheDocument();
  });

  it('says that it looks for a TV that has gone quiet', () => {
    show({ phase: 'reconnecting' }, <Strip />);
    expect(where()).toHaveTextContent('Looking for Den TV');
  });
});

it('the lock lets go of the TV, since More is behind it', () => {
  const lock = {
    phase: 'locked',
    attr: 'locked',
    lost: false,
    busy: false,
    says: 'nothing',
  } as const;
  const { store } = show(
    { phase: 'on' },
    <Auth lock={{ ...lock, submit: async () => {}, tray: {} }} />,
  );
  const panel = within(screen.getByRole('region', { name: 'Password' }));
  expect(panel.getByRole('button', { name: 'Stop' })).toBeInTheDocument();
  expect(panel.getByText('On Den TV')).toBeInTheDocument();
  act(() => void vi.advanceTimersByTime(600));
  act(() => fireEvent.click(panel.getByRole('button', { name: 'Let go' })));
  expect(store.getSnapshot().cast.phase).toBe('off');
  expect(panel.queryByRole('button', { name: 'Let go' })).toBeNull();
});
