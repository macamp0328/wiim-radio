// A sound that stopped by itself (Miles, 26 Dec 2026: "Hold, then say so"). The deck keeps the station
// and its song, because nobody tuned; when it goes on for a moment, the light dims and the strip says so.
import { useEffect, useState } from 'react';
import { useOnAir } from '../../api';

/** A hiccup shorter than this is not worth a word. */
export const HICCUP_MS = 2000;

/** The sound has been away long enough to say so, or the signal is known to be lost. */
export function useCatchingUp(): boolean {
  const { stations, place, phone, cast } = useOnAir();
  const away = stations.find((s) => s.catchingUp)?.slot ?? null;
  const lost = place === 'tv' ? cast.status === 'lost' : Boolean(phone.lost);
  /** The station that has been away for that long. */
  const [long, setLong] = useState<number | null>(null);
  useEffect(() => {
    setLong(null);
    if (away === null) return;
    const timer = setTimeout(() => setLong(away), HICCUP_MS);
    return () => clearTimeout(timer);
  }, [away]);
  return away !== null && (lost || long === away);
}
