// The road trip (#437): a small car on the true roads of the lower 48, and the stations come up as you near
// them. Everything of it, its roads above all, is asked for only here, when somebody opens it.
import { type ComponentType, useCallback, useEffect, useState } from 'react';
import { Key } from '../../theme';
import { askRoads } from './roads';

let kept: ComponentType | null = null;

export default function RoadTrip() {
  const [Road, setRoad] = useState<ComponentType | null>(() => kept);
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

  if (Road) return <Road />;
  return (
    <div aria-live="polite">
      {failed ? (
        <>
          <p>The road trip did not come. Is the internet there?</p>
          <br />
          <Key depth="low" onClick={fetchIt}>
            Try again
          </Key>
        </>
      ) : (
        <p>Starting the car...</p>
      )}
    </div>
  );
}
