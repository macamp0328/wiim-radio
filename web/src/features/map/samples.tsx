// Looks of the map that no named sample set has: the listener in other places. Made-up or big-city
// places only, never anybody's real one.
import { type ReactNode, useState } from 'react';
import {
  createSampleStore,
  OnAirProvider,
  type PhoneState,
  type Place,
  type SampleSet,
  sampleSet,
} from '../../api';

/** The Austin station's own city, so the glowing dot falls on its pin. */
export const ON_A_PIN: Place = { lat: 30.3, lon: -97.7, city: 'Austin' };
/** A long way off the drawing to the east, as a VPN might put someone. */
export const FAR_OFF: Place = { lat: 50.1, lon: 8.7, city: 'Farville' };

/** The house set with Christmas music on the stations in these slots (every station by default). */
export function christmas(slots?: number[], set: SampleSet = sampleSet('house')): SampleSet {
  for (const st of set.now.stations) {
    // KALX was playing Christmas music when it was recorded: only the ones asked for wear the tree.
    delete st.badges;
    if (slots && !slots.includes(st.slot)) continue;
    st.badges = [
      {
        id: 'christmas',
        name: 'Christmas music',
        reason: '7 of the last 10 songs were Christmas music',
      },
    ];
  }
  return set;
}

/** Listeners as the public site sends them, on these slots: one, a few, and a great many. */
export function listening(set: SampleSet, counts: Record<number, number> = BUSY): SampleSet {
  for (const st of set.now.stations) {
    const n = counts[st.slot];
    if (n !== undefined) st.listeners = n;
  }
  return set;
}

/** Most stations with someone on, the playing one and the crowded east among them. */
export const BUSY: Record<number, number> = {
  1: 7,
  2: 1,
  3: 128,
  5: 41,
  7: 12,
  8: 5,
  11: 2,
  13: 1,
  15: 3,
};

/** A few stations with it, the playing one among them. */
export const A_FEW = [3, 7, 8];

/** The house set, with the listener somewhere else and another station playing. */
export function listenerAt(place: Place | null, playing?: number): SampleSet {
  const set = sampleSet('house');
  set.now.listener = place;
  const leader = set.now.devices?.find((d) => d.leader);
  if (leader && playing !== undefined) leader.slot = playing;
  return set;
}

/** The public site, with a station on this phone that never came, or one whose signal went. */
export function gone(phone: Omit<PhoneState, 'slot'>): SampleSet {
  return { ...sampleSet('phone'), phone: { slot: 3, ...phone } };
}

/** The two ways a screen has to tell. */
export const NEVER_CAME = { status: 'error', lost: true, unheard: true } as const;
export const DROPPED = { status: 'loading', lost: true, catching: true } as const;

export function WithSet({ make, children }: { make: () => SampleSet; children: ReactNode }) {
  const [made] = useState(() => createSampleStore({ set: make() }));
  return <OnAirProvider store={made.store}>{children}</OnAirProvider>;
}
