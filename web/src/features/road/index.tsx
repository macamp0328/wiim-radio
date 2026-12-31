// The road trip (#437): a small car on the true roads of the lower 48, and the stations come up as you near
// them. Everything of it, its roads above all, is asked for only here, when somebody opens it.
import { type ComponentType, useCallback, useEffect, useState } from 'react';
import { Key } from '../../theme';
import type { Car } from './kept';
import { askRoads } from './packed';
import { Waits } from './Waits';

type Screen = ComponentType<{ from?: Car }>;
let kept: Screen | null = null;

/** `from`: where the car starts, for the bench. */
export default function RoadTrip({ from }: { from?: Car }) {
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
        <p>Starting the car...</p>
      )}
    </Waits>
  );
}
