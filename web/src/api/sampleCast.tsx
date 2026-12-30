// A cast to a pretend TV (#334), held at one state, for the bench and the tests. As `sampleStore.tsx`,
// it stays out of what the page loads.
import { type ReactNode, useState } from 'react';
import type { CastPhase, SenderEvent, TvVolume } from './castMachine';
import type { TvStatus } from './castMessages';
import { createSampleSender } from './castSender';
import { type SampleSet, type SampleSetName, sampleSet } from './fixtures/sets';
import { OnAirProvider } from './react';
import { createSampleStore } from './sampleStore';

export interface CastSampleOptions {
  phase: CastPhase;
  /** What the TV shows, once it has spoken. */
  status?: TvStatus;
  station?: string;
  tv?: string;
  /** How loud the TV is, 0 to 1, `fixed` for one a phone cannot turn, or null while it is not known. */
  volume?: TvVolume;
  /** For `off`: how the last one ended. Default: there was none. */
  ended?: 'stopped' | 'tap-again' | 'no-script' | 'no-answer';
  set?: SampleSetName | SampleSet;
}

/** A store in that state. `say` has the TV say something else. */
export function createCastSample({
  phase,
  status = 'playing',
  station = 'KEXP 90.3',
  tv = 'Den TV',
  volume = 0.4,
  ended,
  set = 'hosted',
}: CastSampleOptions) {
  let last: SenderEvent | null = null;
  const sender = createSampleSender({
    // It answers, as a TV does, so that the cast goes on for as long as somebody looks.
    onSend: () => void setTimeout(() => last && sender.emit(last), 50),
  });
  // Moving is only for a phone that sounds.
  const of = typeof set === 'string' ? sampleSet(set) : set;
  const slot = of.now.stations.find((s) => s.name === station)?.slot ?? null;
  const here: SampleSet = phase === 'moving' ? { ...of, phone: { slot, status: 'playing' } } : of;
  const made = createSampleStore({ set: here, cast: { sender, tabStorage: null, client: 'me' } });
  const at = made.store.getSnapshot;
  const attempt = 1;
  let rev = 0;
  const say = (now: TvStatus, name: string | null = station, taken = true) => {
    rev++;
    last = {
      type: 'said',
      attempt,
      state: {
        type: 'state',
        v: 1,
        boot: 1,
        rev,
        name: now === 'silent' ? null : name,
        status: now,
        // Whatever was asked, it has had.
        acks: taken ? { me: rev * 1000 } : {},
        others: false,
      },
    };
    sender.emit(last);
  };

  if (phase !== 'off' || ended) at().actions.castTap();
  if (phase === 'opening') sender.emit({ type: 'listing', attempt });
  if (ended === 'tap-again') sender.emit({ type: 'needs-tap', attempt });
  if (ended === 'no-script') sender.emit({ type: 'no-script', attempt });
  if (ended === 'no-answer') {
    sender.emit({ type: 'chosen', attempt, tv });
    sender.emit({ type: 'failed', attempt });
  }
  if (['connecting', 'moving', 'on', 'reconnecting'].includes(phase) || ended === 'stopped') {
    sender.emit({ type: 'connected', attempt, tv, session: 's1' });
    sender.emit({ type: 'volume', attempt, level: volume });
  }
  if (phase === 'moving') say('silent', null, false);
  if (phase === 'on' || phase === 'reconnecting' || ended === 'stopped') {
    say('playing');
    if (status !== 'playing') say(status);
  }
  if (phase === 'reconnecting') {
    last = null;
    sender.emit({ type: 'lost', attempt });
  }
  if (ended === 'stopped') sender.emit({ type: 'ended', attempt });
  return { ...made, sender, say };
}

export function CastSample({ children, ...options }: CastSampleOptions & { children?: ReactNode }) {
  const [made] = useState(() => createCastSample(options));
  return <OnAirProvider store={made.store}>{children}</OnAirProvider>;
}
