import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CastNote, CastPhase } from './castMachine';
import { castNews, lineText, noteLine, rowLine, whereLine } from './castWords';
import { createCastSample } from './index';

const row = (phase: CastPhase, tv: string | null = 'Den TV', note: CastNote | null = null) =>
  lineText(rowLine({ phase, tv, note }, 'phone'));

describe('what the row says', () => {
  it.each<[CastPhase, string, string]>([
    ['off', 'The TV plays, this phone is the remote', 'The TV plays, this phone is the remote'],
    ['opening', 'Choose a TV', 'Choose a TV'],
    ['connecting', 'Connecting to Den TV. Tap to cancel', 'Connecting to the TV. Tap to cancel'],
    ['moving', 'Moving to Den TV. Tap to cancel', 'Moving to the TV. Tap to cancel'],
    ['on', 'On Den TV. Tap to let go', 'On the TV. Tap to let go'],
    ['reconnecting', 'Looking for Den TV. Tap to let go', 'Looking for the TV. Tap to let go'],
  ])('%s', (phase, named, unnamed) => {
    expect(row(phase)).toBe(named);
    expect(row(phase, null)).toBe(unnamed);
  });

  it.each<[CastNote, string]>([
    [{ kind: 'tap-again' }, 'Tap again to choose a TV'],
    [{ kind: 'no-script' }, 'Could not reach Google Cast. Tap to try again'],
    [{ kind: 'no-answer', tv: null }, 'The TV did not answer. Tap to try again'],
    [
      { kind: 'could-not-play', tv: 'Den TV', station: 'KEXP 90.3' },
      'Den TV could not play it. Still on this device',
    ],
    [{ kind: 'stopped', tv: 'Den TV' }, 'Den TV has stopped'],
    [{ kind: 'unreachable', tv: null }, 'Could not reach the TV. It may still be playing'],
    [{ kind: 'old-tv', tv: 'Den TV' }, 'Cast again to update Den TV'],
    [{ kind: 'last', tv: 'Den TV' }, 'Last on Den TV'],
  ])('why it ended: $kind', (note, text) => {
    expect(lineText(noteLine(note, 'device'))).toBe(text);
  });

  it('where the sound is', () => {
    expect(lineText(whereLine({ phase: 'on', tv: 'Den TV' }))).toBe('On Den TV');
    expect(lineText(whereLine({ phase: 'reconnecting', tv: 'Den TV' }))).toBe('Looking for Den TV');
  });
});

describe('what is told to somebody who is on another screen', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const toast = (made: ReturnType<typeof createCastSample>) =>
    made.store.getSnapshot().toast?.message ?? null;

  it('that the sound has moved, and that it is back', () => {
    const made = createCastSample({ phase: 'on' });
    expect(toast(made)).toBe('On Den TV');
    vi.advanceTimersByTime(600);
    made.store.getSnapshot().actions.castTap();
    expect(toast(made)).toBe('Back on this phone');
  });

  it('that the TV ended it, or could not play', () => {
    expect(toast(createCastSample({ phase: 'off', ended: 'stopped' }))).toBe('Den TV has stopped');
    expect(toast(createCastSample({ phase: 'on', status: 'failed' }))).toBe(
      'Den TV could not play KEXP 90.3',
    );
    expect(toast(createCastSample({ phase: 'off', ended: 'no-script' }))).toContain('Google Cast');
  });

  it('nothing of a wait, a list that was closed, or a line that was away for a moment', () => {
    for (const phase of ['off', 'opening', 'connecting', 'moving'] as const) {
      expect(toast(createCastSample({ phase }))).toBeNull();
    }
    const view = {
      tv: 'Den TV',
      status: 'playing',
      name: 'KEXP 90.3',
      note: null,
      volume: 0.4,
    } as const;
    expect(
      castNews({ ...view, phase: 'on' }, { ...view, phase: 'reconnecting' }, 'phone'),
    ).toBeNull();
  });
});
