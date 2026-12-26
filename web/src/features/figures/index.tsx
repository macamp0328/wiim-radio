// Little figures that live on the deck (#277): a gang of creatures, one of them with headphones. This
// file only says whether they are there; their code is a chunk of its own, fetched when they are.
import { lazy, Suspense, useEffect } from 'react';
import { useOnAir } from '../../api';
import { useHashRoute } from '../../shell/useHashRoute';
import { useMediaQuery } from '../../theme';
import { useKeySize } from '../keys/size';
import { notePlayed } from './memory';
import { useFigures } from './setting';
import { figuresShown } from './shown';

export { FiguresRow } from './FiguresRow';

const Stage = lazy(() => import('./Stage'));

/** A phone on its side: one row of keys, with no gap over it to stand in. */
export const ON_ITS_SIDE = '(min-width: 560px) and (max-height: 480px)';

export default function Figures() {
  const { publicSite, ready, locked, stations } = useOnAir();
  const on = useFigures();
  const route = useHashRoute();
  const side = useMediaQuery(ON_ITS_SIDE);
  // The bigger keys turn on a dial, one across: there is no row to walk along.
  const big = useKeySize() === 'big';

  // What this device has heard, for when one of them asks, whether or not the figures are on.
  const sounding = stations.find((s) => s.playing || s.tuning)?.name;
  useEffect(() => {
    if (sounding) notePlayed(sounding);
  }, [sounding]);

  const there =
    figuresShown(publicSite) && on && ready && !locked && !side && !big && route.name === 'deck';
  return there ? (
    <Suspense fallback={null}>
      <Stage />
    </Suspense>
  ) : null;
}
