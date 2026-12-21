// Looks of the map that no named sample set has: the listener in other places. Made-up or big-city
// places only, never anybody's real one.
import { type ReactNode, useState } from 'react';
import { createSampleStore, OnAirProvider, type Place, type SampleSet, sampleSet } from '../../api';

/** The Austin station's own city, so the house falls on its pin. */
export const ON_A_PIN: Place = { lat: 30.3, lon: -97.7, city: 'Austin' };
/** A long way off the drawing to the east, as a VPN might put someone. */
export const FAR_OFF: Place = { lat: 50.1, lon: 8.7, city: 'Farville' };

/** The house set, with the listener somewhere else and another station playing. */
export function listenerAt(place: Place | null, playing?: number): SampleSet {
  const set = sampleSet('house');
  set.now.listener = place;
  const leader = set.now.devices?.find((d) => d.leader);
  if (leader && playing !== undefined) leader.slot = playing;
  return set;
}

export function WithSet({ make, children }: { make: () => SampleSet; children: ReactNode }) {
  const [made] = useState(() => createSampleStore({ set: make() }));
  return <OnAirProvider store={made.store}>{children}</OnAirProvider>;
}
