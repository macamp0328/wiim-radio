// The road trip (#437): someone on a bike on the true roads of the lower 48, and the stations come up as you near
// them. Everything of it, its roads above all, is asked for only here, when somebody opens it.
import { type ComponentType, useCallback, useEffect, useState } from 'react';
import { Key } from '../../theme';
import { askRoads } from './packed';
import type { Bike } from './places';
import { Waits } from './Waits';

type Screen = ComponentType<{ from?: Bike }>;
let kept: Screen | null = null;

/** `from`: where the bike starts, for the bench. */
export default function RoadTrip({ from }: { from?: Bike }) {
  const [Road, setRoad] = useState<Screen | null>(() => kept);
  const [failed, setFailed] = useState(false);

  const fetchIt = useCallback(() => {
    setFailed(false);
    // Side by side with the script. Whoever draws the roads says when they do not come.
    askRoads().catch(() => {});
    import('./Road').then(
      (file) => {
        kept = file.default;
        setRoad(() => file.default);
      },
      () => setFailed(true),
    );
  }, []);
  useEffect(() => {
    if (!kept) fetchIt();
  }, [fetchIt]);

  if (Road) return <Road from={from} />;
  return (
    <Waits>
      {failed ? (
        <>
          <p>The road trip did not come. Is the internet there?</p>
          <Key depth="low" onClick={fetchIt}>
            Try again
          </Key>
        </>
      ) : (
        <p>Getting the bike out...</p>
      )}
    </Waits>
  );
}
